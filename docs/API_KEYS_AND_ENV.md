# API keys, OAuth clients, and environment files

> **Production deployment note.** The deployed Stride Cloud API (`apps/web/api`) runs as Vercel
> Functions and stores private account/snapshot objects in Vercel Blob. Its production variables are
> `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `VITE_GOOGLE_CLIENT_ID`,
> `BLOB_READ_WRITE_TOKEN`, and `VITE_API_URL=/api`. The web build needs the public
> `VITE_GOOGLE_CLIENT_ID`; the server uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
> `GOOGLE_REDIRECT_URL` is only needed for the Go API / self-hosted redirect fallback. The Go API
> checklist in this document applies to local development and self-hosting.

This page is the complete key checklist for running StrideApp locally or in production. It is
written for the current codebase:

- `apps/web/.env` — public browser configuration only. **Never put a secret in a `VITE_*` value.**
- `apps/api/.env` — Go API secrets and OAuth credentials.
- `.env.n8n` — n8n, Docker, and optional AI/OCR/email credentials (copy from `.env.n8n.example`).

The Go API loads `apps/api/.env` automatically when started with `go run ./cmd/stride-api`.
Exported environment variables take precedence, so a local file never overwrites production
secrets injected by the host.

The local-first app does **not** need any key to read uploads, index text, answer from IndexedDB,
run quizzes, or show the timetable. Keys unlock cloud accounts, Drive, n8n automation, and optional
external quality upgrades.

---

## 1. Which keys are actually required?

| Feature | Key / secret | Required? | Where it lives |
| --- | --- | --- | --- |
| Local web app + IndexedDB | none | No key | — |
| Browser OCR (printed + handwriting) | none* | No key | `apps/web` (tesseract.js) |
| Email/password accounts | `SESSION_SECRET` | Yes for cloud accounts | `apps/api/.env` |
| Google sign-in + Drive (deployed web) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `VITE_GOOGLE_CLIENT_ID` | Yes for Google/Drive | Server env + `apps/web/.env` |
| Go API / redirect fallback | `GOOGLE_REDIRECT_URL` | Optional | `apps/api/.env` |
| Browser-only Drive fallback | `VITE_GOOGLE_CLIENT_ID` | Optional | `apps/web/.env` |
| YouTube recommendations in Go | `YOUTUBE_API_KEY` | Optional | `apps/api/.env` |
| n8n orchestration | `N8N_SERVICE_TOKEN`, `N8N_SHARED_SECRET`, `N8N_ENCRYPTION_KEY` | Yes for n8n | API + n8n env |
| n8n AI Agent | one LLM provider key (OpenAI / Anthropic / Gemini) | Optional | n8n credential |
| n8n cloud OCR | Google Vision / Mathpix / Azure / OpenAI Vision | Optional | n8n credential or env |
| Weekly email summary | SMTP password or Resend/SendGrid key | Optional | n8n credential |
| Web Push notifications | VAPID public/private key | Optional (not wired yet) | API + web env |

\* Browser OCR downloads Tesseract language data (for example `eng.traineddata`) from a CDN on
first use. It works after that offline, but the first run needs network access. No account or API key
is needed.

---

## 2. Generate local secrets first

Use a password manager or a terminal. Do not commit these values.

```bash
openssl rand -hex 32   # SESSION_SECRET
openssl rand -hex 32   # N8N_SERVICE_TOKEN
openssl rand -hex 32   # N8N_SHARED_SECRET
openssl rand -hex 32   # N8N_ENCRYPTION_KEY
```

`N8N_ENCRYPTION_KEY` must stay stable. If you lose it, n8n cannot decrypt the credentials stored in
its database. Back it up with the n8n volume.

Create the files:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp .env.n8n.example .env.n8n
```

---

## 3. Google OAuth client (Google sign-in + Drive)

Google Drive access uses OAuth, not an API key. An API key alone cannot read a private folder.

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project, for example `StrideApp`.
3. Go to **APIs & Services → Library** and enable:
   - **Google Drive API** — required for folder listing and file content.
   - **YouTube Data API v3** — only if you want Go-side YouTube search.
4. Go to **APIs & Services → OAuth consent screen**.
   - User type: **External** for personal/testing, **Internal** only for a Google Workspace org.
   - Add the scopes:
     - `openid`
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
     - `https://www.googleapis.com/auth/drive.readonly`
   - While the app is in **Testing**, add your own Google account under **Test users**.
   - For production, submit for verification if you use sensitive Drive scopes with public users.
5. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Name: `StrideApp Web`.
   - **Authorized JavaScript origins**:
     - `http://localhost:3000`
     - `http://localhost:8080`
     - your production web origin, e.g. `https://stride-tdg.vercel.app`
   - **Authorized redirect URIs** (only for the Go API / redirect fallback):
     - `http://localhost:8080/v1/auth/google/callback`
     - optional: `https://stride-tdg.vercel.app/api/v1/auth/google/callback`
     - your production API callback, e.g. `https://api.yourdomain.com/v1/auth/google/callback`
6. Copy the **Client ID** and **Client secret** into the server environment:

```dotenv
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
# Only used by the Go API / redirect fallback:
GOOGLE_REDIRECT_URL=http://localhost:8080/v1/auth/google/callback
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,https://stride-tdg.vercel.app
```

7. The redirect URI in `GOOGLE_REDIRECT_URL` must match Google Cloud **exactly** (scheme, host, port,
   path, no trailing slash) when using the Go API / redirect fallback.
8. Put the same OAuth **Client ID** (never the secret) in `apps/web/.env` as
   `VITE_GOOGLE_CLIENT_ID`. This is required by the deployed web app's Google Identity Services
   popup flow. It is a public identifier, not a secret.

The app requests `drive.readonly` only. It does not request write access. A pasted Drive folder link
alone never grants access; the user must complete Google OAuth.

**Popup access-token limitation:** the deployed Google Identity Services flow returns a short-lived
access token (about one hour) and no refresh token. Drive import works during that window; after it
expires, reconnect Google Drive to grant a new token. The Go API redirect flow can store a refresh
token instead and is the better choice for self-hosting.

### Common Google failures

- `redirect_uri_mismatch` — only applies to the Go API / redirect fallback; the value in Google
  Cloud does not match `GOOGLE_REDIRECT_URL`.
- Popup says the origin is not allowed — add the exact web origin (for example
  `https://stride-tdg.vercel.app`) to **Authorized JavaScript origins**.
- `access_denied` — the account is not a test user while the consent screen is in Testing.
- `Google Drive is not configured` — `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is empty on the
  API, or `VITE_GOOGLE_CLIENT_ID` is missing from the web build.
- Drive says access expired after about an hour — reconnect Google Drive; the popup flow has no
  refresh token.
- Drive list works but files fail — the Drive API is not enabled, or the file is not owned/shared with
  the signed-in account.
- CORS error — add the exact web origin to `ALLOWED_ORIGINS`.

---

## 4. YouTube Data API key

This key is for the Go API's `/v1/youtube/search` endpoint. It is a server key; do not expose it as
`VITE_YOUTUBE_API_KEY`.

1. In the same Google Cloud project, enable **YouTube Data API v3**.
2. Go to **APIs & Services → Credentials → Create credentials → API key**.
3. Restrict the key:
   - **API restrictions → Restrict key → YouTube Data API v3**.
   - **Application restrictions**: use **IP addresses** for a server, or **None** for a local-only
     development key. Do not use an HTTP-referrer restriction for a server-side key.
4. Add it to `apps/api/.env`:

```dotenv
YOUTUBE_API_KEY=AIza...
```

The endpoint filters for quality: minimum views, like ratio, comment sentiment, recent comments,
and explainer-length videos. If the key is missing the UI gets `configured: false` and must degrade
gracefully (it should not show an error wall).

If n8n owns YouTube recommendations instead, keep the key in the n8n credential store and have the
n8n workflow call YouTube directly or call the Go endpoint with the service token.

---

## 5. n8n environment and service secrets

Copy `.env.n8n.example` to `.env.n8n`, then fill in:

```dotenv
N8N_ENCRYPTION_KEY=<openssl rand -hex 32>
N8N_HOST=localhost
N8N_PORT=5678
N8N_PROTOCOL=http
WEBHOOK_URL=http://localhost:5678/
GENERIC_TIMEZONE=Africa/Lagos

# n8n calls the Go API with this token.
STRIDE_API_URL=http://host.docker.internal:8080
STRIDE_SERVICE_TOKEN=<same as API N8N_SERVICE_TOKEN>
STRIDE_WEBHOOK_SECRET=<same as API N8N_SHARED_SECRET>

# Optional AI provider (choose one)
OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...
# GEMINI_API_KEY=AIza...

# Optional OCR provider
# GOOGLE_APPLICATION_CREDENTIALS=/data/credentials/google-vision.json
# MATHPIX_APP_ID=...
# MATHPIX_APP_KEY=...

# Optional email summary
# SMTP_HOST=smtp.example.com
# SMTP_PORT=587
# SMTP_USER=...
# SMTP_PASS=...
```

In `apps/api/.env`, set the matching values:

```dotenv
N8N_BASE_URL=http://localhost:5678
N8N_WEBHOOK_BASE_URL=http://localhost:5678/webhook
N8N_SERVICE_TOKEN=<same random token>
N8N_SHARED_SECRET=<same random token>
# If n8n runs in Docker and the API is on the host, n8n calls back at:
PUBLIC_API_URL=http://host.docker.internal:8080
N8N_TIMEOUT=12s
```

`PUBLIC_API_URL` is the URL n8n uses to reach the API, not necessarily the URL your browser uses.
Use `http://localhost:8080` only if n8n runs directly on the same host. Use the public HTTPS origin
in production.

When the API itself runs in Docker on the same compose network, use
`N8N_WEBHOOK_BASE_URL=http://n8n:5678/webhook` and `STRIDE_API_URL=http://stride-api:8080`.
When only n8n runs in Docker and the API is on the host, use
`STRIDE_API_URL=http://host.docker.internal:8080` (the compose file adds the Linux host gateway).

### n8n first login

Open `http://localhost:5678`, create the owner account immediately, and store that password in your
password manager. Do not expose port `5678` to the public internet without TLS and authentication.
Use a reverse proxy (Caddy, Nginx, Traefik) with HTTPS in production.

### Do I need a paid n8n plan or a domain?

No for local development. Self-hosted n8n community edition is free, and `http://localhost:5678`
works without a domain. A public HTTPS URL is only needed when a remote service must call the API or
n8n. If you do not have one yet, use a free Cloudflare Tunnel or ngrok URL temporarily, and never
commit it. If Docker/n8n is not viable, use Supabase Edge Functions + `pg_cron` as a free fallback
for scheduled reminders/summaries; the Go internal endpoints are already available. The app must
keep working with n8n stopped.

See [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md) for the OAuth client walkthrough.

### AI provider key

Use one of:

- **OpenAI** — [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → Create new
  secret key. Paste it into the n8n OpenAI credential, not into workflow JSON.
- **Anthropic** — [console.anthropic.com](https://console.anthropic.com/) → API keys.
- **Google Gemini** — Google AI Studio → Get API key, or Vertex AI service account credentials.

The AI Agent must still obey the strict grounding contract: it may only use passages returned by
`/v1/internal/retrieval/search`; if there are no passages it must refuse. The model key does not
change that rule.

### OCR providers (only if you move OCR out of the browser)

- **Google Cloud Vision** — enable Cloud Vision API, create a service account, grant
  `roles/cloudvision.user`, download a JSON key, and mount it read-only into n8n. Use the n8n Google
  Cloud Vision node or an HTTP Request to the Vision REST API.
- **Mathpix** — [console.mathpix.com](https://console.mathpix.com/) → API keys (`app_id`, `app_key`).
  Best for handwritten math. Use an HTTP Request node to `https://api.mathpix.com/v3/text`.
- **Azure AI Document Intelligence** — create a resource, copy endpoint and key. Good for printed
  forms and tables.
- **OpenAI Vision** — uses the same OpenAI key; send the image as a base64 data URL. Check cost and
  privacy before sending student material.

The default browser path uses tesseract.js and no provider key.

### Email summaries

For weekly summaries, either use n8n's SMTP credential (host, port, user, password/app password) or
an HTTP email API such as Resend or SendGrid and put that API key in an n8n credential. Do not put
SMTP passwords or a `RESEND_API_KEY` in `apps/web/.env`; Vite does not need an email key. Resend
keys belong in n8n or a server-only API environment.

---

## 6. Web Push / VAPID keys (optional, not wired yet)

Scheduled reminders currently use local notifications while the PWA is open. For true background
push later:

```bash
npx web-push generate-vapid-keys
```

Put the **public** key in `apps/web/.env` (for example `VITE_VAPID_PUBLIC_KEY=...`) and the
**private** key in the API environment as `VAPID_PRIVATE_KEY`. Add the matching API/web code before
relying on it. Never put the private key in a `VITE_*` variable.

---

## 7. Production API URL and CORS

`PUBLIC_API_URL` is used in the signed callback URL that Go sends to n8n. Set it to the API's public
HTTPS origin:

```dotenv
PUBLIC_API_URL=https://api.yourdomain.com
FRONTEND_URL=https://stride-tdg.vercel.app
ALLOWED_ORIGINS=https://stride-tdg.vercel.app
COOKIE_SECURE=true
COOKIE_SAME_SITE=none
```

If the web app and API are on the same origin, strict/lax cookies are simpler and safer. If they are
on different origins (Vercel + separate API), use `SameSite=None; Secure` and add the exact web
origin to CORS.

---

## 8. Quick verification checklist

```bash
# API health and feature flags
curl http://localhost:8080/v1/config

# Google configured?
# Look for googleDrive.configured = true

# n8n configured?
# Look for orchestration.configured = true

# YouTube configured?
# Look for youtube.configured = true

# n8n reachable from its container?
docker compose -f docker-compose.n8n.yml exec n8n wget -qO- http://host.docker.internal:8080/healthz
```

Then sign in, import one Drive folder (OAuth must open), and run one n8n test webhook from the n8n
editor. A real end-to-end test needs a Google OAuth client, a reachable API, and a running n8n.

---

## 9. What must never go in the browser env

Never put these in `apps/web/.env` or any `VITE_*` value:

- `GOOGLE_CLIENT_SECRET`
- `SESSION_SECRET`
- `N8N_SERVICE_TOKEN`
- `N8N_SHARED_SECRET`
- `N8N_ENCRYPTION_KEY`
- `YOUTUBE_API_KEY`
- `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY`
- SMTP passwords, `RESEND_API_KEY`, or OCR provider secrets

Vite inlines `VITE_*` values into the JavaScript bundle. Treat them as public.
