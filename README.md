# StrideApp

**A calm, offline-first study companion that only answers from your own documents.**

StrideApp connects to Google Drive, indexes the text of your PDFs and notes without keeping the
originals on your device, and turns them into grounded answers, adaptive quizzes, and a daily
learning path. Everything you generate — answers, quizzes, paths, XP, streaks — is stored locally
first and works offline.

> Personal MVP status. The web app runs entirely from local data (IndexedDB) with a seeded demo
> library, so you can use it before connecting any services. The Go API adds Google Drive sync,
> server-side indexing, and optional LLM answers.

---

## Repository layout

```
StrideApp/
├── apps/
│   ├── web/                 # React 19 + Vite PWA (TypeScript, Tailwind, shadcn/ui)
│   └── api/                 # Go API (Drive, ingestion, retrieval, grounded QA, jobs)
├── docs/
│   ├── DESIGN_SYSTEM.md     # Colors, type, components, motion
│   ├── ARCHITECTURE.md      # System design, data flow, security
│   └── OFFLINE_STRATEGY.md  # Local-first storage, service worker, sync
├── Makefile
└── README.md
```

## Quick start

### 1. Web app (works on its own)

```bash
cd apps/web
pnpm install
pnpm dev               # http://localhost:3000
```

The first launch seeds a small demo library, quiz set, learning path, and progress history.
Use the app fully offline. Reset or export your data from **Settings → Data & storage**.

```bash
pnpm build             # static production build to apps/web/dist
pnpm preview           # serve the production build locally
```

### 2. Go API (optional for Drive + server indexing)

```bash
cd apps/api
cp .env.example .env
go mod tidy
go run ./cmd/stride-api
```

Health check: `GET http://localhost:8080/healthz`.

With `DEV_AUTH=true` you can create a local dev session without Google:

```bash
curl -c cookies.txt -X POST http://localhost:8080/v1/auth/dev
curl -b cookies.txt http://localhost:8080/v1/me
```

To use Google Drive, create an OAuth client in Google Cloud Console with the redirect URI
`http://localhost:8080/v1/auth/google/callback`, enable the Drive API, and fill
`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`.

### 3. Single-origin production

```bash
make build
cd apps/api
WEB_DIST=../web/dist go run ./cmd/stride-api
# open http://localhost:8080
```

The API serves the built PWA when `WEB_DIST` points at `apps/web/dist`. This also makes the
session cookie first-party and simplifies deployment.

## What works in the MVP

- **Grounded Q&A** — local retrieval over indexed chunks with visible page citations; refuses when
  the library has no supporting passage. Server mode adds an LLM but keeps the same citation contract.
- **Adaptive path** — mastery per topic, weak-area ordering, spaced review dates, and a daily plan.
- **Quizzes** — immediate feedback, explanations, citations, XP, mastery updates, and attempt history.
- **Gamification** — XP levels, daily goal ring, streak with freezes, weekly activity, achievements.
- **Offline-first** — IndexedDB as the source of truth, service worker app-shell cache, background
  outbox for mutations, and persistent-storage requests.
- **Drive without bulk downloads** — the Go worker streams each file to a temp file, extracts text,
  stores only chunks, and deletes the original. Google Docs are exported as text.

## Known MVP limits

- Scanned PDFs are not OCR'd yet (text-layer PDFs only).
- Web notifications are reliable while the PWA is open or installed; scheduled push needs a push
  service (designed for, not enabled).
- The demo library is seeded content. Connect the Go API and Google Drive for your real files.
- Desktop packaging (Tauri) is planned; the storage layer is behind a repository interface to make
  swapping IndexedDB for SQLite straightforward.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/OFFLINE_STRATEGY.md](docs/OFFLINE_STRATEGY.md).
