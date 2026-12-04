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

Create an account or sign in, then open [Traveler](http://localhost:5174), [Partner](http://localhost:5174/partner), [Command](http://localhost:5174/command), and [Payments & receipts](http://localhost:5174/payments). A production build can be served with `npm.cmd run build` then `npm.cmd run preview`; sign-in is available at [localhost:4173](http://localhost:4173). The API serves [OpenAPI documentation](http://localhost:8000/docs) and [health](http://localhost:8000/api/health). On macOS/Linux use `python3`, `.venv/bin/python`, and `npm` instead of the Windows executable paths. Local data persists in SQLite; seed operations are idempotent.

Docker alternative:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Docker serves the application at [localhost:3000](http://localhost:3000), API at port 8000, and PostgreSQL on a private container network. Docker was not installed in the original implementation environment; validate the images on your target Docker host. The local database password is for development only.

## Accounts and access

Email/password sign-in is required. Choose **Create account** to register a traveler. Operations and provider accounts are provisioned by an administrator through the backend console. See [authentication and account provisioning](docs/authentication.md). Existing fictional providers remain available to new accounts, while journeys and payments are scoped to their owner.

USSD has been removed; provider coordination uses the web app and SMS.

## Reproduce the demonstration

### Booking, inclusion, and deposit upgrade

The independent Experiences page includes a searchable experience catalog, explicit travel date/time and group size, TZS/USD quotes, dietary and step-free filters, and a review/authorization step. Timed experiences use the same persisted booking and capacity checks as the planner. Open **Hotels & rooms** for 9 fictional rooms with distinct sample photos, date-based capacity, private bookings and consent-based apartment sharing. See [the hospitality demonstration guide](docs/hospitality-demo.md).

Use **EN / SW** to switch navigation and the new discovery, guided planner, payment, and sign-in screens between English and Kiswahili. Existing provider names, service titles, operational history, and some older screens retain their original language.


Open [Payments & receipts](http://localhost:5174/payments) after provider acceptance. Authorize the fictional ledger, record a 30% demo deposit, then record the remaining balance or download a JSON receipt. A canceled paid booking allows a refund request. Operations confirms that fictional refund from [Command](http://localhost:5174/command); until then, the funds remain in budget exposure. Confirmed refunds reduce community spending. M-Pesa is not connected and no real money moves.

Command includes a dated provider dispatch board and a refund desk. Confirmed providers receive one authorized SMS reminder within 24 hours before their booking, through the configured outbox; local mode records the reminder without network delivery. Keep the API running for scheduled reminders.

Present the recovery workflow with separately authenticated traveler, provider and operations accounts. See the updated [demonstration runbook](docs/demo.md).

Follow the [authenticated demonstration walkthrough](docs/demo.md) for booking, provider acceptance, deposits, cancellation recovery and refunds.

See [detailed demo instructions](docs/demo.md), [Africa's Talking setup](docs/africas-talking.md), and [account setup](docs/authentication.md).

## Why Africa's Talking is central

A small tourism provider can receive booking requests and participate through supported SMS without installing an app. Replies in English or Kiswahili are parsed deterministically and validated against sender ownership and booking state. A cancellation enters the same recovery workflow used by the web dashboard.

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

## Room photos, destination guides and safety

Open [Hotels & rooms](http://localhost:5174/stays) to see sample interiors, compare nightly prices, select dates and book inside the website. Shared stays require the host and joining traveler to opt in; accommodation confirmation is a separate step. Photos are bundled locally and every seeded listing has a distinct image. Food listings show food; room listings show interiors. [Photo credits](docs/image-credits.md) identify the photographers and licenses. Sample photos do not verify fictional properties or menus.

[Discover places](http://localhost:5174/places) groups attractions, food, cultural information and clearly labeled sample events. [Safety](http://localhost:5174/safety) offers consent-based location sharing, incident reporting, emergency contacts, Open-Meteo forecasts and sourced notices published by operations. The site must remain open with internet access for foreground location updates and ten-second advisory polling. My journey and Safety include an optional live map. Travelers must explicitly consent and grant browser location permission; authorized operations in the same organization can then view their latest position before an incident. GPS updates follow movement with a 15-second refresh request; the operations view polls every 5 seconds. Users can stop at any time; sign-out also revokes sharing. No route history is stored. The Impact passport page and sidebar workspace slogan have been removed.

Authorized operations can manage staff shifts, record attendance and demo payroll, and see database occupancy and reconciliation totals. The traveler Guest services & rewards page has been removed. See the [demonstration guide](docs/hospitality-demo.md).

## Integration status

| Component | Default behavior | Production requirement |
| --- | --- | --- |
| Database | Persistent SQLite locally; PostgreSQL in Compose | Managed PostgreSQL/Supabase, reviewed migrations, backups |
| Authentication | Email/password accounts, revocable cookie sessions, server-enforced roles; optional Supabase | Provisioned privileged memberships, HTTPS, reviewed account policies |
| SMS | Labeled local outbox, no external delivery | AT account/credentials, allowlist, provisioned sender and inbound shortcode |
| Planning | Labeled deterministic rules | Optional model credentials; hard constraints remain deterministic |
| Mapping | Geographic coordinates and labeled straight-line connections | Configured routing for road travel times; external tiles need internet |
| Payments | Demonstration records only where enabled | Supported payment API, verified callbacks, explicit consent and reconciliation |
| Community impact | Recorded spending and provider attributes | Verified real provider attributes and reconciled payments |

The safety page supports optional foreground location sharing with a two-minute freshness limit, an explicit SOS report and sourced operator advisories. These do not dispatch emergency services. Accommodation inventory, receipts, refunds and payroll remain demonstration records; external accommodation feeds and live mobile money are not connected. It requires no specialized hardware, IoT, cameras, or sensing.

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

The December 2026 booking/deposit upgrade passed 59 backend tests, 44 frontend tests, strict TypeScript, lint, and the production build. Browser visual inspection was unavailable for this upgrade. Earlier release evidence includes 7 Chrome browser tests and isolated PostgreSQL 18.3 verification; those checks were not repeated against the new features. No live telecom, payment or Supabase account verification is implied.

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

Before a public pilot, provision and verify real account identities and provider inventory, activate consented communications, verify the target deployment and multi-worker concurrency, configure backup/restore and monitoring, and complete privacy/consent review. Local registration and sign-in are implemented; email verification, MFA/password reset and live identity-provider verification remain launch work. Keep demo endpoints private.

Home now focuses on the introduction and destination photography. Experience search and booking controls are at `/experiences`; room search remains at `/stays`. Both have their own navigation entries.

Accommodation browsing now follows destination ? hotel/homestay ? rooms belonging to that property ? booking review. Hotel cards summarize matching room counts, nightly quotes and selected-date availability. Current inventory is four fictional properties across four areas with nine room/apartment options; photos are illustrative samples, not verified property photos.
