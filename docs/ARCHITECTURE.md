# StrideApp Architecture

> **Production note.** The deployed StrideApp uses the `apps/web/api` Vercel Functions plus private
> Vercel Blob storage for accounts, sessions, the Drive proxy, and snapshots. IndexedDB remains the
> offline cache and local working copy. The Go API sections below describe the optional
> local/self-hosted architecture. Where they say the Go API owns durable state, read “the configured
> Stride API” — Vercel Functions for the deployment, Go + SQLite for self-hosting.

## 1. Principles

1. **Local-first.** React reads and writes IndexedDB through repositories. The study loop works
   with no network.
2. **Source-grounded by construction.** Retrieval runs before generation; every answer, quiz, and
   flashcard carries chunk/page citations. No supporting passage means a refusal, not a guess.
3. **Text, not files.** Drive binaries are streamed, parsed, chunked, and deleted. The durable
   store holds extracted text, page numbers, headings, and metadata only.
4. **Go owns durable state.** Accounts, sessions, Drive tokens, jobs, sync events, and snapshots
   live in the Go API + SQLite. IndexedDB remains the browser's source of truth for study state.
5. **n8n is a worker, not a database.** n8n receives signed work requests, calls external services,
   and posts signed results back. It never becomes the system of record and never receives a user
   session cookie.
6. **No secrets in the browser.** OAuth, email, OCR, AI, YouTube, and n8n credentials stay in server
   or n8n environment variables. `VITE_*` values are public by definition.

---

## 2. System shape

```
┌──────────────────────────────────────────────────────────────────────┐
│ React 19 + Vite PWA (static dist)                                    │
│                                                                      │
│  Pages: Today / Ask / Library / Study / Quiz / Progress / Settings   │
│         Public: Landing / Download / Terms / Privacy / Offline       │
│      │                                                               │
│      ├── Repository layer ──► IndexedDB (Dexie)  ← browser truth     │
│      ├── Local retrieval ──► cached chunks ──► cited answers         │
│      ├── Local OCR ──► tesseract.js ──► editable transcription       │
│      ├── Agent ──► courses, attachments, quizzes, flashcards, video  │
│      ├── Service worker ──► app shell, routes, icons, offline page   │
│      └── Sync outbox ──► replay when online                          │
└────────────────────────────────┬─────────────────────────────────────┘
                                 │ optional HTTPS
┌────────────────────────────────▼─────────────────────────────────────┐
│ Go API (net/http + SQLite)                                           │
│                                                                      │
│  Auth ──► Google OAuth / dev session / HttpOnly cookie               │
│  Drive ──► OAuth token store ──► file metadata ──► ingest jobs        │
│  Ingest ──► stream ──► extract text ──► chunk ──► delete temp        │
│  Retrieval ──► chunk term index ──► ranked passages                  │
│  Grounded QA ──► numbered sources ──► citation validation            │
│  Sync ──► snapshots, progress, attempts, callback receipts           │
│  Orchestration ──► signed n8n requests + signed callbacks            │
│  Internal API ──► service-token retrieval, reminders, notifications  │
└────────────────────────────────┬─────────────────────────────────────┘
                                 │ signed HTTP + HMAC
┌────────────────────────────────▼─────────────────────────────────────┐
│ n8n (optional, self-hosted community edition)                        │
│                                                                      │
│  reminders / drive-index / document-upload / ocr / youtube /         │
│  adaptive / weekly-summary / grounded-agent                          │
└──────────────────────────────────────────────────────────────────────┘
```

### Why a static PWA plus a separate Go API?

- The PWA can be hosted on Vercel, a CDN, or the Go server itself. No Node server runtime is needed.
- Local-first behavior is honest: the app opens and studies from IndexedDB when offline.
- The Go API owns secrets and background work; it can serve `apps/web/dist` for a single-origin
  deployment so the session cookie is first-party.
- n8n is optional. If it is unavailable, Go still stores jobs and the app falls back to local
  retrieval and on-device OCR.

---

## 3. Data flow

### Ask (local mode)

```
question
  → tokenize + stopwords
  → score cached chunks (term frequency + heading boost + phrase boost)
  → top passages above threshold?
       no  → grounded refusal ("Your notes don't cover that yet")
       yes → compose extractive answer + citations
  → persist answer in IndexedDB → render citation chips
```

### Ask (server mode)

```
question → POST /v1/ask
  → retrieve over SQLite chunk_terms
  → if no passages: refusal, no model call
  → numbered source prompt → configured model
  → validate [n] references, attach source metadata
  → persist answer + citations → JSON
```

### Attachments and OCR

- Small files (under 3 MB) are imported directly in the browser.
- Larger material uses a Drive link or folder import; a pasted link alone never grants Drive
  access. OAuth is still required for private files.
- Images and sketches use `tesseract.js` locally. OCR opens an editable draft before the text is
  used as a question or attached as context.
- Temporary chat attachments are session-scoped; the "Keep with course" toggle makes them durable.

### Drive indexing

```
POST /v1/drive/sync { folderId }
  → Drive files.list (recursive, supported MIME types)
  → upsert documents (status=queued, skip unchanged modifiedTime)
  → enqueue ingest job per document
worker:
  → claim job (transactional)
  → Google Doc? export text/plain
    PDF?        stream to temp → text per page
    DOCX?       unzip word/document.xml → paragraphs
    TXT/MD?     stream + decode
  → chunk (~1,100 chars, 15% overlap) with page + heading
  → insert chunks + term index
  → delete temp file
  → document.status = ready
```

### n8n orchestration

```
browser → POST /v1/orchestration/trigger
  → Go stores job
  → Go posts signed envelope to n8n webhook
  → n8n runs workflow and calls back
  → POST /v1/orchestration/callback
      X-Stride-Service: service token
      X-Stride-Timestamp: RFC3339 or unix seconds
      X-Stride-Signature: HMAC-SHA256(timestamp + "." + body)
      X-Stride-Event-ID: stable id for idempotency
  → Go claims callback receipt, updates job, appends sync events
  → client pulls events on its next online tick
```

Callback idempotency uses `X-Stride-Event-ID`, then `eventId`, then a hash of the exact body.
Retries return `{ "ok": true, "duplicate": true }` without duplicating notifications or adaptive
updates. See [N8N_ORCHESTRATION.md](N8N_ORCHESTRATION.md).

### Quiz attempt

```
client answers → local scoring
  → transaction:
      insert attempt
      update topic mastery (difficulty-weighted)
      schedule next review (SM-2-lite)
      mark matching path step done
      award XP + advance streak
  → results screen
  → optional POST /v1/attempts for server mirror
```

---

## 4. Frontend structure

```
apps/web/src/
├── pages/                  # route components
│   ├── landing-page.tsx
│   ├── auth pages, onboarding, welcome/courses
│   ├── today-page.tsx, ask-page.tsx, library-page.tsx
│   ├── study-page.tsx, quiz-page.tsx, progress-page.tsx
│   ├── terms-page.tsx, privacy-page.tsx
│   └── settings-page.tsx, offline-page.tsx, download-page.tsx
├── components/
│   ├── ui/                 # shadcn-style primitives
│   ├── layout/             # shell, sidebar, mobile nav, top bar
│   ├── ask/ library/ study/ quiz/ progress/ settings/ courses/
│   ├── timetable/          # weekly plan and reading blocks
│   ├── gamification/       # streak, XP, daily ring
│   ├── brand/              # owl LogoMark + wordmark
│   ├── legal/              # terms/privacy page shell
│   └── pwa/                # SW manager, offline banner, install
├── lib/
│   ├── db/                 # Dexie schema, seed, repositories
│   ├── agent/              # per-user study agent
│   ├── study/              # retrieval, path, quiz, mastery, import
│   ├── timetable/          # slot generation
│   ├── sync/               # outbox, pull/push
│   ├── api/                # Go client
│   ├── drive/              # Drive link helpers
│   ├── ocr.ts              # tesseract.js wrapper
│   └── types.ts
└── styles/
```

**Route rendering:** all data screens are client components. `AppBoot` opens the database, seeds
demo content when appropriate, registers the service worker, and shows a skeleton until ready.
The Vite build emits static files to `apps/web/dist`.

---

## 5. Backend structure

```
apps/api/
├── cmd/stride-api/main.go
├── internal/app/
│   ├── config.go               # env parsing + capability checks
│   ├── server.go               # net/http ServeMux, middleware, static serving
│   ├── store.go                # SQLite schema + repositories
│   ├── google.go / drive.go    # OAuth + Drive client
│   ├── handlers_auth.go        # Google/dev auth, sessions, me
│   ├── handlers_drive.go       # Drive status/sync/documents
│   ├── handlers_internal.go    # retrieval, reminders, users, progress
│   ├── handlers_orchestration.go
│   ├── handlers_youtube.go
│   ├── orchestration.go        # HMAC, signed callbacks, webhook allow-list
│   └── secure.go               # token encryption
└── Dockerfile
```

### API surface (v1)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/healthz`, `/readyz` | Liveness / DB readiness |
| GET | `/v1/config` | Public capabilities: accounts, Drive, n8n, YouTube |
| GET | `/v1/auth/google/start` | Begin OAuth, state cookie + redirect |
| GET | `/v1/auth/google/callback` | Exchange code, upsert user, session |
| POST | `/v1/auth/dev` | Dev-only session (`DEV_AUTH=true`) |
| POST | `/v1/auth/logout` | Revoke session |
| GET | `/v1/me` | Current user + Drive connection |
| GET | `/v1/drive/status` | Connected? last sync? |
| POST | `/v1/drive/sync` | Index a folder (async jobs) |
| GET | `/v1/documents` | List indexed documents |
| GET | `/v1/documents/{id}` | Metadata + chunk count |
| POST | `/v1/ask` | Grounded answer with citations |
| GET | `/v1/answers` | Answer history |
| POST | `/v1/quizzes/generate` | Generate from topic/documents |
| GET | `/v1/quizzes`, `/v1/quizzes/{id}` | List / fetch |
| POST | `/v1/quizzes/{id}/attempts` | Score + update mastery |
| GET | `/v1/progress` | Topics, attempts, XP, streak |
| GET | `/v1/path` | Adaptive learning path |
| GET | `/v1/sync/pull?since=` | Changes since timestamp |
| POST | `/v1/sync/push` | Mirror local answers/attempts/XP |
| POST | `/v1/orchestration/trigger` | Store + dispatch a signed n8n job |
| GET | `/v1/orchestration/jobs` | List jobs for the current user |
| GET | `/v1/orchestration/jobs/{id}` | Fetch one job |
| POST | `/v1/orchestration/callback` | Signed n8n result callback |
| GET | `/v1/internal/retrieval/search` | Service-token retrieval for n8n |
| GET | `/v1/internal/reminders/due` | Service-token due reminders |
| GET | `/v1/internal/users` | Service-token user list |
| GET | `/v1/internal/users/{id}/snapshot` | Service-token snapshot |
| GET | `/v1/internal/users/{id}/progress` | Service-token progress |
| POST | `/v1/internal/notifications` | Service-token notification queue |
| GET | `/v1/youtube/search` | Optional direct YouTube search |

Auth: HttpOnly `stride_session` cookie (SameSite=Lax locally, None+Secure when cross-site) or
`Authorization: Bearer`. Sessions are random tokens stored hashed in SQLite. n8n uses
`X-Stride-Service` + HMAC, never a user session.

The deployed Vercel web API additionally exposes `POST /api/v1/auth/google/token`. It verifies a
Google Identity Services access token, creates/links the account, and stores the short-lived Drive
grant. The Go API keeps the authorization-code redirect flow for self-hosting and refresh tokens.

---

## 6. Security & privacy

- **OAuth tokens encrypted at rest** with AES-256-GCM; refresh tokens never reach the browser. The
  deployed GIS popup gives the browser a short-lived access token, which is also stored in
  `sessionStorage` for the browser-only Drive fallback.
- **Minimal Google scopes:** Drive read-only + basic profile/email. No write scope.
- **Origin allowlist** for CORS; credentialed requests only from configured origins.
- **CSRF:** OAuth state cookie; mutations require same-site session. Production is same-origin.
- **No document binaries persisted.** Temp files are created with `0600` and deleted on every path.
- **Prompt-injection posture:** retrieved text is untrusted data. The system prompt says so, and
  answers must cite numbered sources; the server refuses when retrieval is empty.
- **n8n boundary:** signed requests in both directions, allow-listed webhook paths, timestamp skew
  limit, service-token auth, and idempotent callback receipts.
- **Request limits:** bounded JSON bodies, configurable answer timeout, Drive file size cap.
- **Logging:** request IDs, status, duration; never document text, tokens, or API keys.
- **Secret hygiene:** no provider keys in `VITE_*` or `apps/web/.env`. Email/OCR/AI keys belong in
  n8n credentials or the Go API environment.

---

## 7. Deployment

### Local development

```bash
cd apps/web && pnpm dev          # http://localhost:3000
cd apps/api && go run ./cmd/stride-api   # http://localhost:8080
```

For local sessions use `DEV_AUTH=true`, `COOKIE_SECURE=false`, `COOKIE_SAME_SITE=lax`, and
`FRONTEND_URL=http://localhost:3000`. If n8n runs in Docker and the API runs on the host, set
`PUBLIC_API_URL=http://host.docker.internal:8080`. If n8n runs natively, use
`http://localhost:8080` instead.

### Single-origin production

```bash
make build
cd apps/api
WEB_DIST=../web/dist PUBLIC_API_URL=https://api.example.com go run ./cmd/stride-api
```

The Go server serves `apps/web/dist` and the first-party session cookie. Use a persistent volume for
`stride.db` and the ingest temp directory.

### Split hosting

- Web: Vercel (static `apps/web/dist`) or any CDN.
- API: a small Go host with HTTPS and a persistent disk.
- Set `FRONTEND_URL`, `ALLOWED_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, and
  `PUBLIC_API_URL` to the public API URL.
- If the API has no public URL yet, use a free Cloudflare Tunnel or ngrok URL for n8n callbacks.
  Do not hard-code a tunnel URL in the repository.

### n8n

Self-hosted n8n community edition is free for personal use and does not require a domain to run
locally. A public HTTPS URL is only needed for external webhooks/callbacks. Options, in order:

1. **Local Docker n8n** for development. `docker compose --env-file .env.n8n -f docker-compose.n8n.yml up -d`.
2. **Cloudflare Tunnel / ngrok** to expose the local API to n8n without buying a domain.
3. **Supabase fallback** if n8n is not viable: Supabase Edge Functions + `pg_cron` can replace
   reminders and scheduled summaries. The Go API already exposes the internal endpoints needed for
   this, and the browser can keep using local retrieval/OCR. This is a fallback, not the default.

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
