# SAFARI Intelligence API

Run from this directory:

```powershell
python -m pip install -r requirements.txt
python -m app.migrate
python -m app.seed
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
python -m pytest -q
```

OpenAPI: http://localhost:8000/docs. The default database is persistent SQLite `safari.db`. Set `DATABASE_URL=postgresql+psycopg2://...` for PostgreSQL/Supabase. Startup applies versioned migrations and seeds fictional demo providers only when `DEMO_MODE=true`. Do not invoke `app.seed` against a production database.

All authenticated actions require `Authorization: Bearer <token>`. Development sign-in: `POST /api/auth/demo` with `{"role":"traveler"}`, `{"role":"ops"}`, or `{"role":"provider","provider_id":"..."}`. Demo identities are intentionally shared within the fictional demonstration organization. Production rejects demo mode and requires an asymmetric Supabase JWT, a provisioned `users` membership matching its subject UUID, and `AUTH_SECRET` of at least 32 characters. Membership provisioning is an administrative database operation, never self-service role selection. The production browser sign-in UI is not implemented.

Core workflow:

1. `POST /api/journeys {"request":"I have $100 and six hours in Zanzibar..."}` (traveler).
2. `POST /api/journeys/{id}/book {"authorized":true}` (owning traveler).
3. `POST /api/demo/sms {"provider_id":"...","text":"YES SF-...","event_id":"unique-id"}` (demo ops), or registered sender through the real callback.
4. `FUTA SF-...` follows the same validated workflow and creates a disruption/recovery proposal.
5. `POST /api/recovery/{id}/approve {"approved":true,"option_id":"optional-option-id"}` (owning traveler).
6. Replacement remains pending until its provider accepts. `GET /api/state` supplies role-scoped read models and actual event history.

`POST /api/demo/ussd` accepts `{provider_id,session_id,text}` and uses the same persisted session handler as configured real USSD callbacks. USSD menus support requests, upcoming bookings, availability, recorded earnings and English/Kiswahili selection. Telecom availability in Tanzania must be confirmed with Africa's Talking; local menus are not evidence of carrier provisioning.

The SMS outbox is durable. `LOCAL_ONLY` means no network send; `SUBMITTED` means the gateway accepted the request; `DELIVERED` comes only from a delivery report and never confirms a booking. `UNKNOWN` means the gateway outcome needs reconciliation and is not automatically retried. Configure `AT_MODE`, `AT_USERNAME`, `AT_API_KEY`, `AT_ENVIRONMENT`, `AT_SENDER_ID`, `AT_ALLOWED_RECIPIENTS` and `AT_WEBHOOK_SECRET` server-side. All real recipients must be allowlisted. Set consented provider numbers with ops `PATCH /api/providers/{id}/contact {"phone":"+...","authorized":true}` after allowlisting them.

Africa's Talking callbacks are form-encoded POSTs under `/api/webhooks/africastalking/{sms,delivery,ussd}?key=<shared-secret>`. A gateway configured to inject `X-Webhook-Secret` can use that header instead. Do not expose direct unprotected callbacks or log their query strings. This is a shared-secret gate, not a claimed vendor cryptographic signature. Provider numbers and booking ownership are independently checked, and callback IDs are deduplicated. Known-provider ambiguous messages request clarification without changing a reservation.

Natural-language planning uses deterministic extraction unless `LLM_API_KEY` and `LLM_MODEL` are set. `LLM_BASE_URL` supports compatible `/chat/completions` JSON output. AI only extracts typed preferences; integer money, time, capacity, roles, booking states and recovery decisions remain validated code. The planner currently builds one-day culture/food/sunset trips from the four seeded destinations. It does not claim a general-purpose autonomous agent or verified production availability. Transfer intervals use a labeled fictional planning policy based on straight-line separation, not a routing API.

Language bridge: `POST /api/messages` with `{journey_id,provider_id,text,target_language,translate,authorized:true,idempotency_key}` records originals/translations. Traveler messages queue a provider SMS; provider messages are delivered in-app. Without a configured LLM only the documented thirty-minutes-later demonstration phrase translates. Digit/reference preservation is checked for LLM translations; full semantic translation accuracy needs review. Messages never authorize schedule or financial changes.

`POST /api/payments/demo {booking_id,authorized:true,idempotency_key}` records full fictional spending for a confirmed booking. It never moves money. Impact counts only explicit ledger records and labels them demo. Canceled paid amounts remain in budget exposure until a recorded confirmed refund; cancellation itself does not create a refund. A live payment provider, reconciliation, deposits and refund execution are not implemented.

Safety endpoints persist contacts/incidents, verify contact ownership/consent, validate optional location, and queue only approved contact messages. Real SMS recipients still require allowlisting. The emergency directory is empty until locally verified information is configured; the app does not dispatch emergency services.

Database migration 001 creates normalized records and constraints. Migration 002 enables PostgreSQL RLS with no browser policies; the backend requires a table-owner/service connection and enforces row ownership itself. Direct Supabase anonymous/client table access is intentionally unavailable. SQL migration files are under `database/migrations`; the executable runner is `python -m app.migrate`. SQLite migration execution is tested. A fresh isolated PostgreSQL 18.3 SCRAM cluster also passed migrations 1/2/3 applied twice, RLS on 30 domain tables,7 BIGINT currency columns, denied unprivileged reads, the full recovery HTTP workflow, and simultaneous capacity-one requests with exactly one confirmation. Scope: one API worker; multi-replica safety is not claimed. The owned test API/database were stopped and the temporary password file removed. See [sanitized evidence](../../docs/evidence/postgres.json). Docker PostgreSQL 16 and managed Supabase remain deployment targets to verify.

The local demo uses a single-process writer lock; PostgreSQL adds row locks for booking/capacity checks. Deploy one API worker for this hackathon build. Before a multi-replica production deployment, add a distributed rate limiter, organization-wide transaction serialization and an externally supervised outbox worker. In-process rate limiting is not shared between replicas. Service-wide operational events contain decision summaries, never hidden reasoning or gateway secrets.
