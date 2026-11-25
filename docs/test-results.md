# Test results

Release verification completed on 25 November 2026 against the final reconciled source. All telecom events in these checks were explicitly local or mocked. No network SMS or real payment was sent.

## Executed checks

| Check | Command / scope | Observed result |
| --- | --- | --- |
| Backend regression suite | `python -m pytest -q -p no:cacheprovider --basetemp=.pytest-tmp-release` in `services/api` | **50 passed**, 41.37 seconds; isolated SQLite fixtures |
| Frontend strict TypeScript and production bundle | `npm.cmd run build` in `apps/web` | **Passed**; 1,992 modules; JavaScript 436.12 kB (gzip 137.63 kB), CSS 105.55 kB (gzip 20.33 kB) |
| Frontend lint | `npm.cmd run lint` in `apps/web` | **Passed**, exit 0 |
| Frontend component, financial, authentication and offline tests | `npm.cmd test` in `apps/web` | **33 passed** |
| Final Chrome browser suite | `npm.cmd test -- --reporter=list` in `tests/e2e` | **7 passed**, 41.5 seconds |
| Desktop route synchronization | Chrome, 1440px desktop; 1600px demo | All 11 application routes synchronized; no page JavaScript exceptions or horizontal overflow |
| Mobile rendering | Chrome at 390x844 | Traveler and journey views fit; screenshots inspected |
| Actual production PWA offline navigation | Built preview on port 4173, service worker active, context offline, hard navigation to `/journey` | **Passed**; saved timeline and last-sync banner restored; booking disabled; no mutation sent; reconnect synchronized |
| SQLite migrations | Backend regression suite | Idempotent migration execution passed |
| PostgreSQL 18.3 | Fresh isolated SCRAM cluster; migrations 1/2/3 applied twice | **Passed**; RLS on 30 domain tables; seven BIGINT currency columns; unprivileged reads denied |
| PostgreSQL recovery workflow | Isolated API and database, local telecom | **Passed**; duplicate cancellation idempotent; two downstream dependencies checked; replacement required provider confirmation; USD 27.00 remaining |
| PostgreSQL capacity protection | One API worker, two simultaneous capacity-one booking requests | **Passed**; HTTP 200/409 and exactly one confirmation. Multi-replica safety is not claimed. |
| Container and documentation static checks | PyYAML Compose parsing; JSON parsing; internal documentation links | **Passed**; db/API/web services; no public DB binding; web loopback port 3000 |
| OpenAPI | Live current `/openapi.json` | Exported to [openapi.json](openapi.json) |

## What the browser tests prove

Two traveler/provider workflows exercise planning from database providers, explicit booking authorization, provider acceptance, provider cancellation, dependency-aware recovery, traveler approval and replacement provider confirmation. Other cases verify duplicate ingress, wrong-provider rejection, rejected approval, responsive layouts and actual offline navigation. Tests use separate unused travel dates to respect persisted provider capacity without deleting existing journeys. SMS actions wait for the real UI acknowledgment before typing another command.

The offline browser test caught a real `Vary: Origin` cache mismatch in production preview. The static cache fallback was corrected while keeping API and third-party requests excluded, and the final offline navigation passed. Earlier development interruptions and fixture collisions were resolved; the final frozen-source seven-case run passed.

The 33 frontend tests include real React server rendering for truthful booking/recovery states, affected dependency-chain markup, original recovery history, distinct budget categories and escaping; integer money/time helpers; Supabase configuration, membership, token refresh and route guards; and service-worker lifecycle behavior. They complement browser interaction tests rather than replacing them.

The backend suite covers matching, availability and capacity, graph validation, integer budget/refund exposure, booking transitions, sender/ownership authorization, callback deduplication, recovery approval/rejection/unavailability, structured planning constraints, USSD sessions, safety consent, messages, demonstration ledger entries, migrations and the mocked Africa's Talking HTTP contract.

## Portable evidence

- [PostgreSQL verification report](evidence/postgres.json). The owned test API and database were stopped and the temporary password file removed. Existing user databases were not used.
- [Traveler desktop screenshot](evidence/screenshots/home-desktop.png).
- [Recovered three-panel demo](evidence/screenshots/demo-recovered.png): original USD 35.00, replacement USD 28.00, estimated/committed USD 73.00, recorded payments USD 0.00.
- [Traveler mobile screenshot](evidence/screenshots/home-mobile.png).
- [Offline journey screenshot](evidence/screenshots/journey-offline.png).

## Remaining external verification and scope limits

Africa's Talking network SMS, inbound sandbox delivery, provisioned USSD, real Supabase account sign-in/enrollment, configured LLM execution and live payment operations were not exercised because credentials/provisioning were not supplied. The adapters and configuration paths are implemented; local events, fixed translation phrases and demo ledger entries are explicitly labeled.

Docker is not installed on this PC, so image builds and Compose execution were not verified. The fresh PostgreSQL 18.3 test does not constitute verification of the Docker PostgreSQL 16 or managed Supabase target. The current API is intended to run as one worker; distributed locking, rate limiting and supervised outbox operation need production review before multiple replicas.

Routing is a geographic straight-line visualization with labeled demo transfer estimates. The emergency directory is empty until verified destination information is configured. Account registration, MFA/password reset, provider counteroffers, voice, live mobile money, deposits and refund execution remain roadmap work. All providers and recorded demo spending in this dataset are fictional.
