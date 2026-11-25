# Security and privacy summary

## Implemented boundaries

- Backend authentication and role checks; frontend controls are not authorization.
- Separate local demo identity and production authentication modes.
- Typed request validation and deterministic booking state transitions.
- Sender-to-provider verification on callback commands.
- Callback secret gate and duplicate-event protection.
- Explicit traveler approval before a replacement request.
- Explicit authorization for outbound booking communication and payment initiation.
- Server-only integration credentials and recipient allowlists.
- Integer currency calculations and separate booking/payment/delivery states.
- Persisted event history for operational decisions.

Review the source and test report for the precise coverage of each boundary. Demo mode is intended for a trusted PC and fictional identities. It is not a production account system. The browser provides optional Supabase email/password sign-in with in-memory tokens, refresh and logout; production tokens must pass backend membership verification. Only a public anon/publishable key belongs in frontend configuration. Production login boundaries are mocked in tests; real credentials, account enrollment, registration, MFA and password-reset verification remain deployment work.

## Sensitive information

Collect only information necessary for the journey and coordination. Provider menus should expose booking reference, time, group size, and relevant preferences, without unnecessary traveler phone numbers or personal details. Do not collect mobile-money PINs. Do not log API keys, bearer tokens, full callback secrets, or payment credentials. Protect database backups and apply a retention policy to traveler messages, location shares, incidents, and communications.

Browser location is opt-in, purpose-limited assistance data; it is not continuous surveillance. A safety alert is an assistance request to configured authorized contacts. It never proves that emergency responders were dispatched. Offline device caches may contain itinerary details; use trusted devices and implement secure deletion and retention policy before production.

## LLM and untrusted content

Traveler text, provider descriptions, SMS content, model output, and external responses are untrusted data. Model extraction can propose preferences or explain a validated result. It cannot grant permissions, invent provider inventory, execute a payment, alter a booking state directly, or override budget and availability checks. Transactional SMS parsing is deterministic. Ambiguous requests require clarification or structured approval.

## Production launch review

Before serving real travelers, configure TLS, trusted proxies, exact CORS origins, Supabase verification, organization memberships, provider onboarding, callback origin restrictions, secret rotation, rate-limit storage suitable for multiple workers, encrypted backups, monitoring, retention and erasure procedures, incident response, and consent records. Run a penetration test and database access-policy review. Verify telecom sender registration and callback provenance with Africa's Talking. Test duplicate and out-of-order events against PostgreSQL under concurrent requests.

Keep the API and database on private networks except for deliberately exposed HTTPS routes. Do not expose a development server, demo-role login, seed/reset operation, or database port publicly. Restrict production recipient allowlists until the complete channel has been verified with consented contacts.
