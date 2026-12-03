# Offline-First Strategy

## The contract

> If it was generated on this device, it must be readable on this device — with or without a network.

StrideApp treats the network as an **enhancement**, not a dependency:

| Capability | Offline | Online |
| --- | --- | --- |
| Open app shell | ✅ service worker cache | ✅ |
| Read saved answers | ✅ IndexedDB | ✅ |
| Ask from indexed chunks | ✅ local retrieval | ✅ (optional LLM) |
| Take quizzes | ✅ questions cached | ✅ |
| View path / progress / streak | ✅ IndexedDB | ✅ |
| Index new Drive files | ❌ queued / retry later | ✅ |
| Generate server quiz | ❌ outbox | ✅ |
| Google OAuth | ❌ | ✅ |

---

## 1. Storage layers

### IndexedDB (browser source of truth)

Dexie database `strideapp`, versioned schema:

| Table | Key | Purpose |
| --- | --- | --- |
| `profile` | `id` | XP, level, streak, freezes, goals, settings |
| `documents` | `id` | Drive metadata, status, tags, page count |
| `chunks` | `id` | Extracted text + page + heading for local retrieval |
| `answers` | `id` | Questions, grounded answers, citations |
| `quizzes` | `id` | Quiz metadata |
| `questions` | `id` | Prompts, options, answer, explanation, citation |
| `attempts` | `id` | Scores + per-question results |
| `topics` | `id` | Mastery, attempts, review schedule |
| `paths` | `id` | Adaptive path + steps |
| `xpEvents` | `id` | Append-only XP ledger |
| `outbox` | `id` | Pending server mutations |
| `meta` | `key` | Seed version, last sync, cursors |

**Why IndexedDB, not SQLite in the browser?** SQLite compiled to WASM is possible but adds ~1 MB,
requires an OPFS worker, and complicates the static PWA. IndexedDB is the platform-native durable
store, works in every target browser, and is enough for a personal library. The repository
interface (`lib/db/repositories.ts`) isolates it. A future Tauri desktop build can implement the
same interface with SQLite.

**Why not localStorage?** 5 MB limit, synchronous, string-only. It is used only for tiny
non-critical preferences (e.g., dismissed install prompt).

### Persistent storage

On boot the app calls `navigator.storage.persist()`. Settings shows the current
`navigator.storage.estimate()` usage and whether persistence was granted. If denied, the browser
may evict data under pressure — the UI says so and recommends installing the PWA.

---

## 2. Service worker

`public/sw.js` is intentionally dependency-free and versioned.

### Precache (install)

- `/`, `/ask/`, `/library/`, `/study/`, `/quiz/`, `/progress/`, `/settings/`, `/offline/`
- `/manifest.webmanifest`, icons
- Uses `Promise.allSettled` per URL so one missing page never breaks installation.

### Runtime strategies

| Request | Strategy |
| --- | --- |
| Navigations | Network-first, 2.5s timeout → cache → `/offline/` |
| `/_next/static/*`, fonts, icons | Cache-first, then network + cache |
| Images | Stale-while-revalidate |
| `GET /v1/*` (API) | Network-only; data already lives in IndexedDB |
| `POST/PUT/PATCH/DELETE` | Network-only; failures are queued in the outbox |

Why network-first for navigations? A static export changes on deploy; we want fresh HTML when
online but guaranteed shell offline. Hashed `_next/static` assets are immutable, so cache-first is
safe and fast.

### Updates

`ServiceWorkerManager` registers `/sw.js`, detects `waiting`, and shows a gentle "A new version is
ready" toast. Activating sends `SKIP_WAITING`; the page reloads once. `CACHE_VERSION` is bumped on
each release.

### Background sync (progressive enhancement)

If the browser supports the Background Sync API, the app registers a `stride-outbox` tag after a
failed mutation. The service worker's `sync` handler posts `{ type: 'FLUSH_OUTBOX' }` to open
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

- **Answer:** insert `answers` row immediately. In server mode, also enqueue `ask` with the local
  answer id so a later server answer can replace it (marked `mode: 'server'`).
- **Quiz attempt:** one transaction updates `attempts`, `topics`, `paths`, `profile`, `xpEvents`.
  If any write fails, nothing is partially applied.
- **Profile settings:** direct write; no server dependency.

### Conflict policy

- Server is authoritative for **Drive metadata and document status** (it saw the file).
- Client is authoritative for **learning state** (attempts, mastery, XP, streak) in the MVP.
- Outbox items are idempotent by client-generated UUID; replay is safe.
- `updatedAt` + `deletedAt` soft deletes for future merge; last-writer-wins per field group.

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

1. Pull documents + topics + path + recent attempts.
2. Merge with local rows (server wins for document metadata; local wins for XP ledger).
3. Store cursor in `meta.lastSyncAt`.

The MVP's Settings screen shows **"Saved locally"** vs **"Synced just now"**, pending outbox
count, and a manual **Sync now** button.

---

## 5. Notifications & streaks offline

- Streak math is computed locally from `lastActiveDate` in the user's timezone. No server round-trip
  is needed to keep a streak alive.
- Reminders use `registration.showNotification()` while the app is open/installed, checked on boot
  and on a 15-minute interval while visible.
- Scheduled background push is a Phase 3 feature: the design keeps a `reminderHour` preference and
  a notification permission state, so adding VAPID/Web Push later does not change the UI.
- One gentle reminder per day maximum. Tapping opens `/study/` (or `/quiz/` if a step is due).

---

## 6. Offline UX

- A slim banner appears only when offline: **"Offline — your saved work is still here."**
- Ask shows **"On-device index · N passages"** and still returns cited answers.
- Library marks Drive-only actions as **"Needs connection"** instead of failing silently.
- Quiz, Study, Progress, and saved Answers never block on network.
- The service worker's offline page offers **Retry** and **Open saved answers**.

---

## 7. Testing offline

1. `npm run build && npx serve apps/web/out` (or run the Go server with `WEB_DIST`).
2. Open the app once, visit every screen, take a quiz.
3. DevTools → Application → Service Workers → **Offline**.
4. Reload: shell, saved answers, quizzes, path, progress must render.
5. Ask a question: local retrieval returns a cited answer.
6. Take a quiz: XP/streak update persists after reload.
7. Go online: outbox flushes; Settings shows the pending count return to zero.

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
