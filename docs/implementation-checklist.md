# Implementation checklist

Final release checks: **50 backend tests, 33 frontend tests and 7 Chrome browser tests passed**. Strict TypeScript, lint and the production build passed. SQLite and a fresh isolated PostgreSQL 18.3 runtime were exercised. See [the test report](test-results.md) for evidence and precise limits.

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
- [x] Persisted USSD menus/sessions and English/Kiswahili command support; real service provisioning still required.
- [x] Community spending from explicit ledger records, with demo labels and no invented outcomes.
- [x] Assistance contacts/incidents, consent and location validation, explicit notification status; no emergency dispatch claim.
- [x] Optional Supabase browser sign-in, backend membership verification, in-memory refresh, role route guards, scoped offline cache and logout; mocked auth tests passed.
- [x] Original/translated message records and a fixed English/Kiswahili demonstration phrase; free-form translation requires a configured LLM.
- [x] Fresh PostgreSQL 18.3 migrations, RLS denial, full HTTP recovery and one-worker capacity concurrency verified.

## External verification or deferred product work

- [ ] Observe a real Africa's Talking sandbox send, inbound reply and delivery report with authorized credentials/recipients.
- [ ] Verify provisioned USSD through an actual account/code and supported network.
- [ ] Verify a real Supabase account, production identity enrollment and organization policies.
- [ ] Exercise the configured LLM and free-form language bridge against a real provider.
- [ ] Build Docker images and start Compose on a Docker host; verify target PostgreSQL 16/Supabase deployment.
- [ ] Verify multi-replica concurrency, distributed rate limiting and supervised outbox operation.
- [ ] Implement/verify supported live mobile money, deposits, refunds and reconciliation.
- [ ] Add registration, MFA/password reset, verified emergency directory content, counteroffers and voice.

Unchecked external items are not implied by local or mocked tests. This is a functional hackathon MVP with a verified core recovery workflow, rather than a claim that every production integration or roadmap feature is live.
