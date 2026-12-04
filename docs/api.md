# API guide

The running FastAPI service exposes interactive OpenAPI documentation at `http://localhost:8000/docs` and the machine-readable schema at `/openapi.json`. This guide summarizes the implemented domain routes; the generated schema is authoritative for required fields.

## Identity and access

`GET /api/health` is unauthenticated. The default local mode requires email/password registration or sign-in and an HttpOnly session cookie. Public enrollment always creates a traveler. Operations and provider accounts require administrator provisioning. See [authentication](authentication.md) for endpoints, roles, sessions, and optional Supabase configuration.

Authenticated requests send `Authorization: Bearer TOKEN`. Traveler records are owner-scoped, providers are limited to their assigned booking information, and operations reads are organization-scoped. Keep tokens out of URLs and screenshots.

## Core workflow

| Method and route | Input / result |
| --- | --- |
| `GET /api/state` | Role-scoped persisted snapshot: journeys, providers, bookings, recoveries, events, communications, metrics, integrations, payments and impact |
| `POST /api/journeys` | `{ "request": "I have $100 and six hours in Zanzibar...", "idempotency_key": "unique-client-key" }`; returns `journey` and `state` |
| `POST /api/journeys/{id}/book` | `{ "authorized": true }`; requests eligible itinerary bookings without confirming them |
| `POST /api/bookings/{id}/respond` | Assigned provider sends `{ "action": "accept" }`, `decline`, or `cancel` |
| `POST /api/recovery/{id}/approve` | Traveler sends `{ "approved": true, "authorized": true }` and optional `option_id`; false rejects without a replacement request |
| `POST /api/itineraries/{id}/validate` | Returns dependency validation and budget information |
| `PATCH /api/providers/{id}/availability` | Authorized provider/operator sends `{ "available": false }` |
| `PATCH /api/providers/{id}/contact` | Operations sends `{ "phone": "+COUNTRYNUMBER", "authorized": true }`; number must already be server-allowlisted |

Mutation responses normally include `state`; clients should refresh their own role-scoped snapshot after a cross-role action. A successfully submitted communication never means the provider accepted the booking. A rejected or absent recovery option never creates an obligation.

## Basic-phone and callback ingress

`POST /api/demo/sms` requires operations demo identity and accepts `{ "provider_id": "UUID", "text": "YES SF-REFERENCE", "event_id": "unique-event-id" }`. Its `telecom_simulated` result is true: this is a local event mechanism, not proof of an external SMS exchange. The same sender checks, parser, state machine and recovery engine serve actual callbacks.


- `/api/webhooks/africastalking/sms`
- `/api/webhooks/africastalking/delivery`


## Supporting routes

| Capability | Routes |
| --- | --- |
| Profiles and inventory | `GET /api/auth`, `/api/travelers`, `/api/providers`, `/api/services`, `/api/availability` |
| Journey reads | `GET /api/journeys`, `/api/journeys/{id}`, `/api/itineraries`, `/api/bookings` |
| Recovery reads | `GET /api/disruptions`, `/api/recovery`, `/api/approvals` |
| Operational reads | `GET /api/events`, `/api/notifications`, `/api/analytics`, `/api/messages` |
| Intelligence and language bridge | `GET /api/ai`, `POST /api/ai/translate`, `POST /api/messages` |
| Finance and impact | `GET /api/payments`, `/api/impact`; `POST /api/payments/demo` |
| Assistance | `GET /api/safety`; `POST /api/safety/contacts`, `/api/safety/incidents`, `/api/safety/incidents/{id}/resolve` |

`POST /api/payments/demo` requires `booking_id`, explicit `authorized: true`, and an idempotency key. It records a fictional demonstration ledger entry and returns `money_moved: false`. It is not a mobile-money charge or production payment adapter. Refund schema records do not constitute an automatic refund integration.

`POST /api/ai/translate` accepts `text` and `target_language` (`en` or `sw`). Without an LLM only the documented sample phrase is supported, with a visible fixed-phrase mode. A translation does not modify a booking; dates, prices, and references require validated transactional handling. Arbitrary free-form multilingual messaging is not claimed without configured model support.

`POST /api/messages` requires `journey_id`, `provider_id`, `text`, `target_language`, `translate`, explicit `authorized: true`, and an idempotency key. Originals and translations are retained. Traveler messages queue provider SMS; provider messages appear in-app. Only participants can send, and neither delivery nor translation authorizes a booking modification.

The safety directory is empty until verified information is configured. Assistance creates an incident and may queue notifications to selected consented contacts through the configured channel; it explicitly reports that emergency services were not dispatched.

## Events and synchronization

`GET /api/events/stream` serves authenticated server-sent activity events. Use streaming `fetch` with the Authorization header, not a bearer token in an EventSource URL. Reconnect and fetch `/api/state` to reconcile missed activity. The browser also periodically refreshes persisted snapshots; a saved offline snapshot must show its last synchronization time.

## Money, errors and retry safety

Amounts are integer minor currency units: `10000` USD minor units means USD 100.00. TZS values also use a consistent 1/100 scale internally. USD and TZS seed quotes are independently fictional prices, not an implied exchange rate. Metrics keep currency totals separate.

Expected errors include 401 for missing/expired identity, 403/404 for unauthorized or inaccessible records, 409 for conflicts/invalid transitions, 422 for invalid constraints or input, 429 for rate limits, and 503 for unavailable configuration. FastAPI field validation may return a structured `detail` array; domain failures contain a readable `detail`. Display the error and retain authoritative state.

Use request/ingress idempotency keys. Do not blindly retry an ambiguous external SMS send: an `UNKNOWN` delivery state needs reconciliation with gateway records. A cancellation never implies a refund, and a recorded demo payment never implies money movement.

## Optional live trip tracking

- `POST /api/safety/location/start`: traveler only, `{ "authorized": true, "share_with_operations": true }`. The optional flag defaults to false for legacy assistance-only clients. Returns a new `sharing_id` lease; starting does not expose a position before a fresh GPS fix is received.
- `POST /api/safety/location`: sends that lease, `consent: true`, latitude/longitude, `accuracy_m` and timezone-aware `captured_at`. Old or invalid fixes are rejected, and out-of-order fixes cannot move the last received position backwards.
- `POST /api/safety/location/stop`: `{ "authorized": true }` clears the fix and consent lease. Logout also clears them. A late upload with the previous lease is rejected.
- `GET /api/safety/tracking`: operations/superadmin only; returns fresh, explicitly enrolled travelers from that operator's organization, with names, IDs and latest-fix coordinates/accuracy/timestamps. It excludes assistance-only, stopped and expired locations. `refresh_seconds` is 5; responses are not cached. Travelers and providers receive 403, and unauthenticated requests receive 401.

Migration 6 adds a false-by-default trip-tracking consent flag without changing previous consent. No route history is persisted. GPS acquisition is initiated by a user action, and website tracking needs browser permission, location services, connectivity and an active website.
