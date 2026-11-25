# SAFARI OS

**Every journey. Every language. Every phone.**

Tourism coordination is fragmented across booking apps, phone calls, and messages. A single cancellation can disrupt transport, meals, and later activities while small basic-phone businesses remain outside digital systems.

SAFARI OS coordinates travelers, local tourism providers, and operations around one persisted journey. Its signature workflow is **Self-Healing Tourism**: a provider cancellation identifies affected itinerary dependencies, evaluates feasible alternatives, asks the traveler to approve a replacement, and waits for the new provider's confirmation.

This is a working hackathon MVP with a clearly labeled fictional Tanzania dataset. Local demo communications are simulated transport into real domain workflows. Production telecom delivery, live payments, verified real-world inventory, and real traveler accounts require configuration and operational onboarding; they are not fabricated by the demo.

## Run locally

Requirements: Node.js 22.12+ and Python 3.11+. Open two terminals from the checkout.

API:

```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Web:

```powershell
cd apps/web
npm.cmd install
npm.cmd run dev
```

Open [Traveler](http://localhost:5174), [Partner](http://localhost:5174/partner), [Command](http://localhost:5174/command), or the [three-panel demo](http://localhost:5174/demo). A production build can be served with `npm.cmd run build` then `npm.cmd run preview`; its three-panel demo is [localhost:4173/demo](http://localhost:4173/demo). The API serves [OpenAPI documentation](http://localhost:8000/docs) and [health](http://localhost:8000/api/health). On macOS/Linux use `python3`, `.venv/bin/python`, and `npm` instead of the Windows executable paths. Local data persists in SQLite; seed operations are idempotent.

Docker alternative:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Docker serves the application at [localhost:3000](http://localhost:3000), API at port 8000, and PostgreSQL on a private container network. Docker was not installed in the original implementation environment; validate the images on your target Docker host. The local database password is for development only.

## Reproduce the demonstration

1. Open `/demo`. Confirm the visible dataset and communication mode labels.
2. Enter: `I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.`
3. Generate the itinerary. Review provider, timeline, estimated costs, and budget. These are seeded fictional providers, not live business availability.
4. Authorize the booking requests. They remain pending until the assigned providers accept.
5. In the provider panel, select the provider and send `YES <reference>` using the displayed booking reference. This is a labeled local demo event unless using the configured official sandbox channel.
6. Send `CANCEL <reference>` from that same provider. Observe the cancellation, affected chain, recovery options, and operational history.
7. Approve an eligible replacement. Select its provider and send `YES <new-reference>`.
8. Observe the journey, budget, booking states, map, and recovery history update from the same backend records. A proposed or approved replacement is never displayed as confirmed before provider acceptance.
9. Inspect community spending. It is zero until an authorized payment/spending record exists; confirmation alone is not money movement.

See [detailed demo instructions](docs/demo.md), [Africa's Talking setup](docs/africas-talking.md), and the [three-minute pitch](docs/pitch.md).

## Why Africa's Talking is central

A small tourism provider can receive booking requests and participate through supported SMS or provisioned USSD without installing an app. Replies in English or Kiswahili are parsed deterministically and validated against sender ownership and booking state. A cancellation enters the same recovery workflow used by the web dashboard.

The adapter supports local demonstration, real sandbox HTTP requests, and guarded production SMS. Activate sandbox with `AT_MODE=sandbox`, `AT_USERNAME=sandbox`, `AT_API_KEY`, a consented `AT_ALLOWED_RECIPIENTS` list, configured sender/shortcode, and HTTPS callbacks protected by `AT_WEBHOOK_SECRET`. No keys are exposed to the frontend. Actual network delivery has not been verified without supplied credentials. See the [integration guide](docs/africas-talking.md) for primary documentation and service provisioning requirements.

## Architecture

```text
safari-os/
  apps/web/                 React + strict TypeScript + Vite + Tailwind + Motion
  services/api/             FastAPI, Pydantic, SQLAlchemy, domain services, tests
  packages/shared/          Shared contracts and conventions
  database/migrations/      Versioned database migration artifacts
  infrastructure/           Web container and reverse proxy
  tests/e2e/                End-to-end demonstration checks
  docs/                     Setup, security, architecture, demo and pitch
  docker-compose.yml        PostgreSQL + API + web
```

The frontend uses React/Vite rather than Next.js because the implementation environment denied new package downloads and provided a working React/Vite dependency installation. The architecture keeps all transactional work in FastAPI and remains compatible with replacing the frontend build tool later. Database-backed state is shared across Traveler, Partner, Command, and `/demo`.

Planning uses deterministic provider eligibility, availability, schedule, capacity, graph, and budget validation. Optional structured LLM extraction is configured through `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL`; without credentials the UI identifies the rules planner. AI text cannot directly authorize booking or payment changes.

## Integration status

| Component | Default behavior | Production requirement |
| --- | --- | --- |
| Database | Persistent SQLite locally; PostgreSQL in Compose | Managed PostgreSQL/Supabase, reviewed migrations, backups |
| Authentication | Demo roles by default; optional Supabase browser sign-in and backend JWT verification | Public frontend config, enrolled accounts/memberships, demo mode disabled and live verification |
| SMS | Labeled local outbox, no external delivery | AT account/credentials, allowlist, provisioned sender and inbound shortcode |
| USSD | Backend menus where implemented | Provisioned code, supported network access, HTTPS callback |
| Planning | Labeled deterministic rules | Optional model credentials; hard constraints remain deterministic |
| Mapping | Geographic coordinates and labeled straight-line connections | Configured routing for road travel times; external tiles need internet |
| Payments | Demonstration records only where enabled | Supported payment API, verified callbacks, explicit consent and reconciliation |
| Community impact | Recorded spending and provider attributes | Verified real provider attributes and reconciled payments |

The app does not imply emergency dispatch, live physical tracking, verified refunds, invented revenue, live availability, or real payment execution. It requires no specialized hardware, IoT, cameras, or sensing.

## Validation

```powershell
cd services/api
python -m pytest -q
```

```powershell
cd apps/web
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The final release passed 50 backend tests, 33 frontend tests, 7 Chrome browser tests, strict TypeScript, lint, the production build and isolated PostgreSQL 18.3 verification. No live telecom, payment or Supabase account verification is implied.

Use the virtual environment's Python executable if dependencies were installed there. Test results and remaining verification limits are recorded in [docs/test-results.md](docs/test-results.md). End-to-end browser tests require their own documented tooling and a running API/web stack; do not interpret an unexecuted test file as a passing browser test.

## Deliverables

- [Architecture and transaction boundaries](docs/architecture.md)
- [Exported OpenAPI schema](docs/openapi.json)
- [API routes and transactional contracts](docs/api.md)
- [Setup, deployment, and operations](docs/deployment.md)
- [Africa's Talking integration](docs/africas-talking.md)
- [Demonstration runbook](docs/demo.md)
- [Security and privacy](docs/security.md)
- [Implementation checklist](docs/implementation-checklist.md)
- [Test results and known limits](docs/test-results.md)
- [Three-minute pitch](docs/pitch.md)
- [Business model and roadmap](docs/business-roadmap.md)
- [Image credits and licenses](docs/image-credits.md)

Before a public pilot, provision and verify real Supabase identities and provider inventory, activate consented communications, verify the target deployment and multi-worker concurrency, configure backup/restore and monitoring, and complete privacy/consent review. Optional browser sign-in is implemented; account onboarding, MFA/password reset and real credential verification remain launch work. Keep demo endpoints private.
