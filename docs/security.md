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

Review the source and test report for the precise coverage of each boundary. Demo mode is intended for a trusted PC and fictional identities. The default local account service is described in [authentication](authentication.md): salted scrypt passwords, hashed opaque session tokens, HttpOnly cookies, session revocation, role enforcement, origin checks and failed-login throttling. The browser provides optional Supabase email/password sign-in with in-memory tokens, refresh and logout; production tokens must pass backend membership verification. Only a public anon/publishable key belongs in frontend configuration. Production login boundaries are mocked in tests; Local registration, account isolation and sign-out are exercised in tests. Live Supabase credentials, email verification, MFA and password reset remain deployment work.

## Sensitive information

Collect only information necessary for the journey and coordination. Provider menus should expose booking reference, time, group size, and relevant preferences, without unnecessary traveler phone numbers or personal details. Do not collect mobile-money PINs. Do not log API keys, bearer tokens, full callback secrets, or payment credentials. Protect database backups and apply a retention policy to traveler messages, location shares, incidents, and communications.

Browser location is off by default. A fresh trip-tracking consent and browser permission allow only organization-scoped operations staff to view the latest fix; providers and other travelers are denied. Migration 6 preserves prior assistance-only locations without enrolling them into trip tracking. No route history is stored. Coordinates and consent are cleared on stop/logout; late callbacks cannot reactivate sharing, and expired fixes are excluded. API responses use no-store, and GPS data is excluded from offline caches. While the browser is open, device updates are uploaded at most every five seconds and fresh readings are requested every fifteen seconds. The website cannot guarantee updates in a backgrounded, locked or closed browser. Map tiles are fetched from OpenStreetMap only when a fresh, consented point is displayed; tile coordinates reveal the viewed area to the map service. A safety alert is an assistance request to configured authorized contacts. It never proves that emergency responders were dispatched. Offline device caches may contain itinerary details; use trusted devices and implement secure deletion and retention policy before production.

## LLM and untrusted content

Traveler text, provider descriptions, SMS content, model output, and external responses are untrusted data. Model extraction can propose preferences or explain a validated result. It cannot grant permissions, invent provider inventory, execute a payment, alter a booking state directly, or override budget and availability checks. Transactional SMS parsing is deterministic. Ambiguous requests require clarification or structured approval.

## Production launch review

Before serving real travelers, configure TLS, trusted proxies, exact CORS origins, Supabase verification, organization memberships, provider onboarding, callback origin restrictions, secret rotation, rate-limit storage suitable for multiple workers, encrypted backups, monitoring, retention and erasure procedures, incident response, and consent records. Run a penetration test and database access-policy review. Verify telecom sender registration and callback provenance with Africa's Talking. Test duplicate and out-of-order events against PostgreSQL under concurrent requests.

Keep the API and database on private networks except for deliberately exposed HTTPS routes. Do not expose a development server, demo-role login, seed/reset operation, or database port publicly. Restrict production recipient allowlists until the complete channel has been verified with consented contacts.
