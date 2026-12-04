# Setup, deployment, and operations

## Local Windows development

Use two terminals in the checkout. A Python virtual environment and Node.js are sufficient. PowerShell may block the `npm.ps1` shim; use `npm.cmd` without changing the machine's execution policy.

API terminal:

```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Web terminal:

```powershell
cd apps/web
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5174`, `/partner`, `/command`, or `/demo`. Docker serves the UI at `http://localhost:3000`. The API health endpoint is `http://localhost:8000/api/health`; interactive API documentation is `/docs` on the API service. For a compiled production preview, run `npm.cmd run build` then `npm.cmd run preview` in `apps/web` and open `http://localhost:4173/demo`. Both development and preview servers proxy `/api` to the running backend. The preview enables the production service worker.

SQLite persists local records in the API working directory. Seed commands must be idempotent; do not delete a database to resolve a routine application error.

For optional integrations, set API environment variables before starting the API. Copy values from the root `.env.example`; never assume the shell automatically loads a `.env` file. Docker Compose loads the repository root `.env` automatically. For direct PowerShell use `$env:AT_MODE='sandbox'` and set the other required variables in that same terminal. Do not paste real keys into chat, screenshots, or shell history shared with others. If Windows reports an `EBUSY` file-watcher error, set `$env:CHOKIDAR_USEPOLLING='true'` in the web terminal before starting Vite.

## Docker Compose

Install Docker Engine/Desktop and a supported Compose v2 plugin, then from the repository root:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

The web service binds to `127.0.0.1:3000` and API to `127.0.0.1:8000`. PostgreSQL stays on the private Compose network. Its durable named volume survives container restarts. The default database password is strictly for local development; change it before any remotely reachable deployment. URL-encode reserved characters if composing a database URL manually.

Run Uvicorn with `--no-access-log`: callback query parameters can contain the shared webhook secret. The application logs redacted paths and statuses separately. Configure the same query-string redaction at the HTTPS proxy.

The API container waits for database health. Its startup initializes the schema and idempotent demo dataset. Review the migration files before upgrading an existing database; schema initialization is not a substitute for reviewed versioned migrations.

Useful commands:

```powershell
docker compose logs --tail=100 api web
docker compose exec api python -m pytest -q
docker compose stop
```

Do not run volume-deletion commands unless intentionally discarding demonstration records. Back up PostgreSQL before schema upgrades.

## Public HTTPS deployment

Deploy the React frontend and FastAPI service behind an HTTPS reverse proxy on the same application origin. Route `/api/*` to FastAPI; allow streaming or use state synchronization where the platform does not support it. Keep PostgreSQL/Supabase access private. The production Nginx configuration proxies `/api/` to the private `api:8000` service. The Vite development proxy targets `http://127.0.0.1:8000` by default; set `API_INTERNAL_URL` when starting Vite to use another local API address. Configure the production reverse proxy separately when API and web services use different private hostnames. Set exact `CORS_ORIGINS` if browsers access the API directly.

The browser uses local email/password accounts when both frontend Supabase variables are absent. See [authentication](authentication.md) for registration and administrator provisioning. Set server AUTH_MODE=supabase to use the optional Supabase flow. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` before starting/building Vite to enable email/password sign-in. Use only the public anon/publishable key; never a service-role or secret key. Partial configuration fails closed. Tokens remain in tab memory, refresh through Supabase, and are checked against backend-enrolled memberships. Reloading requires sign-in again. Local account registration and administrator provisioning are implemented; MFA, email verification and password reset are not shipped. No real Supabase credentials were supplied for live verification.

For local use, set the frontend variables in the web terminal or `apps/web/.env.local`; the root `.env` is not automatically loaded by Vite. Compose passes the public variables as web image build arguments, so rebuild the web image after changing them. Keep server API keys out of all frontend `VITE_*` values.

For a real launch: disable fictional data with `DEMO_MODE=false`, select `AUTH_MODE=local` or `AUTH_MODE=supabase`, set `APP_ENV=production`, configure Supabase token verification, provision valid user/organization/provider identities, set a high-entropy `AUTH_SECRET`, and review authorization policies. The optional Supabase browser gate is implemented and tested with mocked authentication boundaries. Configure its public build variables, enroll identities and verify real credentials before production use. The development demo identity cannot serve as a production login. Use a secret manager for AT and LLM credentials, and a verified TLS database connection.

Expose only necessary application and callback endpoints. Keep Uvicorn access logs disabled (`--no-access-log`) when callback URLs contain the shared secret; the API logs paths and statuses without query strings. The supplied Nginx access log records method, `$uri`, status and elapsed time, excluding query strings and authorization headers. Apply the same redaction to an external HTTPS proxy. Authenticate operations views at the backend. Configure health monitoring, structured log redaction, rate limiting, database backups with restore tests, alerting for communication failure, and an incident response process. An isolated PostgreSQL 18.3 single-worker capacity test is recorded in [the evidence](evidence/postgres.json); verify the target PostgreSQL 16/Supabase deployment and multi-worker behavior before paid bookings.

## Callback tunnel for a hackathon

Use an installed HTTPS tunnel such as ngrok or Cloudflare Tunnel only when a network sandbox callback must reach your PC. Publish the callback routes, protect them with the configured secret, and keep demo-role endpoints inaccessible to untrusted users. Do not expose PostgreSQL. Register exact callback URLs in Africa's Talking and test using consented simulator numbers. Close the tunnel after the demonstration.

See [Africa's Talking setup](africas-talking.md) for endpoints, callback fields, sender verification, and mode labels. An HTTP response accepted by the gateway is not provider acceptance or proof of handset delivery.

## Integration checklist

| Integration | Default | Activation |
| --- | --- | --- |
| Database | Local SQLite; PostgreSQL in Compose | `DATABASE_URL` / Compose database settings |
| Identity | Local email/password accounts and revocable cookies | HTTPS, provisioned memberships, or configured Supabase |
| SMS | Local simulated outbox | AT credentials, recipient allowlist, supported sender/code, explicit authorization |
| Inbound SMS / delivery | Secret-gated callback handlers | Public HTTPS callbacks, provisioned service, webhook secret |
| LLM | Labeled deterministic planning | Base URL, API key, model, network access |
| Maps | Geographic visualization; external tiles may require internet | Respect attribution and tile usage policy |
| Payments | Demonstration only where enabled | Production mobile-money adapter remains a separate launch task |

## Operational truth

Inspect communication and event records when diagnosing a missing update. Distinguish requested, queued, failed, gateway accepted, delivered, and provider confirmed. Keep a pending booking pending when telecom delivery fails. Do not mark a journey recovered because an option was merely proposed. Reconnect clients and fetch the latest persisted state after connectivity returns. Cached itineraries must show their last synchronization time.
