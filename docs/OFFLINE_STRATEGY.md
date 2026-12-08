# Offline-First Strategy

> **Production sync note.** IndexedDB remains the offline working copy and the source of truth while
> offline. When Stride Cloud is configured, the app automatically uploads a private snapshot after
> local changes and restores the latest snapshot after sign-in on a new device. Snapshot sync is
> last-write-wins, not real-time collaboration.

## The contract

> If it was generated on this device, it must be readable on this device — with or without a network.

StrideApp treats the network as an **enhancement**, not a dependency:

| Capability | Offline | Online |
| --- | --- | --- |
| Open app shell | ✅ service worker cache | ✅ |
| Read saved answers / flashcards | ✅ IndexedDB | ✅ |
| Ask from indexed chunks | ✅ local retrieval | ✅ (optional server/LLM answer) |
| Take quizzes | ✅ questions cached | ✅ |
| View path / progress / streak / timetable | ✅ IndexedDB | ✅ |
| OCR a photo or sketch | ✅ after the OCR model is cached | ✅ |
| Index new Drive files | ❌ queued / retry later | ✅ |
| Google OAuth / private Drive | ❌ | ✅ |
| n8n reminders and external services | ❌ local fallback | ✅ |
| Generate server quiz | ❌ outbox | ✅ |

---

## 1. Storage layers

### IndexedDB (browser source of truth)

Dexie database `strideapp`, versioned schema:

| Table | Key | Purpose |
| --- | --- | --- |
| `profile` | `id` | XP, level, streak, freezes, goals, courses, settings |
| `documents` | `id` | Drive metadata, status, tags, page count |
| `chunks` | `id` | Extracted text + page + heading for local retrieval |
| `answers` | `id` | Questions, grounded answers, citations, flashcards, videos |
| `quizzes` | `id` | Quiz metadata |
| `questions` | `id` | Prompts, options, answer, explanation, citation |
| `attempts` | `id` | Scores + per-question results |
| `topics` | `id` | Mastery, attempts, review schedule |
| `paths` | `id` | Adaptive path + steps |
| `xpEvents` | `id` | Append-only XP ledger |
| `agentMemory` | `id` | Per-user agent memory and weak areas |
| `readingSessions` | `id` | Active/completed reading blocks |
| `sessionAttachments` | `id` | Temporary chat attachments |
| `timetablePlans` | `id` | Generated weekly timetable metadata |
| `timetableSlots` | `id` | Course reading slots |
| `outbox` | `id` | Pending server mutations |
| `meta` | `key` | Seed version, last sync, cursors |

**Why IndexedDB, not SQLite in the browser?** SQLite compiled to WASM adds ~1 MB, requires an OPFS
worker, and complicates the static PWA. IndexedDB is the platform-native durable store, works in
every target browser, and is enough for a personal library. The repository interface
(`lib/db/repositories.ts`) isolates it. A future Tauri desktop build can implement the same
interface with SQLite.

**Why not localStorage?** 5 MB limit, synchronous, string-only. It is used only for tiny
non-critical preferences (for example, a dismissed install prompt).

### Persistent storage

On boot the app calls `navigator.storage.persist()`. Settings shows the current
`navigator.storage.estimate()` usage and whether persistence was granted. If denied, the browser may
evict data under pressure — the UI says so and recommends installing the PWA.

### Upload limits

- Direct browser uploads stay under **3 MB**.
- Larger material is imported through a Drive link/folder or a public link.
- A pasted Drive folder link is metadata only; private files still require Google OAuth.
- Chat attachments are temporary unless "Keep with course" is selected.

---

## 2. Service worker

`apps/web/public/sw.js` is intentionally dependency-free and versioned. The current cache is
`stride-v8`; bump it whenever icons, routes, or shell assets change.

### Precache (install)

- `/`, `/download/`, `/privacy/`, `/terms/`, `/login/`, `/signup/`, `/onboarding/`, `/welcome/courses/`
- `/today/`, `/ask/`, `/library/`, `/study/`, `/quiz/`, `/progress/`, `/settings/`, `/offline/`
- `/manifest.webmanifest` and the PWA icons, including the redesigned owl mark
- Assets referenced by the cached HTML (`/assets/*`, `/icons/*`)

Installation uses `Promise.allSettled`, so one missing route or optional asset never breaks the
whole install.

### Runtime strategies

| Request | Strategy |
| --- | --- |
| Navigations | Network-first, 2.5s timeout → cache → `/offline/` |
| `/assets/*`, fonts, icons | Cache-first, then network + cache |
| Images (same or cross-origin) | Stale-while-revalidate |
| `GET /v1/*`, `/healthz` | Network-only; data already lives in IndexedDB |
| `POST/PUT/PATCH/DELETE` | Network-only; failures are queued in the outbox |

Navigations are network-first so a deploy is picked up while online; hashed assets are immutable,
so cache-first is safe and fast.

### Updates

`ServiceWorkerManager` registers `/sw.js`, detects a waiting worker, and shows a gentle "A new
version is ready" toast. Activating sends `SKIP_WAITING`; the page reloads once. `CACHE_VERSION` is
bumped on each release that changes the shell.

### Background sync (progressive enhancement)

If the browser supports the Background Sync API, the app registers a `stride-outbox` tag after a
failed mutation. The service worker's `sync` handler posts `{ type: "FLUSH_OUTBOX" }` to open
clients. The in-page outbox also flushes on `online`, on visibility change, and every 60s while
open, so unsupported browsers still work.

---

## 3. Local-first writes

Every mutation goes through a repository transaction:

```
user action
  → Dexie transaction (write local rows)
  → optimistic UI update via useLiveQuery
  → if server-backed: enqueue outbox item (same transaction when possible)
  → outbox flushes in background
```

Examples:

- **Answer:** insert an `answers` row immediately. In server mode, also enqueue `ask` with the local
  answer id so a later server answer can replace it (marked `mode: "server"`).
- **Quiz attempt:** one transaction updates `attempts`, `topics`, `paths`, `profile`, `xpEvents`.
  If any write fails, nothing is partially applied.
- **Course / timetable:** saved locally first; the agent uses them to scope retrieval and schedule
  reading blocks.
- **Profile settings:** direct write; no server dependency.

### Conflict policy

- Server is authoritative for **Drive metadata and document status** (it saw the file).
- Client is authoritative for **learning state** (attempts, mastery, XP, streak) in the MVP.
- Outbox items are idempotent by client-generated UUID; replay is safe.
- `updatedAt` + `deletedAt` soft deletes support future merges; last-writer-wins per field group.

---

## 4. Sync engine

```
flushOutbox():
  for item in outbox (oldest first):
    POST to API with idempotency key
    2xx → delete item
    4xx (non-retryable) → mark dead, surface in Settings
    5xx / network → retries++, exponential backoff (30s → 1m → 5m → 15m)
```

`pullChanges(since)` is used when the API is configured:

1. Pull documents + topics + path + recent attempts + n8n sync events.
2. Merge with local rows (server wins for document metadata; local wins for XP ledger).
3. Store cursor in `meta.lastSyncAt`.

Settings shows **"Saved locally"** vs **"Synced just now"**, pending outbox count, and a manual
**Sync now** button.

### n8n callbacks

n8n does not push directly into IndexedDB. It posts a signed callback to the Go API. Go validates
the service token, timestamp, HMAC, and event id, then appends durable sync events. The browser pulls
those events on its next online tick. A callback retry is idempotent, so a flaky n8n run cannot
duplicate a reminder or adaptive update.

---

## 5. Notifications, reminders, and streaks offline

- Streak math is computed locally from `lastActiveDate` in the user's timezone. No server round-trip
  is needed to keep a streak alive.
- Reminders use `registration.showNotification()` while the app is open/installed, checked on boot
  and on a 15-minute interval while visible.
- If n8n is configured, due reminders can also be pulled from `/v1/internal/reminders/due` and
  surfaced as notifications. If n8n is offline, local reminders still work.
- One gentle reminder per day maximum. Tapping opens `/study/` (or `/quiz/` if a step is due).
- Scheduled Web Push/VAPID is a later step; the preference and permission state already exist.

---

## 6. Offline UX

- A slim banner appears only when offline: **"Offline — your saved work is still here."**
- Ask shows **"On-device index · N passages"** and still returns cited answers.
- OCR runs on-device with tesseract.js after its model assets are cached. If the model cannot load,
  the app explains that the first OCR needs a connection and keeps the attachment available.
- Library marks Drive-only actions as **"Needs connection"** instead of failing silently.
- Quiz, Study, Progress, saved Answers, courses, and timetable never block on network.
- The service worker's offline page offers **Retry** and **Open saved answers**.

---

## 7. Testing offline

1. `pnpm build` in `apps/web` (or run the Go server with `WEB_DIST=../web/dist`).
2. Open the app once, visit every screen, add a course, take a quiz, run one OCR.
3. DevTools → Application → Service Workers → **Offline**.
4. Reload: shell, saved answers, quizzes, path, progress, courses, and timetable must render.
5. Ask a question: local retrieval returns a cited answer or a grounded refusal.
6. Take a quiz: XP/streak update persists after reload.
7. Go online: outbox flushes; Settings shows the pending count return to zero.
8. n8n offline: reminders fall back to local checks; jobs remain stored and retryable.

---

## 8. Future desktop (Tauri)

The repository interface is the seam:

```
StorageAdapter
  ├── IndexedDbAdapter   (web today)
  └── SqliteAdapter      (Tauri/SQLite tomorrow)
```

Rendering, retrieval scoring, gamification, and the API client stay unchanged. The service worker
is replaced by Tauri's asset protocol; offline is the default rather than a strategy.
