# Hackathon demonstration runbook

## Preparation

Start API and frontend using the README. Check `/api/health`. Open `/demo` on a desktop-sized screen: development `http://localhost:5174/demo`, compiled preview `http://localhost:4173/demo`, or Docker `http://localhost:3000/demo`. Its three panels represent Traveler, Provider, and Command, connected to one database. Keep the browser online for live mutations. No extra devices are required.

Select the correct communication mode deliberately. In local mode, explain that SMS transport is being simulated and the backend booking/recovery operations are real persisted application work. In sandbox mode, keep the official simulator open, use only configured consented numbers, and verify callbacks before presenting. A local panel is never proof of real telecom delivery.

## Walkthrough

| Step | Action | Expected evidence |
| --- | --- | --- |
| Plan | Request a six-hour Zanzibar trip with $100, culture, food, and sunset | Persisted itinerary, database-backed providers, validated costs and time |
| Request | Explicitly authorize bookings | Pending booking references and communication events |
| Accept | Assigned provider sends `YES <reference>` | That booking transitions to confirmed; other pending requests remain pending |
| Disrupt | Same provider sends `CANCEL <reference>` | Cancellation event, dependency chain, disruption and recovery record |
| Evaluate | Inspect proposed alternatives | Hard-constraint validation, remaining budget/time, explanation |
| Approve | Traveler approves one eligible replacement | New pending request; no premature confirmation |
| Recover | Replacement provider sends `YES <new-reference>` | Confirmed replacement, updated itinerary/budget, recovered event |
| Include | Explain basic-phone workflow | The same command parser and domain transitions serve web/demo/telecom ingress |
| Impact | Inspect recorded spending | Counts and amounts derive from actual records, including an honest zero |

Use the displayed reference. Do not hardcode `2041`; each journey has its own references. If requests are sent to multiple providers, each needs its own acceptance. For recovery, select the new assigned provider before replying. The original provider cannot confirm another provider's request.

## Demonstrate guardrails

- Resend the same callback event ID: no duplicate booking, disruption, or recovery is created.
- Send a command from another provider: authorization fails.
- Send ambiguous text or an invalid reference: no booking state changes.
- Reject the proposed replacement: the system does not send a booking request for it.
- Set a budget below available services: the planner/recovery reports no valid affordable option rather than inventing a price.
- Observe no recorded payment: booked costs are not mislabeled as spending or revenue.

## When something fails

Read the user-visible error and API event history. A failed message remains failed or pending; do not describe it as delivered. A recovery with no eligible alternative remains unresolved. Refresh/reconnect to retrieve authoritative state. If the sandbox is unavailable, switch deliberately to labeled local demonstration mode and tell the audience. Do not manufacture a provider or payment confirmation.

## Offline

After a successful synchronization, disconnect the browser and view the cached itinerary if offline support is enabled. Show the last synchronization time and offline status. AI planning, booking requests, approval, and server updates require connectivity. Cellular SMS only works independently when configured and cellular service is available.
