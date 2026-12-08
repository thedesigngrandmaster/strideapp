# Google Drive Setup

StrideApp uses Google OAuth for private Drive access. A pasted folder link is only metadata — it
does **not** grant access.

There are two supported flows:

- **Deployed web app (default):** Google Identity Services opens a popup, returns a short-lived
  access token to the browser, and the Stride Cloud API verifies it, creates/links the account, and
  stores the encrypted grant. This requires an **Authorized JavaScript origin**, not a redirect URI.
- **Go API / self-host / redirect fallback:** the server uses the authorization-code redirect flow
  and stores the encrypted refresh token. This requires an **Authorized redirect URI**.

## 1. Create the Google Cloud project

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project (for example, `StrideApp`).
3. Open **APIs & Services → Library**.
4. Enable **Google Drive API**.
5. Enable **Google People API** only if you want profile/email from Google. StrideApp can work with
   email from the OAuth userinfo endpoint, but enabling People API is harmless.

## 2. Configure the OAuth consent screen

1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** for a personal project (or **Internal** for a Workspace organization).
3. Fill in the app name, support email, and developer contact.
4. Add scopes:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/drive.readonly`
5. Add test users while the app is in testing mode. Use the same Google account you will sign in
   with.
6. Publish the app when you are ready for non-test users. Google may require verification for
   sensitive scopes; `drive.readonly` is restricted, so plan for review if you open it publicly.

## 3. Create OAuth credentials

1. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Authorized JavaScript origins (required by the deployed app's popup flow):
   - `http://localhost:3000`
   - `https://stride-tdg.vercel.app` (current web app)
   - your future `https://stride.app` origin when ready
4. Authorized redirect URIs (required only for the Go API / redirect fallback):
   - `http://localhost:8080/v1/auth/google/callback` (local API)
   - `https://stride-tdg.vercel.app/api/v1/auth/google/callback` (optional Vercel fallback)
   - `https://api.yourdomain.com/v1/auth/google/callback` (future self-hosted API)
5. Copy the client ID and client secret into the server environment:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
# Only used by the Go API / redirect fallback:
GOOGLE_REDIRECT_URL=http://localhost:8080/v1/auth/google/callback
```

For the deployed web build, also set the public client ID:

```env
VITE_GOOGLE_CLIENT_ID=...
```

Do **not** put the client secret in `apps/web/.env` or any `VITE_*` variable. The web app only needs
the public client ID. The client ID is public by design; the secret stays server-side.

## 4. Configure the API

Local development:

```env
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
DEV_AUTH=true
PUBLIC_API_URL=http://host.docker.internal:8080
```

`PUBLIC_API_URL` is the URL n8n uses to call back. Use `http://host.docker.internal:8080` when n8n
runs in Docker and the API runs on the host. Use `http://localhost:8080` when n8n runs natively.
Use the public HTTPS API URL in production.

Start the API:

```bash
cd apps/api
go run ./cmd/stride-api
```

Check capabilities:

```bash
curl http://localhost:8080/v1/config
```

`googleDrive.configured` should be `true`. The deployed app also needs `VITE_GOOGLE_CLIENT_ID`
available at build time, and its origin must be listed under **Authorized JavaScript origins**.

## 5. Connect from the app

1. Open StrideApp and sign in.
2. Go to **Settings → Google Drive & sync**.
3. Confirm the API URL (for local development, `http://localhost:8080`).
4. Click **Connect Google Drive**.
5. Complete the Google consent popup.
6. The app exchanges the access token with Stride Cloud and shows Drive as connected.

The deployed popup flow does not use a redirect URI. If the popup says the origin is not allowed,
add the exact origin to **Authorized JavaScript origins**.

The access token from the popup flow is short-lived (about one hour). When it expires, the app asks
you to reconnect; repeat the same popup. The Go API redirect flow can store a refresh token instead,
which is why it remains useful for self-hosting.

## 6. Import a folder

- **Private folder:** use the Drive folder link or ID in Settings/Library and import through OAuth.
  The API lists files recursively and queues ingest jobs.
- **Public link:** Library can import a public Drive link without OAuth. Only use this for material
  you are allowed to access; a public link is not a substitute for OAuth on private files.
- **Large files:** keep direct uploads under 3 MB. Larger files should stay in Drive and be imported
  through the API.

The API stores extracted text, page numbers, and metadata. It does not keep the original binary.
Temp files are deleted after extraction.

## 7. Verify

```bash
# with a browser session cookie
curl -b cookies.txt http://localhost:8080/v1/me
curl -b cookies.txt http://localhost:8080/v1/drive/status
```

Then import a small text PDF and ask a question that only that PDF can answer. The answer should
include a page citation. If the PDF has no text layer, OCR is not automatic for PDFs yet; use an
image/sketch or a text-based PDF.

## 8. Troubleshooting

### “Access blocked: StrideApp has not completed the Google verification process”

This means the OAuth consent screen is still in **Testing** mode and the Google account you used is
not on the test-user list. It is not a Drive API or redirect-URI problem.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select the project that owns
   the OAuth client ID used by StrideApp.
2. Go to **APIs & Services → OAuth consent screen** (in newer consoles: **Google Auth Platform →
   Audience**).
3. Confirm the publishing status is **Testing**.
4. Under **Test users**, click **Add users** and add the exact Google account you are signing in
   with, for example `officialsammy61@gmail.com`. The project owner is not automatically a test user.
5. Save, wait a minute, then retry the sign-in. If you have multiple Google accounts, use an
   incognito window or sign out and choose the account you just added.

External apps in Testing expire test-user authorizations after seven days when they request Drive
scopes, so the user may need to reconnect weekly. For long-term use, publish the app and complete
verification, or use an Internal app inside a Google Workspace organization.

For public access, click **Publish app** to move the consent screen to **In production**. Because
StrideApp requests `drive.readonly`, a restricted scope, Google may require verification and a
security assessment before non-test users can use it. Until that is complete, keep the app in
Testing and add each tester individually.

| Symptom | Likely fix |
| --- | --- |
| `redirect_uri_mismatch` | Only affects the Go API / redirect fallback. The URI in Google Console must exactly match `GOOGLE_REDIRECT_URL`, including scheme, host, port, and path. |
| Popup says the origin is not allowed | Add the exact web origin (for example `https://stride-tdg.vercel.app`) to **Authorized JavaScript origins**. |
| `Google sign-in is not configured` | `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is empty on the API, or `VITE_GOOGLE_CLIENT_ID` is missing from the web build. |
| Drive says “access expired” after about an hour | The popup flow has no refresh token. Reconnect Google Drive to get a new short-lived token. |
| Cookie not set | Use `COOKIE_SECURE=false` on local HTTP, or HTTPS + `COOKIE_SECURE=true` in production. |
| CORS error | Add the web origin to `ALLOWED_ORIGINS` and restart the API. |
| `access_denied` / “app has not completed verification” | Add the signed-in Google account as a test user, or publish the app and complete verification. See the section above. |
| Drive connected but no files | Check the folder ID/link, supported MIME types, and the API logs for ingest errors. |
| Public link works, private folder does not | Private folders require OAuth. A link alone never grants access. |

## 9. Security notes

- Keep `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, and n8n secrets in server/n8n environment
  variables only.
- Never commit `apps/api/.env`, `.env.n8n`, or any file containing a real key.
- Rotate the OAuth client secret if it was pasted into a chat, log, or frontend env file.
- Use a dedicated Google account for testing if possible.
