# StrideApp

**A calm, offline-first study companion that only answers from your own documents.**

StrideApp connects to Google Drive, indexes the text of your PDFs and notes without keeping the
originals on your device, and turns them into grounded answers, adaptive quizzes, and a daily
learning path. Everything you generate — answers, quizzes, paths, XP, streaks — is stored locally
first and works offline.

> Personal MVP status. The web app runs entirely from local data (IndexedDB); no polling or answer
> generation depends on a remote model. The Go API adds accounts, encrypted Google Drive access,
> cross-device snapshots, retrieval, and n8n orchestration. n8n handles schedules and external
> services, but Go + IndexedDB remain the source of truth.

---

## Repository layout

```
StrideApp/
├── apps/
│   ├── web/                 # React 19 + Vite PWA (TypeScript, Tailwind, shadcn/ui)
│   └── api/                 # Go API (Drive, ingestion, retrieval, grounded QA, jobs)
├── infra/n8n/               # Workflow templates and import notes
├── docs/
│   ├── DESIGN_SYSTEM.md     # Colors, type, components, motion
│   ├── ARCHITECTURE.md      # System design, data flow, security
│   ├── OFFLINE_STRATEGY.md  # Local-first storage, service worker, sync
│   ├── N8N_ORCHESTRATION.md # Go vs n8n, workflows, HMAC, AI Agent
│   ├── GOOGLE_DRIVE_SETUP.md # OAuth client, scopes, redirects, troubleshooting
│   └── API_KEYS_AND_ENV.md  # Every key/OAuth secret and where it goes
├── docker-compose.n8n.yml
├── .env.n8n.example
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

First launch asks for your courses; you can add a course with code, title, type, credit units, and
primary materials. Upload files, import a Drive folder, or paste a link. Use the app fully offline.
Reset or export your data from **Settings → Data & storage**.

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

The API loads `apps/api/.env` automatically. Exported environment variables take precedence over
the file, so production values are never overwritten by a local `.env`.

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
- **Local OCR** — photos and hand-drawn sketches are transcribed with tesseract.js, then shown in
  an editable draft before they become a question or attachment.
- **Drive without bulk downloads** — the Go worker streams each file to a temp file, extracts text,
  stores only chunks, and deletes the original. Google Docs are exported as text.
- **Plain-language legal pages** — public `/terms` and `/privacy` pages cover accounts, content,
  AI limits, Drive, local storage, cloud processing, and deletion choices.
- **Move to another device** — sign in to the same Stride Cloud account, choose **Back up now** on
  the first device, then **Restore on this device** on the second. This is a manual snapshot, not
  live sync; local-only accounts remain tied to one browser.
- **Reading comfort** — **Settings → Appearance** switches between the default off-white palette
  and a soft charcoal “not-so-dark” mode. Both themes target WCAG AA contrast or better, and the
  existing fonts and brand colors stay the same.

## Known MVP limits

- Scanned PDFs are not OCR'd automatically yet; text-layer PDFs, images, and sketches work.
- Web notifications are reliable while the PWA is open or installed; scheduled push needs a push
  service (designed for, not enabled).
- Google Drive, YouTube, OCR providers, and n8n need network/credentials. The app degrades to local
  retrieval, local OCR, and no recommendations.
- Desktop packaging (Tauri) is planned; the storage layer is behind a repository interface to make
  swapping IndexedDB for SQLite straightforward.
- n8n reminders are pulled as notifications while the PWA is online. True background Web Push/VAPID
  is a later step.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/OFFLINE_STRATEGY.md](docs/OFFLINE_STRATEGY.md),
[docs/GOOGLE_DRIVE_SETUP.md](docs/GOOGLE_DRIVE_SETUP.md),
[docs/N8N_ORCHESTRATION.md](docs/N8N_ORCHESTRATION.md), and
[docs/API_KEYS_AND_ENV.md](docs/API_KEYS_AND_ENV.md).

## n8n orchestration (optional)

n8n owns schedules, external API calls, and multi-step AI workflows. The Go API stores jobs, sync
events, snapshots, and retrieval. A user session never goes to n8n.

```bash
cp .env.n8n.example .env.n8n
# fill in the three generated secrets
docker compose -f docker-compose.n8n.yml up -d
# n8n editor: http://localhost:5678
```

Import a template from `infra/n8n/workflows/`, attach the Header Auth credential, and activate it.
See [docs/N8N_ORCHESTRATION.md](docs/N8N_ORCHESTRATION.md) for the workflows, signed callback
contract, and AI Agent grounding rules.

### Is n8n free? Do I need a domain?

Self-hosted n8n community edition is free for personal use, and Docker itself is free. A domain is
not required for local development: the n8n editor and webhooks work on `localhost`. A public HTTPS
URL is only needed when a remote service must call the API or n8n. If you do not have one yet:

1. Use local Docker n8n while building and testing.
2. Use a free Cloudflare Tunnel or ngrok URL to expose the local API for webhook testing.
3. If n8n is not viable, the Go API already exposes internal retrieval, reminder, user, progress,
   and notification endpoints. A Supabase Edge Function + `pg_cron` fallback can call those
   endpoints for scheduled reminders/summaries. The app keeps working locally either way.

Never commit a tunnel URL or a real n8n secret. Put them in `.env.n8n` (ignored) and rotate them if
they were shared.

All OAuth clients and API keys are listed in
[docs/API_KEYS_AND_ENV.md](docs/API_KEYS_AND_ENV.md).
