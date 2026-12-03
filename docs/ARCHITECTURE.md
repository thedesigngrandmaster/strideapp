# StrideApp Architecture

## 1. Principles

1. **Local-first.** The UI reads and writes IndexedDB. The app is fully usable with no network.
2. **Source-grounded by construction.** Retrieval happens before generation; every answer carries
   chunk-level citations. No supporting chunk → no answer.
3. **Text, not files.** Drive binaries are streamed to a temp file, parsed, and deleted. The
   durable store holds extracted text, page numbers, and metadata only.
4. **One contract, two runtimes.** The web app can answer/quiz locally for the MVP, while the Go
   API exposes the same shapes for Drive sync and LLM-backed answers.
5. **Swap the shell, keep the core.** Storage is behind repositories so a future Tauri desktop
   build can replace IndexedDB with SQLite.

---

## 2. System shape

```
┌─────────────────────────────────────────────────────────────────────┐
│ Next.js 15 PWA (static export)                                      │
│                                                                     │
│  App shell ── Dashboard / Ask / Library / Study / Quiz / Progress   │
│      │                                                              │
│      ├── Repository layer ──► IndexedDB (Dexie)  ← source of truth  │
│      ├── Local retrieval ──► cached chunks ──► extractive answers   │
│      ├── Gamification ──► XP, streak, freezes, mastery              │
│      ├── Service worker ──► app shell cache, offline fallback       │
│      └── Sync outbox ──► replay when online                         │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ optional HTTPS / same-origin
┌───────────────────────────────▼─────────────────────────────────────┐
│ Go API (chi + SQLite)                                               │
│                                                                     │
│  OAuth (Google) ──► encrypted token store                           │
│  Drive sync ──► list folders ──► enqueue jobs                       │
│  Worker ──► stream file ──► extract text ──► chunk ──► delete temp  │
│  Retrieval ──► chunk_terms index ──► ranked passages                │
│  Grounded QA ──► prompt with numbered sources ──► validate cites    │
│  Quizzes / progress / sync endpoints                                │
│  Static host for apps/web/out (single-origin deploy)                │
└─────────────────────────────────────────────────────────────────────┘
```

### Why static export + separate Go API?

- The PWA is a static bundle; hosting is trivial and the service worker can precache every route.
- No Next.js server runtime is needed, so local-first behavior is honest and deployment is cheap.
- The Go API owns secrets (OAuth, LLM keys) and background work.
- In production, the Go server can serve `apps/web/out` so the session cookie is first-party.

---

## 3. Data flow

### Ask (local mode)

```
question
  → tokenize + stopwords
  → score cached chunks (term frequency + heading boost + phrase boost)
  → top 3 passages above threshold?
       no  → grounded refusal ("Your notes don't cover that yet")
       yes → compose extractive answer + citations
  → persist answer in IndexedDB → render citation chips
```

### Ask (server mode)

```
question → POST /v1/ask
  → retrieval over SQLite chunk_terms (BM25-ish)
  → if no passages: refusal, no LLM call
  → build numbered source prompt → LLM
  → validate [n] references, attach source metadata
  → persist answer + citations → JSON
```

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
├── app/                    # routes (static export)
│   ├── (app)/              # authenticated shell
│   │   ├── page.tsx        # dashboard
│   │   ├── ask/
│   │   ├── library/
│   │   ├── study/
│   │   ├── quiz/
│   │   ├── progress/
│   │   └── settings/
│   └── offline/
├── components/
│   ├── ui/                 # shadcn-style primitives
│   ├── layout/             # shell, sidebar, mobile nav
│   ├── dashboard/ ask/ library/ study/ quiz/ progress/ settings/
│   ├── gamification/       # streak, XP, daily ring
│   └── pwa/                # SW manager, offline banner, install
├── lib/
│   ├── db/                 # Dexie schema, seed, repositories
│   ├── study/              # retrieval, path, quiz, mastery
│   ├── sync/               # outbox, pull/push
│   ├── api/                # Go client
│   ├── gamification.ts
│   └── types.ts
└── styles/
```

**Route rendering:** all data screens are client components. The root layout is a server
component that loads fonts and metadata. `AppShell` boots the database, seeds demo data on first
run, registers the service worker, and shows a skeleton until ready.

---

## 5. Backend structure

```
apps/api/
├── cmd/stride-api/main.go
├── internal/
│   ├── config/             # env parsing + validation
│   ├── httpapi/            # router, middleware, handlers
│   ├── store/              # SQLite open/migrate + repositories
│   ├── domain/             # shared structs
│   ├── drive/              # OAuth + Drive client
│   ├── ingest/             # extractors, chunker, service
│   ├── retrieval/          # tokenizer, term index, ranking
│   ├── llm/                # extractive / Ollama / OpenAI-compatible
│   ├── jobs/               # durable SQLite job queue worker
│   └── secret/             # AES-GCM token encryption
└── migrations/
```

### API surface (v1)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/healthz`, `/readyz` | Liveness / DB readiness |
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

Auth: HttpOnly `stride_session` cookie (SameSite=Lax, Secure in production) or
`Authorization: Bearer`. Sessions are random 32-byte tokens stored hashed in SQLite.

---

## 6. Security & privacy

- **OAuth tokens encrypted at rest** with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`); refresh tokens are
  never sent to the browser.
- **Minimal scopes:** `drive.readonly` + `userinfo.email` + `userinfo.profile`. No write scope.
- **Origin allowlist** for CORS; credentialed requests only from `WEB_ORIGIN`.
- **CSRF:** OAuth state cookie; mutations require same-site session. For cross-origin dev,
  `SameSite=Lax` still blocks cross-site POSTs; production is same-origin.
- **No document binaries persisted.** Temp files are created with `0600`, deleted on every path.
- **Prompt-injection posture:** retrieved text is untrusted data. The system prompt says so, and
  answers must cite numbered sources; the server refuses when retrieval is empty.
- **Request limits:** 1 MB JSON bodies, 60s answer timeout, configurable file size cap.
- **Logging:** request IDs, status, duration; never log document text or tokens.

---

## 7. Deployment

### Personal / single user

1. `make build` → `apps/web/out` + `apps/api/stride-api`.
2. Run the API with `WEB_DIST=../web/out` behind Caddy/nginx with HTTPS.
3. Use a persistent volume for `stride.db` and `INGEST_TEMP_DIR`.
4. Set `GOOGLE_REDIRECT_URL` to `https://your.domain/v1/auth/google/callback`.

### Later: multi-user / remote sync

- Add `user_id` scoping (already present) + Postgres adapter behind the store interface.
- Add object storage for optional thumbnails (never full documents by default).
- Add a real push service (VAPID) for scheduled reminders.
- Add vector embeddings (`sqlite-vec` or pgvector) as a second retrieval signal; keep lexical
  retrieval as the always-available baseline.

---

## 8. Roadmap

| Phase | Focus |
| --- | --- |
| MVP (this repo) | Local-first PWA, demo library, grounded local answers, quizzes, path, gamification, Go API skeleton |
| 1 | Real Drive folder sync end-to-end, PDF/DOCX ingestion, server answers |
| 2 | Quiz generation quality, flashcard mode, OCR for scans |
| 3 | Encrypted remote sync, multi-device, Web Push reminders |
| 4 | Tauri desktop shell with SQLite + local file imports |
