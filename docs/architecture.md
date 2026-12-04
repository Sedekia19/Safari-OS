# Architecture and transactional boundaries

SAFARI OS is a monorepo with one web application and one API. It avoids distributed transactions and unnecessary services so the recovery workflow remains inspectable on one PC.

```mermaid
flowchart LR
  Traveler[React Traveler] --> API[FastAPI domain services]
  Partner[Partner dashboard] --> API
  Command[Command and three-panel demo] --> API
  SMS[Africa's Talking SMS] --> Gate[Callback authentication and validation]
  Gate --> API
  API --> DB[(SQLAlchemy: SQLite locally / PostgreSQL)]
  API --> AT[Africa's Talking adapter]
  API --> Planner[Structured LLM or labeled rules planner]
  API --> Recovery[Deterministic graph and budget engine]
```

The web application proxies `/api` to the backend. Secret credentials remain in the API process. Database records are the source of truth for journeys, booking state, recovery approvals, event history, provider responses, communications, and metrics. The three demo panels read those same records; there is no independent mock dashboard.

## Planning and matching

A request becomes structured preferences: destination, budget, currency, time window, group size, interests, language, and applicable requirements. An optional OpenAI-compatible model extracts preferences. Without credentials the application explicitly identifies the deterministic rules planner. Neither planner may invent providers or bypass hard constraints.

Provider selection uses persisted demonstration service attributes and availability. Currency amounts use integer minor units. Capacity, eligibility, budget, schedule, and geographic feasibility are deterministic checks. Distances based on coordinates are straight-line estimates; route lines are not turn-by-turn routing. Unsupported preferences must not silently become verified provider attributes.

## Booking state machine

The initial itinerary is a proposal. Authorization creates booking requests. A request remains pending until an assigned provider accepts through an authenticated dashboard or a validated callback. A message being placed in an outbox, accepted by an SMS gateway, or delivered to a handset never confirms a booking.

Transitions are validated in the backend and recorded with actor and timestamp. Invalid transitions fail rather than rewriting history. Callback IDs and action identifiers prevent repeated deliveries from duplicating mutations. Provider identity, booking assignment, and current state are checked on every reply.

## Self-healing workflow

1. Validate a disruption against a real itinerary activity and booking.
2. Cancel only through a legal state transition and preserve payment/refund facts.
3. Traverse outgoing activity dependencies to identify the affected chain.
4. Recompute available time and budget, including commitments that remain active.
5. Filter alternatives by service type, destination, time, capacity, accessibility and applicable preferences; estimate transport feasibility using configured data.
6. Score valid options, persist reasons, and request traveler approval.
7. After approval, request the replacement booking. Approval alone is not confirmation.
8. On replacement provider acceptance, update the journey and record recovery.

Rejection, unavailable alternatives, insufficient budget, invalid identity, stale approvals, and provider decline remain explicit workflow outcomes. No refund is inferred from a cancellation. No payment is inferred from a booking confirmation.

## Authentication and organizations

The default local mode uses password accounts and revocable opaque cookie sessions. Public signup creates a traveler; privileged memberships are provisioned by an administrator. Optional Supabase mode verifies access tokens with published signing keys. Shared demo identities are limited to explicitly configured isolated regression tests. Authorization must scope traveler access to their records, provider access to assigned bookings, and operations access to the authorized organization. A production launch additionally requires configured user enrollment, organization memberships, provider identity verification, and database access-policy review.

## Realtime and offline

Clients synchronize persisted state and receive actual event changes. Reconnection fetches authoritative state. The last saved itinerary can be cached on the device with its synchronization time. Cached information is marked offline; booking approvals, AI generation, and live confirmations require connectivity. SMS is independent only where cellular service and a configured telecom channel are available.

## Deliberate boundaries

There is no Wi-Fi sensing, CCTV, external sensor, specialized hardware, undisclosed location collection, implied emergency dispatch, live production payment claim, or fabricated availability. The dataset contains fictional providers at geographic demonstration coordinates. Community spending derives only from recorded transactions and documented provider attributes. A provider's pending booking amount is not recorded revenue.

Optional foreground trip tracking uses browser GPS with explicit consent, latest-fix storage and a two-minute expiry. The operations feed is organization-scoped and polled every five seconds. It is separate from planned itinerary coordinates and incident snapshots; no route history is stored.
