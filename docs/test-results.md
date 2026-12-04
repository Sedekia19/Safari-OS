# Test results

## Hotel-first booking and independent pages - 4 December 2026

The final frontend passed **57 tests**, lint, strict TypeScript and the production build. The backend remains unchanged since its **72-test** passing run above the earlier feature reports. Home now contains the introduction and destination discovery; Experiences has its own route. Guest services & rewards and Impact passport pages are removed from navigation and routing.

Hotels & rooms groups inventory by provider ID, then displays only the selected property's rooms before booking review. Tests cover ownership grouping even with duplicate property names, inactive-room exclusion, availability-aware hotel prices and four unique JPEG property photographs. The hotel page and all four images returned HTTP 200. Current inventory contains four fictional properties and nine rooms/apartments. Photos are labeled samples. No real hotel inventory or browser interaction verification is claimed.

The final production build transformed 2,013 modules: JavaScript 554.77 kB (gzip 172.02 kB), CSS 132.34 kB (gzip 25.89 kB). The existing nonfatal bundle-size warning remains. See [photo credits](image-credits.md) for the property image sources and [the current demonstration guide](hospitality-demo.md) for the hotel-first flow.

## Optional trip tracking and navigation removal - 4 December 2026

**72 backend tests and 53 frontend tests passed**, along with lint, strict TypeScript, production build and `git diff --check`. The new tests cover explicit trip-sharing consent, assistance-only exclusion, organization and role isolation, out-of-order position rejection, stopped/expired fixes, preservation of legacy consent during migration, no automatic geolocation request, repeated start, permission denial, stop during pending upload, late callback suppression, and truthful live/empty map rendering. Browser geolocation is simulated in unit tests; physical-device GPS, browser permission prompts and movement have not been tested interactively.

The running API exposes the new tracking route and consent field. An unauthenticated tracking request returns 401; My journey, Safety and proxied health return 200. The local API was restarted to apply migration 6. The Impact passport route, navigation entry and component were removed, along with the sidebar workspace slogan. Earlier financial API records remain available to reconciliation; deleting historical financial data was not requested.

Production bundle: 2,010 modules; JavaScript 554.21 kB (gzip 171.65 kB), CSS 130.33 kB (gzip 25.51 kB). The nonfatal bundle-size warning and existing Starlette/httpx deprecation warning remain. PostgreSQL row locking is implemented, but the new migration/flow has only been exercised against SQLite in this change. Tracking is foreground-only with short freshness limits and explicit stopping; no emergency dispatch is implied.

## Rooms, unique photography and hospitality workflows - 4 December 2026

The current build passed **69 backend tests and 46 frontend tests**, lint, strict TypeScript and the production build. New checks cover nightly room inventory and overlap rejection, idempotent reservations, both parties' sharing consent, approval-time capacity checks, scoped guest-service requests, completed-stay points, referral enrollment, workforce attendance and payroll authorization, separate deposits/refunds, fresh location leases, stop/logout revocation, incident privacy, expiring sourced advisories and forecast failure handling.

The photo regression checks render the real room gallery, verify food-card image assignments, and read all 41 listing images. All are JPEGs larger than 10 KB, with **41 distinct file hashes**, so renamed duplicate pictures cannot pass. There are 19 experience, 13 editorial/event and 9 room listings. The 33 newly downloaded photos each returned HTTP 200 and `image/jpeg` from the running web server. The room, places and guest-service routes and proxied API health returned HTTP 200. The current 71-route OpenAPI export contains no USSD endpoints. The live database contains the new room, workforce and loyalty tables.

Production build: 2,006 modules, JavaScript 550.99 kB (gzip 170.18 kB), CSS 127.88 kB (gzip 25.02 kB). Vite reports a nonfatal bundle-size warning. The backend emits a Starlette/httpx deprecation warning. Lint and `git diff --check` passed. [Photo inspection sheet](evidence/listing-photo-contact-sheet.jpg) records the 33 new images inspected for subject relevance; [credits and licenses](image-credits.md) identify all sources.

Interactive browser verification was unavailable: Computer Use stopped because it could not confidently determine the current browser URL on Windows. No claims are made about browser interaction, geolocation permission, native notification delivery or responsive visual verification for these new screens. HTML rendering, image inspection, HTTP smoke checks and automated domain tests complement the build checks. Live M-Pesa, external accommodation inventory, actual emergency dispatch, official automated advisory feeds and network SMS were not exercised. Location is foreground-only with two-minute expiry. The new PostgreSQL migration has not been rerun against a real PostgreSQL instance.

Earlier reports below are historical and do not describe the current feature boundaries. Use [the current hospitality demonstration guide](hospitality-demo.md) for implemented features and production dependencies.

## Authentication and USSD removal ? 4 December 2026

The current build passed **59 backend tests and 44 frontend tests**, strict TypeScript, lint and the production build. Coverage includes password hashing, email normalization, cookie sessions, sign-out revocation, expiry, cross-account booking isolation, blocked role escalation, origin checks, sign-in throttling, session restoration and role-aware recovery controls. USSD routes are absent from the OpenAPI schema and return 404. The running API returns 401 for an unauthenticated session and 403 for shared demo sign-in in local mode. Browser visual inspection remains unavailable.

The following booking/deposit report is historical evidence from before authentication replaced shared browser identities and USSD was removed.

The booking/deposit upgrade was verified on 4 December 2026: **57 backend tests, 39 frontend tests, lint, strict TypeScript and the production build passed**. New coverage includes direct reservation capacity and replay protection, structured preference binding, deposits and overpayment rejection, receipt authorization, separate refund approval, net community spending, reminder deduplication, English/Kiswahili guest USSD booking, bilingual booking controls, and demo-session renewal after an API restart.

Live local checks returned HTTP 200 for the web application, payments route and updated frontend module. API health through the web proxy returned `ok`; the provider catalog returned 21 fictional records and the guest USSD endpoint returned a Kiswahili destination menu. Browser access was unavailable, so the new screens were checked through server rendering and build validation, without visual browser inspection. No live M-Pesa, telecom, external identity, or new PostgreSQL verification was performed.

The earlier release verification below was completed on 25 November 2026. Its Chrome and PostgreSQL results are historical evidence and were not rerun for the new features. All telecom events in these checks were explicitly local or mocked. No network SMS or real payment was sent.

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
