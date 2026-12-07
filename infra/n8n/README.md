# n8n workflow templates

Import these from the n8n editor:

| File | Trigger | Purpose |
| --- | --- | --- |
| `01-smart-study-reminders.json` | Every 5 minutes | Due timetable blocks → notification events |
| `02-drive-document-processing.json` | `stride/drive-index` webhook | Post-ingestion progress + callback |
| `03-ocr-pipeline.json` | `stride/ocr` webhook | Mathpix OCR template → editable text callback |
| `04-youtube-recommendations.json` | `stride/youtube` webhook | Calls the Go quality filter → recommendations callback |
| `05-adaptive-updates.json` | `stride/adaptive` webhook | Weak-area retrieval → deterministic next-action proposal |
| `06-weekly-progress-summary.json` | Monday 07:00 | Per-user progress → notification/email |
| `07-grounded-ai-agent.json` | `stride/grounded-agent` webhook | Retrieval-first AI Agent with citation validation |

Before activating a workflow:

1. Copy `.env.n8n.example` to `.env.n8n` and fill in the service token, HMAC secret, and n8n
   encryption key.
2. In n8n, create a **Header Auth** credential named `Stride service token` with header
   `X-Stride-Service` and the value of `STRIDE_SERVICE_TOKEN`.
3. Attach that credential to each webhook node.
4. Open the HTTP Request nodes and confirm `STRIDE_API_URL`, `STRIDE_SERVICE_TOKEN`, and
   `STRIDE_WEBHOOK_SECRET` resolve from the environment.
5. Replace the OCR provider node with your provider (Mathpix is shown) and add its credential.
6. Add an OpenAI/Anthropic/Gemini credential to workflow 07 if you enable the AI Agent. Without a
   credential, keep the local StudyAgent as the default.
7. Turn the workflow on and test from **Workflows → Execute Workflow**.

The callbacks sign `timestamp + "." + body` with HMAC-SHA256 and send
`X-Stride-Service`, `X-Stride-Timestamp`, `X-Stride-Signature`, and `X-Stride-Event-ID`.
The Go API rejects stale timestamps and duplicate event ids.

Do not commit `.env.n8n`, n8n credentials, provider keys, or exported credentials.

## Free/self-hosted notes

- n8n community edition is free to self-host. A paid plan or a domain is not required for local
  development.
- The editor and local webhooks work at `http://localhost:5678`. Use a free Cloudflare Tunnel or
  ngrok only when a remote callback needs a public HTTPS URL.
- If Docker/n8n is not viable, keep the Go API and use Supabase Edge Functions + `pg_cron` for
  scheduled reminders/summaries. The internal endpoints are documented in
  [`docs/N8N_ORCHESTRATION.md`](../../docs/N8N_ORCHESTRATION.md).
- The app must still work with n8n stopped: local retrieval, OCR, quizzes, courses, and timetable
  do not depend on it.
