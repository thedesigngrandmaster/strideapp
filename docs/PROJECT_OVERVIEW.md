# StrideApp — Senior Developer Project Overview

> **Last updated:** 2026-12-08  
> **Repository:** `thedesigngrandmaster/strideapp`  
> **Current branch:** `main`  
> **Code baseline:** current `main` (server-backed accounts + Google Identity Services auth)
> **Production:** <https://stride-tdg.vercel.app>  
> **Vercel project:** `stride`  
> **Status:** live personal MVP. Production Google sign-in now uses a Google Identity Services popup and exchanges the token with Stride Cloud; a real browser sign-in/Drive smoke test is the remaining verification step.

This document is the onboarding brief for a senior developer joining StrideApp. It explains what the
product is, why it is built this way, what already works, what changed in the latest workstream, what
is still missing, and which future features are realistic versus speculative.

---

## 1. Executive summary

StrideApp is a calm, offline-first study companion for university students. Students add their own
course materials — PDFs, slides, past questions, notes, photos, and Google Drive folders — and the
app turns them into grounded answers, quizzes, flashcards, an adaptive study path, a daily plan, and
progress/gamification feedback.

The core product promise is **“answers with receipts.”** Every answer is grounded in the student’s
own indexed material and shows the page/citation it came from. If the material does not contain the
answer, the app should say so rather than invent one.

The app is a React/Vite PWA backed by IndexedDB. IndexedDB is the offline cache and the local working
copy. The newest addition is **Stride Cloud**: server-backed accounts on Vercel Functions with
private Vercel Blob storage. A student can sign in on another laptop, tablet, or phone and restore
their library, courses, answers, quizzes, and progress from a snapshot.

The previous workstream focused on three outcomes:

1. Make the deployed app show images, icons, and fonts immediately.
2. Make Google sign-in work from the deployed app, not only localhost.
3. Replace device-bound accounts with server-backed accounts so study data can follow the student.

The code and deployment for all three are in place. Google sign-in no longer depends on a redirect
URI in the deployed web app: it uses Google Identity Services in a popup, then exchanges the
short-lived access token at `POST /api/v1/auth/google/token`. The Google Cloud OAuth client still
needs the production origin under **Authorized JavaScript origins**, and a real browser
sign-in/Drive smoke test remains.

---

## 2. Product goals and target users

### Target user

A university student who:

- studies mostly from lecture slides, PDFs, past questions, and handwritten notes;
- often has unreliable or expensive internet;
- uses a phone and a laptop, sometimes a tablet;
- wants help understanding material without being handed generic AI answers;
- wants a low-pressure sense of progress rather than aggressive gamification.

### Product goals

| Goal | What success looks like |
| --- | --- |
| Grounded study help | Answers and quizzes cite the exact document/page; unsupported questions are refused. |
| Offline-first | After the first load/sign-in, the study loop keeps working from IndexedDB without a network. |
| Cross-device continuity | Signing in on a new device restores the latest library, courses, answers, quizzes, and progress. |
| Low-friction onboarding | A student can create an account, add courses, and add sources without reading a manual. |
| Calm accountability | XP, streaks, daily goals, and reminders encourage without guilt or noisy competition. |
| Privacy by default | Accounts, snapshots, and Google tokens are stored privately; secrets never ship to the browser. |
| Fast perceived load | Logo, icons, fonts, and page structure appear immediately with minimal layout shift. |

### Current non-goals

- Real-time collaborative studying or shared accounts.
- Campus/institution administration, timetables for whole faculties, or lecturer dashboards.
- Social feeds, public profiles, leaderboards, or chat between students.
- A full learning-management system.
- Monetization, subscriptions, or payment flows.
- Replacing the student’s course materials with a generated textbook.

---

## 3. Current status at a glance

| Area | Status | Notes |
| --- | --- | --- |
| Web app | **Live** | Vercel static deployment; React PWA. |
| Server accounts | **Working** | Email/password accounts stored in private Vercel Blob. |
| Sessions | **Working** | Signed HMAC HttpOnly cookie, 30-day lifetime. |
| Google OAuth code | **Working in code** | GIS popup token exchange, encryption, server-side Drive proxy; redirect routes remain for Go/self-host. |
| Google OAuth production login | **Implemented; browser test pending** | Uses `POST /api/v1/auth/google/token`; requires the production origin in **Authorized JavaScript origins**. |
| Cross-device restore | **Working** | Automatic restore on a new device after sign-in. |
| Automatic backup | **Working** | Snapshot upload when IndexedDB is dirty; retries on boot, online, visibility change, and every 60 seconds. |
| Offline use | **Working** | IndexedDB + service worker app-shell cache; `/api/*` bypasses the service-worker cache. |
| Local AI / retrieval | **Working** | On-device retrieval, extractive answers, quiz generation, citations. |
| Server-side LLM QA | **Not enabled on Vercel** | `/api/v1/ask` returns `501`; the web app uses its on-device engine. |
| Go API | **Optional/local/self-host** | Drive ingestion, retrieval, internal jobs, n8n orchestration. |
| n8n orchestration | **Optional** | Go API only; not part of the Vercel production API. |
| Build | **Passing** | `pnpm typecheck` and `pnpm build` pass; only Vite’s chunk-size advisory. |
| Production smoke tests | **Passing** | Health, config, auth start, snapshots, gzip, SPA, service worker verified with `curl --resolve`. |
| Real production browser test | **Not completed here** | This environment’s DNS returns unreachable Vercel edge IPs; `curl --resolve` is the workaround. |

Latest known production deployment: `dpl_GUeffEM3KB4Zfs53swhp6T7RxEN4`, aliased to
`https://stride-tdg.vercel.app`, state `READY`. It includes the GIS auth flow and service-worker
cache `stride-v11`.

---

## 4. Architecture

### High-level diagram

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Browser / installed PWA                                             │
│                                                                     │
│  React 19 + Vite + TypeScript                                       │
│  ├─ Pages: landing, auth, onboarding, today, ask, library, study,   │
│  │         quiz, progress, timetable, settings, legal               │
│  ├─ IndexedDB via Dexie  ← offline cache + local working copy       │
│  ├─ Local retrieval / extractive answers / quiz generation          │
│  ├─ pdf.js text extraction, tesseract.js OCR, fflate gzip           │
│  ├─ Service worker (stride-v11) ← app shell cache                   │
│  └─ Cloud sync helper ← dirty marker + snapshot backup              │
│                                                                     │
│              same-origin fetch("/api/...") in production            │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────────┐
│ Vercel                                                              │
│  ├─ Static Vite build                                               │
│  ├─ /api/* → apps/web/api/index.js                                  │
│  │   ├─ auth: register, login, logout, Google token/start/callback  │
│  │   ├─ sessions: HMAC-signed HttpOnly cookie                       │
│  │   ├─ accounts + snapshots: private Vercel Blob                   │
│  │   ├─ Drive proxy: list, metadata, content                        │
│  │   └─ public-link fetch with SSRF checks                          │
│  └─ Vercel Blob store: `stride-accounts`                            │
└─────────────────────────────────────────────────────────────────────┘

Optional / local / self-hosted path:

┌─────────────────────────────────────────────────────────────────────┐
│ Go API (`apps/api`) + SQLite                                        │
│  ├─ local auth / dev auth / Google OAuth                            │
│  ├─ Drive ingestion                                                │
│  ├─ retrieval / QA / jobs / internal callbacks                      │
│  └─ optional n8n orchestration                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### Why this shape?

- **IndexedDB is the source of truth for the active device.** It keeps the app usable on bad campus
  Wi-Fi and avoids blocking the study loop on network calls.
- **Vercel Functions avoid a separate server for the MVP.** The frontend and API share an origin,
  which keeps cookies first-party and removes CORS complexity.
- **Vercel Blob is durable account/snapshot storage.** It is private, simple to operate, and avoids
  running SQLite on a serverless platform with ephemeral filesystems.
- **Snapshots, not per-entity sync, are the current sync model.** This is intentionally simpler and
  good enough for a personal MVP. It is not real-time collaboration.
- **The Go API remains the path for heavier/self-hosted work.** Production Vercel Functions cover
  identity and continuity. The Go API covers ingestion, retrieval, internal jobs, and n8n when a
  deployment needs them.
- **The UI can degrade gracefully.** If the server is unavailable, local accounts and local study
  continue. If Google Drive is unavailable, local uploads and OCR still work.

### API base URL behavior

`apps/web/src/lib/api/client.ts` resolves the API base as follows:

1. Use an explicit account/backend override if one exists.
2. Otherwise use `VITE_API_URL` if configured.
3. Otherwise use `/api` in production and `http://localhost:8080` in development.
4. In production, any stale `http://localhost:8080` value restored from an old profile is rewritten
   to `/api`.

This matters because older local profiles may still contain a Go dev-server URL. A deployed browser
must never try to call the student’s own localhost.

---

## 5. Tech stack

### Frontend

| Concern | Choice |
| --- | --- |
| UI | React 19, TypeScript, Vite 7 |
| Styling | Tailwind CSS 4, shadcn-style components, Radix primitives |
| Routing | React Router 7 |
| Animation | Framer Motion |
| Local database | Dexie / IndexedDB |
| PDF text | `pdfjs-dist` |
| OCR | `tesseract.js` (client-side) |
| Compression | `fflate` for snapshot upload; browser `CompressionStream` when available |
| Math rendering | KaTeX |
| Notifications/toasts | Sonner |
| Validation | Zod |
| Icons | Hugeicons |
| PWA | Custom service worker in `apps/web/public/sw.js` |

### Production backend

| Concern | Choice |
| --- | --- |
| Runtime | Vercel Functions (Node.js) |
| Router | Single handler in `apps/web/api/index.js` |
| Storage | `@vercel/blob` private objects |
| Password hashing | `crypto.scrypt` with per-account salt |
| Session signing | HMAC-SHA-256, constant-time verification |
| Google token encryption | AES-256-GCM |
| Drive API | Google OAuth 2.0 + Drive REST API via `fetch` |
| Response compression | Node `zlib.gzipSync` for snapshot downloads |

### Optional/self-hosted backend

| Concern | Choice |
| --- | --- |
| Language | Go 1.24 (`apps/api`) |
| HTTP | `net/http` |
| Database | SQLite via `modernc.org/sqlite` |
| Orchestration | Optional n8n with signed internal callbacks |

### Design

The visual system is documented in [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md). The important
constraints for new work are:

- Keep the off-white default palette and soft-dark alternative.
- Keep the existing display/body fonts.
- Maintain WCAG AA contrast in both themes.
- Prefer restrained motion and calm, plain-language microcopy.
- Avoid introducing a generic “AI dashboard” look.

---

## 6. Repository map

```text
StrideApp/
├── apps/
│   ├── web/
│   │   ├── api/                     # Vercel Functions
│   │   │   ├── index.js             # Router: auth, sync, Drive, links, config
│   │   │   ├── fetch-url.js         # Standalone public-link proxy (30 MB) for extraction
│   │   │   └── _lib/
│   │   │       ├── http.js          # Cookies, HMAC tokens, request helpers
│   │   │       ├── store.js         # Blob accounts/snapshots, scrypt, AES-GCM
│   │   │       ├── google.js        # OAuth, userinfo, Drive proxy
│   │   │       └── links.js         # Public-link fetch + SSRF checks
│   │   ├── public/
│   │   │   ├── fonts/               # Self-hosted woff2 fonts
│   │   │   └── sw.js                # Service worker, cache version stride-v11
│   │   ├── src/
│   │   │   ├── components/          # Feature and UI components
│   │   │   ├── layouts/             # App and auth shells
│   │   │   ├── lib/
│   │   │   │   ├── agent/           # Local study agent
│   │   │   │   ├── api/             # Typed API client
│   │   │   │   ├── db/              # Dexie schema, repositories, seed
│   │   │   │   ├── documents/       # PDF/text/OCR ingestion
│   │   │   │   ├── drive/           # Drive browser helpers
│   │   │   │   ├── study/           # Retrieval, answers, quiz generation
│   │   │   │   ├── sync/            # Outbox + cloud snapshot helpers
│   │   │   │   └── timetable/       # Timetable logic
│   │   │   ├── pages/               # Route-level screens
│   │   │   └── App.tsx              # Route table
│   │   ├── vercel.json              # Filesystem → /api → SPA routing
│   │   └── vite.config.ts           # Dev proxy for source fetching
│   └── api/                         # Optional Go API
│       ├── cmd/stride-api/
│       └── internal/app/            # Auth, Drive, retrieval, jobs, n8n
├── docs/                            # Architecture, design, env, setup docs
├── infra/n8n/                       # Importable n8n workflow templates
├── docker-compose.n8n.yml
├── .env.n8n.example
├── Makefile
└── README.md
```

### Housekeeping note

The local working copy contains a stray nested Git repository at `apps/.git` with its own commit
`4072a01 removed demo data`. It is not part of the root repository and is not required. Remove it
locally (after confirming there is nothing to preserve) so tooling does not mistake `apps` for a
separate repository. The root Git repository already tracks the `apps` files.

---

## 7. Core user journeys

### 7.1 Create an account and onboard

1. Student lands on `/` and starts sign-up.
2. Sign-up collects name, email, password, institution, level, faculty/department, course of study,
   and email preference.
3. `createAccount()` calls `POST /api/v1/auth/register`.
4. The server creates an account object in private Blob storage, hashes the password with scrypt, and
   sets a signed session cookie.
5. The client adopts the verified server identity into the local profile, marks it as a cloud account,
   and keeps the local library as the first snapshot rather than replacing it with an empty profile.
6. The student completes onboarding, adds courses, and lands on `/today`.

If the first snapshot upload is interrupted, the account still works locally and the next automatic
backup retries.

### 7.2 Sign in on the same device

1. `signIn()` calls `POST /api/v1/auth/login`.
2. The server verifies the password and sets the session cookie.
3. The client adopts the server identity. If the local cache belongs to the same account, it keeps
   the local working copy.
4. If the local cache has unsynced changes, those changes are uploaded rather than silently replaced.
5. If the server is unreachable, a matching local password can still open the local account.

### 7.3 Migrate a local-only account

Older builds stored password accounts only in IndexedDB. On the first server login:

1. The server returns `401` for an account it does not know.
2. The client checks whether the entered email/password match the local profile.
3. If they match, the client registers the account on the server and uploads the existing local
   library as the first snapshot.
4. If the email already exists on the server with a different password, the user is told to use the
   Stride Cloud password or continue with Google.

This migration path is deliberate: it preserves existing local data instead of discarding it.

### 7.4 Sign in on a new device

1. The student signs in with the same Stride Cloud account.
2. The client fetches snapshot metadata from `GET /api/v1/sync/snapshot/meta`.
3. If a snapshot exists and the device does not already hold the same onboarded account, the client
   downloads the snapshot and imports every known IndexedDB table.
4. The profile is rewritten with the cloud identity and the snapshot becomes the local working copy.
5. The student continues on `/today` with their library, courses, answers, and progress.

The restore path is automatic. Settings also exposes manual backup and restore for support/debugging.

### 7.5 Google sign-in

The deployed web app uses Google Identity Services (GIS) in a popup. This avoids the OAuth redirect
URI, which is not allowlisted on the current Google client.

```text
Login/Signup/Settings/Drive import
  → load https://accounts.google.com/gsi/client
  → google.accounts.oauth2.initTokenClient (popup)
  → Google consent (openid email profile drive.readonly)
  → browser receives a short-lived access token
  → POST /api/v1/auth/google/token
  → server verifies the token with Google userinfo
  → server upserts/links the account and stores the encrypted Drive grant
  → server sets the session cookie
  → login/signup: navigate to /auth/cloud
  → client calls /api/v1/me, adopts the server account, restores snapshot if needed
```

The web build needs `VITE_GOOGLE_CLIENT_ID`, and the production origin must be in **Authorized
JavaScript origins**. The server uses `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`; the secret never
reaches the browser.

The GIS access token lasts about one hour and has no refresh token. When it expires, the app asks the
student to reconnect Google Drive. The Go API still supports the authorization-code redirect flow
(`/v1/auth/google/start` and `/callback`) with `access_type=offline`, which can store a refresh token
for self-hosting. Both token types are encrypted with AES-256-GCM before they are written to Blob.

### 7.6 Daily study loop

- **Today:** daily goal ring, streak, due reviews, suggested next actions.
- **Ask:** question answering over indexed chunks, with citations and an “I don’t know” path when the
  library lacks support.
- **Library:** add files, paste links, import Drive folders, OCR images/sketches, inspect indexing.
- **Study:** reading sessions, topic mastery, spaced review.
- **Quiz:** generated practice with immediate feedback, explanations, citations, XP, and mastery
  updates.
- **Progress:** XP levels, weekly activity, achievements, attempt history.
- **Timetable:** course slots and reading plans.
- **Settings:** appearance, account/cloud status, manual backup/restore, data export, reset, sign-out.

### 7.7 Offline behavior

- The app shell is cached by the service worker.
- `/api/*` requests are explicitly bypassed by the service-worker cache.
- IndexedDB remains readable/writable offline.
- The outbox flushes when the browser comes online or the app becomes visible.
- Cloud backup runs when the device is online and the local database is dirty.
- First sign-in and account creation require a network connection. Offline study continues after that.

---

## 8. Data model and persistence

### IndexedDB schema

The Dexie database is named `strideapp`. The schema is append-only: add new tables/indexes in a new
version, never mutate an old version.

| Table | Purpose | Key indexes |
| --- | --- | --- |
| `profile` | Student identity, academic details, cloud flags, preferences, XP/streak | `id` |
| `documents` | Source metadata and extracted text | `status`, `modifiedAt`, `pinned`, `folder`, `driveFileId`, `courseId`, `sessionId`, `temporary` |
| `chunks` | Page-aware indexed passages | `documentId`, `page`, `[documentId+page]` |
| `answers` | Saved study answers | `createdAt`, `pinned`, `topic` |
| `quizzes` | Generated quiz sets | `topic`, `createdAt` |
| `questions` | Quiz questions | `quizId`, `topic`, `[quizId+difficulty]` |
| `attempts` | Completed quiz attempts | `quizId`, `completedAt`, `topic` |
| `topics` | Mastery and spaced-review state | `name`, `mastery`, `nextReviewAt` |
| `paths` | Learning paths | `id` |
| `xpEvents` | XP ledger | `createdAt` |
| `outbox` | Pending local mutations | `createdAt` |
| `meta` | Small key/value bookkeeping | `key` |
| `timetableSlots` | Weekly course slots | `courseId`, `day`, `[day+startMinute]`, `[courseId+day]` |
| `timetablePlans` | Generated reading plans | `id` |
| `readingSessions` | Reading-session state | `courseId`, `date`, `status` |
| `sessionAttachments` | Temporary session/chat materials | `sessionId`, `courseId`, `documentId`, `temporary` |
| `agentMemory` | Local agent memory | `id` |

### Profile essentials

The profile stores:

- identity and academic details;
- `cloudAccount`, `cloudUserId`, and `backendUrl` for cloud-linked accounts;
- local password hash/salt for offline sign-in and migration;
- XP, streak, longest streak, freeze count, daily goal;
- notifications, reminder hour, theme, AI mode;
- storage persistence flag;
- onboarding completion.

A browser is intentionally limited to one active student identity. If another onboarded account is
already present, the user must sign out or clear local data before switching accounts. This avoids
silently merging two students’ libraries.

### Snapshot format

`exportAllData()` produces:

```json
{
  "app": "StrideApp",
  "schemaVersion": 2,
  "exportedAt": "2026-12-08T...",
  "tables": {
    "profile": [],
    "documents": [],
    "chunks": [],
    "...": []
  }
}
```

`importAllData()` validates the app marker and rejects unknown table names, then clears and bulk-puts
all known tables in one transaction. This is a full replace, not a merge.

### Dirty tracking

Dexie hooks mark the local cache dirty on create/update/delete for every table except `meta`. The flag
is mirrored into `localStorage` under `strideapp.cloud-dirty` so a reload does not lose the need to
back up. A successful snapshot upload clears it.

---

## 9. Stride Cloud API surface

The production API is a single Vercel Function router. All routes are same-origin under `/api`.

### Public/health

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/healthz` | Health/version check. |
| `GET` | `/api/v1/config` | Capabilities, Google configuration state, limits. |
| `GET` | `/api/v1/links/fetch?url=` | Fetch a public source with SSRF/private-host checks and a 4 MB cap. |
| `GET` | `/api/fetch-url?url=` | Standalone public-link proxy used by document extraction; 30 MB cap. |

### Auth/session

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Create a password account. |
| `POST` | `/api/v1/auth/login` | Verify password and create a session. |
| `POST` | `/api/v1/auth/logout` | Clear the session cookie. |
| `GET` | `/api/v1/me` | Return the current account and Drive connection state. |
| `POST` | `/api/v1/auth/google/token` | Verify a GIS access token, upsert/link account, store Drive grant, set session. |
| `GET` | `/api/v1/auth/google/start` | Start the Go/self-host OAuth redirect with signed state. |
| `GET` | `/api/v1/auth/google/callback` | Verify state, exchange code, upsert account, set session. |

### Snapshots

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/sync/snapshot/meta` | `{ exists, updatedAt, bytes }` for the current account. |
| `GET` | `/api/v1/sync/snapshot` | Download the full snapshot as gzip-encoded JSON. |
| `PUT` | `/api/v1/sync/snapshot` | Upload a snapshot. Large payloads use a gzip+base64 wrapper. |
| `POST` | `/api/v1/sync/push` | Compatibility no-op for older clients. |
| `GET` | `/api/v1/sync/pull` | Compatibility empty event feed. |
| `POST` | `/api/v1/sync/ack` | Compatibility acknowledgement. |

### Drive

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/drive/status` | Whether the account has a Drive token. |
| `GET` | `/api/v1/drive/files?folderId=&pageToken=` | List Drive files/folders. |
| `GET` | `/api/v1/drive/files/:id` | File metadata. |
| `GET` | `/api/v1/drive/files/:id/content` | Download file content through the server. |
| `POST` | `/api/v1/drive/disconnect` | Remove the stored Drive token. |
| `POST` | `/api/v1/drive/sync` | List a folder for the client to queue. |

### Deliberately not implemented on Vercel

| Method | Path | Response |
| --- | --- | --- |
| `POST` | `/api/v1/ask` | `501 not_implemented` |
| `POST` | `/api/v1/quizzes/generate` | `501 not_implemented` |
| `GET` | `/api/v1/youtube/search` | `501 not_implemented` |
| `*` | `/api/v1/orchestration/*` | `501 not_implemented` |

The web app uses its on-device engine for these features in production. The Go API remains the place
for server-side retrieval, LLM, and n8n workflows when those are enabled.

### Limits and encoding

- Request body cap in the Vercel API: approximately **4.4 MB**.
- Snapshot uploads larger than the plain JSON cap are compressed and sent as
  `{ encoding: "gzip", data: "<base64>", originalBytes }`.
- Snapshot downloads are always gzipped with `Content-Encoding: gzip`, which lets the browser
  transparently decompress and keeps large libraries under platform response limits.
- The Stride Cloud link endpoint (`/api/v1/links/fetch`) and Drive proxy cap at **4 MB** in the
  current serverless configuration. The standalone `/api/fetch-url` extraction proxy allows up to
  **30 MB**.
- Session cookie lifetime: **30 days**.

---

## 10. Optional Go API

The Go API in `apps/api` is a separate, optional backend for local development, self-hosting, Drive
ingestion, retrieval, internal jobs, and n8n orchestration.

It provides:

- `/healthz`, `/v1/config`, `/v1/me`;
- local password auth (`/v1/auth/register`, `/v1/auth/login`, `/v1/auth/logout`);
- dev login (`/v1/auth/dev`, only when `DEV_AUTH=true`);
- Google OAuth start/callback;
- Drive status/list/sync;
- retrieval/QA and quiz generation endpoints;
- internal user/progress/reminder/notification endpoints;
- signed n8n callbacks.

It is not the production Vercel backend. The production frontend does not call it. Keeping it means a
self-hoster can run a single-origin app plus API and use SQLite, or wire n8n for scheduled work.

### Go environment note

`apps/api/go.mod` requires Go `1.24.0` (toolchain `go1.24.4`). The current local environment has Go
`1.23.12`, so Go tests could not be run here; the toolchain download also timed out. Install a Go
toolchain that satisfies `go.mod` before running `go test ./...`.

---

## 11. Sync and offline semantics

### What syncs

A full IndexedDB snapshot. That includes the profile, documents, chunks, answers, quizzes, questions,
attempts, topics, paths, XP events, timetable data, reading sessions, session attachments, and agent
memory.

### When backup runs

- On app boot after the profile is loaded.
- When the browser fires `online`.
- When the document becomes visible or hidden.
- Every 60 seconds while the app is open.
- Immediately after certain actions (onboarding completion, sign-in restore decisions, manual backup).

Backup is skipped when:

- the profile is not a cloud account;
- the browser reports offline;
- there are no dirty changes (unless forced).

Failures are intentionally quiet. The local app must remain usable even when Stride Cloud is down.

### When restore runs

Restore runs when a verified server/Google identity is adopted and:

- there is no local profile, or
- the local profile has not completed onboarding, or
- the local cache belongs to a different account.

If the local cache belongs to the same account and has unsynced changes, those changes are uploaded
instead of being overwritten.

### Conflict model

This is **last-write-wins snapshot sync**, not real-time collaboration and not per-record conflict
resolution. If two devices edit while offline and both upload, the later upload replaces the earlier
snapshot. This is acceptable for the personal MVP but must be explained to users and revisited before
multi-device simultaneous editing becomes common.

### Why not per-entity sync yet?

Per-entity sync needs stable record-level change logs, conflict policy, deletion tombstones, and a
server-side schema. Full snapshots are simpler, easier to reason about, and good enough for a student
who uses one device at a time. The current abstraction (`sync/cloud.ts` + repository export/import)
leaves room to replace snapshots with incremental sync later.

### Offline caveats

- Account creation and first sign-in require a network connection.
- Restoring a snapshot requires the server.
- A scanned PDF without a text layer is not automatically OCR’d server-side; the client supports
  images/sketches via `tesseract.js`.
- Web notifications are reliable while the PWA is open/installed; scheduled push needs a push
  service and is not enabled.

---

## 12. Security and privacy

### Account storage

- Accounts live in **private** Vercel Blob objects.
- Object paths use a truncated SHA-256 of the normalized email, not the raw email.
- Password hashes use `scrypt` with a random per-account salt.
- Password comparison is timing-safe.
- Google tokens are encrypted with AES-256-GCM using a key derived from `AUTH_SECRET`.

### Sessions

- Signed HMAC-SHA-256 token in an `HttpOnly`, `SameSite=Lax`, `Secure` (on HTTPS) cookie.
- 30-day lifetime.
- OAuth state is signed and verified.
- Logout clears the cookie.

### Browser secrets

- No Google client secret, Blob token, or auth secret is shipped to the browser.
- The Google client ID is public by design.
- Real `.env` files are ignored; `.env.example` files are tracked.

### Input and SSRF protection

- Public-link fetching rejects localhost, `.local`, loopback, private RFC1918 ranges, link-local, and
  selected private hostnames.
- Redirects are followed by the server, so the destination is still subject to timeout and size caps.
- Drive file IDs are validated/encoded before use.

### Privacy notes

- Snapshots contain the student’s study data. They are private objects and should be treated as
  sensitive.
- Account deletion and full data export are not yet first-class production features. The legal copy
  should stay aligned with what the app actually offers.
- The client can export its data from Settings. Server-side deletion needs an explicit API and UI
  before public launch.

---

## 13. Frontend feature map

| Area | What exists |
| --- | --- |
| Landing | Product positioning, feature cards, download/install path, legal links. |
| Auth | Sign-up, login, Google button, cloud callback page, auth gate, sign-out. |
| Onboarding | Academic profile, course creation, welcome course prompt. |
| Today | Daily goal, streak/freeze state, due reviews, next actions. |
| Ask | Grounded Q&A, citations, concept map, sketchpad OCR, attachments. |
| Library | Upload, link import, Drive import, OCR, document status, indexing, filters. |
| Study | Reading sessions, topic mastery, spaced review, adaptive path. |
| Quiz | Generated quizzes, feedback, explanations, citations, attempts, XP. |
| Progress | XP levels, weekly activity, achievements, mastery. |
| Timetable | Course slots, reading plans, daily schedule. |
| Settings | Appearance, notifications, cloud/account status, backup/restore, export, reset, sign-out. |
| PWA | Service worker, install prompt, offline page, persistent-storage request. |
| Legal | Privacy and terms pages in plain language. |

### Visual and UX constraints

- Off-white default theme; soft-dark alternative.
- Existing fonts: display and body faces live in `public/fonts` and are preloaded.
- Logo and default avatar are inline SVG so they render immediately.
- Images should carry dimensions to avoid layout shift.
- Motion is restrained; avoid flashy dashboard tropes.
- Copy is plain, calm, and non-judgmental.

---

## 14. Deployment and environment

### Production architecture

- Vercel serves the static Vite build.
- `apps/web/vercel.json` routes:
  1. existing filesystem files;
  2. `/api/(.*)` → `/api/index?route=$1`;
  3. everything else → `/index.html` (SPA fallback).
- The serverless API lives in `apps/web/api`.
- Accounts/snapshots use the private Blob store `stride-accounts`.

### Required production environment variables

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Set to `/api` for same-origin production requests. |
| `AUTH_SECRET` | Long random secret for session signing, OAuth state, and token encryption. |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (server verification). |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret. |
| `VITE_GOOGLE_CLIENT_ID` | Public client ID embedded in the web build for the GIS popup. |
| `GOOGLE_REDIRECT_URL` | Only for the Go/self-host redirect fallback; not used by the deployed web flow. |
| `BLOB_READ_WRITE_TOKEN` | Created/connected with the Vercel Blob store. |

### Deployment procedure

The deployment must not upload local `.env` files or the Go API secrets. The working procedure is:

1. Stage only `apps/web` into a temporary directory.
2. Exclude `node_modules`, `dist`, `.vercel`, `.env`, `.env.local`, `.git`, and `.gitignore`.
3. Run `vercel deploy --prod --yes -p stride` from the staged directory.

### Service worker

- Cache version: `stride-v11`.
- Pre-caches the app shell and core assets.
- Uses network-first/stale-while-revalidate behavior where appropriate.
- Bypasses `/api/*` so account/snapshot traffic is never served from cache.
- Cleans old cache versions on activation.

### Asset-loading changes

- Fonts moved from `src/fonts` to `public/fonts` and preloaded.
- Logo and default avatar are inline SVG.
- Image dimensions added to reduce layout shift.
- Service-worker cache bumped so clients pick up the new asset strategy.
- Build output remains static; no runtime font/icon dependency on a third-party CDN.

---

## 15. Changes made in the latest workstream

The server-accounts workstream landed at `613b2d4`; the overview landed at `83fba7d`; the GIS auth
fix is the current change. Delivered:

### Server-backed accounts and cross-device sync

- Added the Vercel Function API router in `apps/web/api/index.js`.
- Added private Blob account/snapshot storage in `apps/web/api/_lib/store.js`.
- Added HMAC sessions, cookie helpers, signed OAuth state, and request parsing in
  `apps/web/api/_lib/http.js`.
- Added Google OAuth, userinfo, token refresh, and Drive proxy logic in
  `apps/web/api/_lib/google.js`.
- Added public-link fetching with SSRF/private-host checks in `apps/web/api/_lib/links.js`.
- Added password registration/login/logout, `/me`, config, health, snapshots, and Drive endpoints.
- Added gzip snapshot uploads for large libraries and gzip snapshot downloads.
- Switched production API resolution to same-origin `/api`.
- Added server-account adoption, local-account migration, snapshot restore, and automatic backup in
  `src/lib/auth.ts`, `src/lib/sync/cloud.ts`, and related database hooks.
- Fixed the sign-in path so a locally dirty cache is uploaded instead of being cleared.
- Updated Settings with cloud/account status, manual backup/restore, and clearer copy.
- Updated login/signup/auth/legal/landing/download/Drive copy for Stride Cloud.
- Updated README, `.env.example`, architecture, environment, and offline docs.

### Google Identity Services auth fix

- Added `POST /api/v1/auth/google/token` to verify a GIS access token, upsert/link the account, store
  the encrypted Drive grant, and set the session cookie.
- Exposed the public Google client ID from `/api/v1/config` and added `VITE_GOOGLE_CLIENT_ID` to the
  Vercel Production, Preview, and Development environments.
- Replaced the web app’s Google redirect calls with a GIS popup in the login/signup button, Settings,
  and Drive import.
- Removed the health/config preflight that caused the “The request timed out” toast before Google
  opened.
- Kept the Go API redirect routes as a fallback for self-hosting and refresh-token support.
- Updated Google setup/environment docs for JavaScript origins and the short-lived popup token.
- Bumped the service-worker cache to `stride-v11` so clients pick up the new auth code.

### Asset and perceived-load improvements

- Moved fonts to `public/fonts`.
- Preloaded fonts in `index.html`.
- Inlined the logo and default avatar as SVG.
- Added image dimensions.
- Bumped the service-worker cache to `stride-v10`, then `stride-v11` for the GIS auth fix.
- Ensured `/api/*` bypasses the service-worker cache.

### Verification and deployment

- `pnpm typecheck` and `pnpm build` pass.
- Production API smoke-tested with `curl --resolve`.
- Large snapshot upload/download tested, including gzip behavior.
- Cross-device flow tested locally with a mock API: sign up → onboard → save a course → clear
  IndexedDB/localStorage/cookies → sign in → profile/university/courses restored.
- Latest production deployment is `dpl_GUeffEM3KB4Zfs53swhp6T7RxEN4`, `READY`, and aliased to
  `https://stride-tdg.vercel.app`.

---

## 16. Testing and verification

### Local checks

```bash
cd apps/web
pnpm install
pnpm typecheck
pnpm build
```

Expected: typecheck passes; build passes with only Vite’s chunk-size advisory.

### Production smoke checks

Because this environment’s DNS returns unreachable Vercel edge IPs, the checks use a forced resolve:

```bash
BASE=https://stride-tdg.vercel.app
RESOLVE="--resolve stride-tdg.vercel.app:443:76.76.21.21"

curl -4 $RESOLVE --max-time 30 -sS "$BASE/api/healthz"
curl -4 $RESOLVE --max-time 30 -sS "$BASE/api/v1/config"
curl -4 $RESOLVE --max-time 30 -sS "$BASE/"
curl -4 $RESOLVE --max-time 30 -sS "$BASE/sw.js"
```

Verified:

- `/api/healthz` → 200 `{ status: "ok", version: "0.3.0" }`
- `/api/v1/config` → 200 with `accounts: true`, Google configured, public `clientId`
- `/` → 200
- `/sw.js` → cache version `stride-v11`
- The production JS chunk contains the public `VITE_GOOGLE_CLIENT_ID`
- `POST /api/v1/auth/google/token` with no token → 400; with an invalid token → 502
- Google redirect start still returns 302 for the Go/self-host fallback
- Register/login/me/logout and wrong-password/unknown-email paths
- Snapshot meta/get/put, gzip upload, and a 10 MB gzip download
- Callback error redirects

### Cross-device test procedure

The local verification used a mock API to avoid depending on production OAuth:

1. Create a new account.
2. Complete onboarding.
3. Add/save a course and some library data.
4. Clear IndexedDB, `localStorage`, and cookies.
5. Sign in with the same account.
6. Confirm the profile, university, academic details, and courses are restored.

### What is not yet tested

- A full production Google GIS round trip (popup → consent → `/api/v1/auth/google/token` → restore).
  This requires a normal browser and the production origin in **Authorized JavaScript origins**.
- A post-sign-in Drive import on production, including the one-hour access-token expiry/reconnect
  path.
- Real production cross-device restore from a second physical device.
- Go tests (`go test ./...`) because the installed Go toolchain is older than `go.mod` requires.
- Automated end-to-end browser tests (Playwright/Cypress) — none are set up yet.

---

## 17. Known limitations and technical debt

| Issue | Impact | Suggested follow-up |
| --- | --- | --- |
| GIS access token is short-lived | Drive import needs a reconnect after about an hour | Keep the Go redirect flow for refresh-token self-hosting, or add server-side incremental auth later. |
| Google consent screen may still be in Testing | Non-test Google accounts cannot sign in | Add test users or publish/verify the OAuth app. |
| Snapshot sync is last-write-wins | Concurrent edits on two devices can overwrite each other | Add per-entity sync or conflict-aware snapshots before enabling heavy multi-device editing. |
| One account per browser | Switching students requires sign-out/clear local data | Add an explicit “switch account” flow with safe local-data handling. |
| No account deletion API/UI | Privacy copy may promise more than the app delivers | Add server-side deletion and a Settings action. |
| No password reset / email verification | Accounts depend on the user remembering the password; email ownership is unverified | Add email verification and reset tokens before public launch. |
| Vercel request/response caps | Very large libraries may exceed snapshot limits | Keep gzip; consider chunked/object-storage snapshots or per-entity sync. |
| Server QA is not on Vercel | Production uses the local engine only | Decide whether to enable an LLM provider through serverless functions or route to the Go API. |
| Scanned PDFs are not auto-OCR’d | Image-only PDFs yield little text | Add server-side OCR or client-side page rendering + OCR. |
| Web Push not enabled | Reminders only work while the PWA is open/installed | Add VAPID + push service and background handling. |
| Go toolchain mismatch locally | Go tests cannot run in this environment | Install Go 1.24+ or use the module toolchain. |
| Stray `apps/.git` | Local tooling confusion; not part of root repo | Remove the nested repo after confirming no unique history is needed. |
| No automated E2E tests | Regressions in auth/sync rely on manual testing | Add Playwright tests for auth, onboarding, snapshot restore, and offline reload. |
| Vite chunk-size warning | Large initial bundle | Route-level lazy loading exists; consider manual chunks and asset budgets. |

---

## 18. Blockers and external actions

### To verify Google sign-in in production

1. Open the Google Cloud project that owns the OAuth client.
2. Go to **APIs & Services → Credentials → OAuth 2.0 Client IDs**.
3. Confirm this exact origin is under **Authorized JavaScript origins**:

   ```text
   https://stride-tdg.vercel.app
   ```

   No redirect URI is required for the deployed GIS flow. The callback URI is only for the Go API /
   self-host fallback.
4. If the OAuth consent screen is in **Testing**, add the Google account as a test user.
5. Test the full flow in a normal browser:

   ```text
   https://stride-tdg.vercel.app/login
   → Continue with Google
   → choose account
   → consent
   → /auth/cloud
   → /today
   ```

5. Confirm `GET /api/v1/drive/status` reports connected and a Drive folder can be listed.

### Environment-specific

- This agent environment’s DNS resolves the Vercel domain to unreachable edge IPs. `curl --resolve`
  works; a normal browser/network should not need it.
- The local installed Go is older than `go.mod`; Go tests need a newer toolchain.

---

## 19. Project plan and roadmap

### Phase 0 — already delivered

- Local-first React PWA.
- IndexedDB schema and repositories.
- PDF/text ingestion, local OCR, Drive import.
- Grounded local Q&A, quizzes, adaptive path, gamification.
- Go API and optional n8n orchestration.
- Server-backed accounts, snapshots, cross-device restore, Google OAuth code.
- Asset-loading improvements and service-worker cache update.

### Phase 1 — close the current workstream

- [ ] Confirm the production origin is an authorized JavaScript origin and the Google account is a
      test user if the consent screen is in Testing.
- [ ] Complete a real production Google sign-in and Drive import test.
- [ ] Verify cross-device restore from a second physical device.
- [ ] Add a short production runbook and rotate/confirm all secrets.
- [ ] Remove the stray `apps/.git` from the local working copy.
- [ ] Decide whether the compatibility `/v1/sync/*` endpoints should stay or be documented as no-ops.

### Phase 2 — account hardening

- [ ] Email verification.
- [ ] Password reset flow.
- [ ] Account deletion API + Settings UI.
- [ ] Explicit “switch account” flow.
- [ ] Rate limiting / abuse protection on auth and link-fetch endpoints.
- [ ] Audit logs or at least server-side error monitoring.
- [ ] Add automated auth/sync E2E tests.

### Phase 3 — sync quality

- [ ] Per-entity incremental sync or a conflict-aware snapshot strategy.
- [ ] Snapshot schema versioning and migrations across app versions.
- [ ] Background sync/retry with user-visible status when a backup fails repeatedly.
- [ ] Snapshot size telemetry and a cleanup policy.
- [ ] Optional “restore a previous backup” history.

### Phase 4 — study engine

- [ ] Server-side LLM QA with the same citation contract.
- [ ] Server-side OCR for scanned PDFs.
- [ ] Better chunking/ranking and evaluation fixtures.
- [ ] Quiz quality evaluation and distractor generation.
- [ ] Study-plan explanations and teacher-style feedback.
- [ ] Provider abstraction so local, Go, and hosted models can share one interface.

### Phase 5 — platform and reach

- [ ] Tauri desktop packaging.
- [ ] Mobile-friendly/offline polish and install prompts.
- [ ] Web Push/VAPID reminders.
- [ ] Server-backed notifications via n8n or a scheduler.
- [ ] Optional study groups or shared course packs (only if the privacy model is redesigned).
- [ ] Observability: error reporting, privacy-safe analytics, and health dashboards.

---

## 20. Impromptu / future feature ideas

These are **not commitments**. They are ideas that fit the product direction and should be evaluated
against the offline-first, grounded, calm constraints.

| Idea | Why it might fit | Caveats |
| --- | --- | --- |
| Tauri desktop app | Students study on laptops; native storage and offline behavior are a natural fit. | Requires swapping IndexedDB for SQLite or embedding a webview storage layer. |
| Push reminders | Daily study nudges are more useful when the PWA is closed. | Needs VAPID, a push service, permission UX, and background handling. |
| Server-side OCR | Scanned PDFs are common in university materials. | Cost, privacy, and provider choice; should remain optional. |
| “Explain this page” from a citation | Natural extension of grounded answers. | Needs page-level context and careful prompt/citation design. |
| Study groups / shared course packs | Students often share materials. | Conflict, consent, and privacy model are nontrivial; do not bolt onto personal accounts casually. |
| Backup history / restore points | Protects against a bad last-write-wins overwrite. | Storage cost and retention policy. |
| Import from Notion/Obsidian | More source coverage. | Each provider needs auth, parsing, and rate-limit work. |
| Calendar integration | Turn study plans into real calendar blocks. | OAuth scope expansion and two-way sync complexity. |
| Voice notes / lecture transcription | Captures material students already produce. | Audio storage, transcription cost, and privacy. |
| AI-generated practice exams | High-value exam prep. | Quality evaluation and citation grounding are hard. |
| Offline media cache | Lecture recordings and diagrams. | Storage pressure and eviction policy. |
| Streak repair / freeze store | Gentle accountability without guilt. | Must stay non-predatory and transparent. |
| Accessibility audit + keyboard-first study mode | The product already targets WCAG contrast. | Needs screen-reader and motor-access testing. |
| Data portability zip | Trust and ownership. | Export format, attachments, and import validation. |
| Public read-only course pages | Sharing without exposing personal data. | New privacy model; keep separate from private study data. |

### Product principles for future features

1. **Grounding beats fluency.** Never introduce an answer path that cannot cite the student’s material.
2. **Offline is a feature, not a fallback.** New features should degrade gracefully without a network.
3. **Calm over engagement.** Do not add dark patterns, loss-aversion loops, or noisy social pressure.
4. **One student’s data is not another student’s data.** Treat snapshots and Drive tokens as sensitive.
5. **Keep the first load fast.** New dependencies must justify their bundle and runtime cost.
6. **Prefer reversible changes.** Snapshot/schema migrations need a rollback story.

---

## 21. Key design decisions and tradeoffs

| Decision | Rationale | Tradeoff |
| --- | --- | --- |
| IndexedDB as local source of truth | Offline study, fast reads, no network dependency. | Browser storage can be cleared; restore depends on cloud snapshot. |
| Full snapshot sync | Simple, robust for one-device-at-a-time use. | Last-write-wins; large libraries hit request/response limits. |
| Vercel Functions + Blob | Same-origin auth, no separate server, private durable storage. | Vendor coupling; Blob latency and platform limits. |
| Signed HttpOnly cookies | Simpler and safer than storing bearer tokens in JS. | Same-site constraints; cross-origin deployments need care. |
| Google Drive server proxy | Keeps client secret server-side; avoids CORS and token exposure. | All Drive traffic depends on the API; 4 MB proxy cap. |
| Local-first AI | Works offline and avoids per-query cost. | Extractive answers are less fluent than a hosted LLM. |
| Separate Go API | Self-hosting, ingestion, jobs, n8n. | Two backends to maintain; production does not use it. |
| One account per browser | Prevents accidental data mixing. | Account switching is awkward. |
| Gzip snapshots | Keeps large libraries under Vercel limits. | CPU cost and base64 overhead on upload. |

---

## 22. Onboarding checklist for the next senior developer

1. Read this document, then [`ARCHITECTURE.md`](./ARCHITECTURE.md),
   [`OFFLINE_STRATEGY.md`](./OFFLINE_STRATEGY.md), and [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md).
2. Install Node 22+, pnpm 12, and Go 1.24+ (for the optional API).
3. Run the web app:

   ```bash
   cd apps/web
   cp .env.example .env
   pnpm install
   pnpm typecheck
   pnpm build
   pnpm dev
   ```

4. Decide which backend you are testing against:
   - same-origin production API (`VITE_API_URL=/api`), or
   - local Go API (`VITE_API_URL=http://localhost:8080`).
5. Create a test account, complete onboarding, add a course, add a small text PDF, ask a question,
   take a quiz, then clear site data and sign in again to verify restore.
6. Verify the service worker and offline reload in a normal browser.
7. Review the Google OAuth setup in [`GOOGLE_DRIVE_SETUP.md`](./GOOGLE_DRIVE_SETUP.md) and confirm
   the production origin is under **Authorized JavaScript origins**.
8. Read the env/secret checklist in [`API_KEYS_AND_ENV.md`](./API_KEYS_AND_ENV.md).
9. Before changing schema, add a new Dexie version and think through snapshot import compatibility.
10. Before changing auth/sync, test both “same device with dirty local changes” and “new device with
    an existing snapshot.”

---

## 23. Key commands and references

```bash
# Web app
cd apps/web
pnpm install
pnpm dev          # http://localhost:3000
pnpm typecheck
pnpm build
pnpm preview

# Optional Go API
cd apps/api
cp .env.example .env
go run ./cmd/stride-api
go test ./...

# Optional n8n
cp .env.n8n.example .env.n8n
docker compose -f docker-compose.n8n.yml up -d
```

References:

- [`README.md`](../README.md) — quick start and feature summary.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — system design and data flow.
- [`OFFLINE_STRATEGY.md`](./OFFLINE_STRATEGY.md) — local-first storage and sync.
- [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) — palette, type, components, motion, accessibility.
- [`GOOGLE_DRIVE_SETUP.md`](./GOOGLE_DRIVE_SETUP.md) — OAuth client, scopes, redirects.
- [`API_KEYS_AND_ENV.md`](./API_KEYS_AND_ENV.md) — every key and where it belongs.
- [`N8N_ORCHESTRATION.md`](./N8N_ORCHESTRATION.md) — optional workflow orchestration.

---

## 24. Open questions for the product owner

1. Should Stride Cloud support multiple student accounts on one browser, or is “one active account
   per browser” acceptable for launch?
2. Is account deletion required before inviting real students? If yes, what should happen to the
   snapshot and Drive token?
3. Should production Google sign-in be limited to test users until the OAuth consent screen is
   verified?
4. What is the maximum acceptable library size? That determines whether snapshot sync can remain the
   long-term model.
5. Is a hosted LLM required for launch, or is the local extractive engine acceptable for the first
   cohort?
6. Should offline restore work without the cloud (for example, via a user-downloaded snapshot)?
7. Which platform is next: better mobile PWA, Tauri desktop, or native mobile?
8. What is the retention policy for backups and deleted accounts?
9. Should reminders be in-app only, or is Web Push worth the permission/ops complexity?
10. Is there a privacy requirement to keep all study data on-device, or is private cloud storage
    acceptable to the target students?

---

## 25. Glossary

| Term | Meaning |
| --- | --- |
| **Stride Cloud** | The server-backed account and snapshot service on Vercel. |
| **Snapshot** | A full JSON export of all IndexedDB tables for one account. |
| **Dirty cache** | Local IndexedDB changes that have not yet been uploaded. |
| **Grounded answer** | An answer built only from indexed source chunks, with citations. |
| **Chunk** | A page-aware passage extracted from a source document. |
| **Mastery** | Per-topic learning state used to order review and practice. |
| **Outbox** | Local queue of pending mutations flushed when online/visible. |
| **SSRF** | Server-side request forgery; mitigated by rejecting private hosts on link fetches. |
| **Vercel Blob** | Private object storage used for accounts and snapshots. |
| **Go API** | Optional/self-hosted backend in `apps/api`; not the production Vercel backend. |

---

*This document should be updated whenever the architecture, auth model, sync semantics, or roadmap
changes. Keep the “current status” and “blockers” sections honest — they are the first thing the next
developer will read.*
