# Implementation checklist

Current upgrade checks: **59 backend tests and 44 frontend tests passed**, along with strict TypeScript, lint and the production build. Browser visual inspection was unavailable for this upgrade. The earlier release passed 7 Chrome browser tests and isolated PostgreSQL 18.3 verification; those checks were not repeated for the new features. See [the test report](test-results.md) for evidence and precise limits.

## Booking and inclusion upgrade

- [x] Searchable experience catalog, dated direct requests, group capacity and explicit authorization.
- [x] Guided itinerary preferences with language, dietary and accessibility constraints.
- [x] English/Kiswahili navigation and new discovery, guided planning, payment and sign-in screens.
- [x] Partial demo payments, outstanding balances, downloadable JSON receipts and overpayment protection.
- [x] Traveler refund request, separate operations confirmation and net community spending.
- [x] Dated provider dispatch board and one automatic provider reminder within 24 hours.
- [x] Recovery demonstration progress, measured recovery duration and journey-specific spending evidence.
- [x] Password registration, sign-in, revocable cookie sessions, sign-out and refresh restoration.
- [x] Salted password hashes, per-account records, protected operations/provider roles and sign-in throttling.
- [x] Public registration cannot request privileged membership; privileged accounts use console provisioning.

## P0 delivered and exercised

- [x] Persisted normalized database, versioned migrations and idempotent fictional Tanzania seed dataset.
- [x] Demo identity plus backend role, organization and record ownership authorization.
- [x] Database-backed natural-language trip planning with a visibly labeled rules fallback and optional structured LLM extraction.
- [x] Deterministic time, money, availability, capacity, transport-estimate and dependency validation.
- [x] Explicit booking transitions and persisted operational history.
- [x] Africa's Talking HTTP adapter, durable outbox, server-only credentials, recipient allowlist and mode labels; mocked contract verified.
- [x] English/Kiswahili provider acceptance and cancellation using the same domain rules as the web dashboard.
- [x] Secret-gated callbacks, sender verification, duplicate event protection and separate delivery state.
- [x] Dependency-aware recovery, eligible alternatives, explicit traveler approval and replacement confirmation.
- [x] Traveler, Partner, Command and synchronized three-panel demo.
- [x] Current event history and metrics from database records, with polling and authenticated event streaming.
- [x] Dockerfiles/Compose, setup/API/integration guides, demo runbook, pitch and commercial roadmap.
- [x] Full browser booking/cancellation/recovery workflow and desktop/mobile visual QA.

## Additional delivered scope

- [x] Interactive geographic map with OSM attribution and honest straight-line labels.
- [x] Last-synchronized itinerary and actual production PWA hard-offline navigation, stale-state banner and reconnect.
- [x] Community spending from explicit ledger records, with demo labels and no invented outcomes.
- [x] Assistance contacts/incidents, consent and location validation, explicit notification status; no emergency dispatch claim.
- [x] Optional Supabase browser sign-in, backend membership verification, in-memory refresh, role route guards, scoped offline cache and logout; mocked auth tests passed.
- [x] Original/translated message records and a fixed English/Kiswahili demonstration phrase; free-form translation requires a configured LLM.
- [x] Fresh PostgreSQL 18.3 migrations, RLS denial, full HTTP recovery and one-worker capacity concurrency verified.

## External verification or deferred product work

- [ ] Observe a real Africa's Talking sandbox send, inbound reply and delivery report with authorized credentials/recipients.
- [ ] Verify a real Supabase account, production identity enrollment and organization policies.
- [ ] Exercise the configured LLM and free-form language bridge against a real provider.
- [ ] Build Docker images and start Compose on a Docker host; verify target PostgreSQL 16/Supabase deployment.
- [ ] Verify multi-replica concurrency, distributed rate limiting and supervised outbox operation.
- [ ] Implement/verify supported live mobile money, deposits, refunds and reconciliation.
- [ ] Add MFA/password reset and email verification, verified emergency directory content, counteroffers and voice.

Unchecked external items are not implied by local or mocked tests. This is a functional hackathon MVP with a verified core recovery workflow, rather than a claim that every production integration or roadmap feature is live.
