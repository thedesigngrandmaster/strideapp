# StrideApp

**A calm, offline-first study companion that only answers from your own documents.**

StrideApp connects to Google Drive, indexes the text of your PDFs and notes without keeping the
originals on your device, and turns them into grounded answers, adaptive quizzes, and a daily
learning path. IndexedDB is the offline cache and local working copy. Stride Cloud accounts keep
your library, answers, quizzes, courses, and progress in sync across devices.

> Personal MVP status. The deployed web app uses server-backed Stride Cloud accounts on Vercel
> Functions with private Vercel Blob storage. After the first sign-in the study loop keeps working
> from IndexedDB when offline. The optional Go API remains for local development, self-hosting,
> Drive ingestion, retrieval, and n8n orchestration.

---

## Repository layout

```
StrideApp/
├── apps/
│   ├── web/                 # React 19 + Vite PWA (TypeScript, Tailwind, shadcn/ui)
│   │   └── api/             # Vercel Functions: accounts, snapshots, Drive proxy
│   └── api/                 # Optional Go API (local/self-hosted ingestion, QA, jobs)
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

### 1. Web app + a Stride API

```bash
cd apps/web
cp .env.example .env   # points VITE_API_URL at localhost:8080 by default
pnpm install
pnpm dev               # http://localhost:3000
```

The web app needs a Stride Cloud API for sign-up and cross-device restore. For local development,
run the optional Go API below. To use the deployed same-origin API instead, set
`VITE_API_URL=/api` and serve the app from the deployment domain.

First launch asks you to create a Stride Cloud account, then collects your courses. You can add a
course with code, title, type, credit units, and primary materials. Upload files, import a Drive
folder, or paste a link. After the first sign-in, the app keeps working offline from IndexedDB.
Reset or export your data from **Settings → Data & storage**.

```bash
pnpm build             # static production build to apps/web/dist
pnpm preview           # serve the production build locally
```

### 2. Local Go API (optional)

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

### 3. Deployed Stride Cloud on Vercel

The production deployment runs the static Vite app and the serverless API from `apps/web`. Accounts
and snapshots are private Vercel Blob objects, and sessions use signed HttpOnly cookies.

Set these Vercel environment variables for **Production**, **Preview**, and **Development**:

- `VITE_API_URL=/api` — same-origin API requests.
- `AUTH_SECRET` — a long random string used to sign sessions and OAuth state.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` — the Google OAuth client.
- `VITE_GOOGLE_CLIENT_ID` — the same public client ID, embedded in the web build for the Google
  Identity Services popup. Never put the client secret in a `VITE_*` variable.
- `BLOB_READ_WRITE_TOKEN` — created when the Vercel Blob store is connected.

Add the production web origin (for example `https://stride-tdg.vercel.app`) to **Authorized
JavaScript origins** in the Google Cloud OAuth client. The deployed web app does not need a redirect
URI. `GOOGLE_REDIRECT_URL` is only for the Go API / self-hosted redirect fallback. Deploy only
`apps/web` (or stage that directory before deploying) so local `.env` files and the Go API secrets
are never uploaded. `apps/web/vercel.json` routes `/api/*` to `apps/web/api/index.js` and falls back
to the SPA.

### 4. Self-hosted single-origin

```bash
make build
cd apps/api
WEB_DIST=../web/dist go run ./cmd/stride-api
# open http://localhost:8080
```

The Go API serves the built PWA when `WEB_DIST` points at `apps/web/dist`. This also makes the
session cookie first-party and simplifies self-hosting.

## What works in the MVP

- **Grounded Q&A** — local retrieval over indexed chunks with visible page citations; refuses when
  the library has no supporting passage. Server mode adds an LLM but keeps the same citation contract.
- **Adaptive path** — mastery per topic, weak-area ordering, spaced review dates, and a daily plan.
- **Quizzes** — immediate feedback, explanations, citations, XP, mastery updates, and attempt history.
- **Gamification** — XP levels, daily goal ring, streak with freezes, weekly activity, achievements.
- **Stride Cloud accounts** — server-backed accounts with signed HttpOnly sessions, encrypted Google
  Drive tokens, and automatic private snapshot backups.
- **Offline-first** — IndexedDB as the offline cache and local working copy, service worker app-shell
  cache, background outbox for mutations, and persistent-storage requests.
- **Local OCR** — photos and hand-drawn sketches are transcribed with tesseract.js, then shown in
  an editable draft before they become a question or attachment.
- **Drive without bulk downloads** — the Go worker streams each file to a temp file, extracts text,
  stores only chunks, and deletes the original. Google Docs are exported as text.
- **Plain-language legal pages** — public `/terms` and `/privacy` pages cover accounts, content,
  AI limits, Drive, local storage, cloud processing, and deletion choices.
- **Move to another device** — sign in with the same Stride Cloud account on a laptop, tablet, or
  phone. The latest snapshot restores automatically after sign-in, and local changes back up
  automatically. Manual backup and restore controls remain available in Settings.
- **Reading comfort** — **Settings → Appearance** switches between the default off-white palette
  and a soft charcoal “not-so-dark” mode. Both themes target WCAG AA contrast or better, and the
  existing fonts and brand colors stay the same.

## Known MVP limits

- Cross-device sync is snapshot-based, not real-time collaboration. The newest snapshot wins if two
  devices edit at the same time.
- A network connection is needed for the first sign-in and to create an account. Offline study
  continues from IndexedDB after that.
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
