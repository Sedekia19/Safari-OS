# Hospitality demonstration

Run the web app and API as described in the README. Open http://localhost:5174 and sign in or create a traveler account. Provision operations/provider accounts using [authentication.md](authentication.md); privileged pages do not grant a role.

## Show the experience

1. Browse Home for destination photography and guides. Open the independent **Experiences** page for the searchable catalog and booking controls; each experience has its own subject-matched picture. Choose Local food there to see food images. Visit **Hotels & rooms** and choose a destination to see its properties. Select **View rooms at this hotel** before viewing its room cards. Click a room photo to enlarge it. Use **Back to hotels** to change properties.
2. Choose a destination, dates, guest count and currency. First select a hotel or homestay, then review one of its private rooms or opt into sharing a suitable apartment. Explicitly authorize the booking. A request is pending until its accommodation or an operator confirms it in the accommodation reservation desk.
3. For sharing, confirm the host stay, then use a second traveler account to request to join. The host must approve; the accommodation must confirm the joining traveler's separate reservation. Public offers show a display alias and dates, without account identifiers or contact details. Capacity is rechecked at approval.
4. After confirmation, authorize a fictional deposit, download its JSON receipt and see the unpaid balance. Canceling marks paid funds for refund review; only an operator confirms the demo refund. No real funds move.
5. Open **Discover places**. Filter attraction guides, food, cultural information and events. Read the guide and its source. Events are explicitly fictional examples; links to related experiences enter the website's existing booking flow.
6. Open **My journey** or **Safety** and find **Optional live trip tracking**. It is off by default. Tick the explicit operations-sharing consent, click Start live tracking, and allow browser location access. The traveler map follows received GPS fixes, shows accuracy and the capture time, and offers zoom controls. Operations can view opted-in travelers in the same organization before an incident; its tracking desk refreshes every 5 seconds. Other travelers and providers cannot access that feed. Device watches are throttled to at most one upload per 5 seconds, with a fresh position requested every 15 seconds. No route history is saved. Existing assistance-only consent does not enroll anyone into the broader trip-tracking view. While the website is open, fresh fixes update periodically and expire after two minutes. Review and submit an SOS to save the incident location and optionally notify consented trusted contacts. The operations safety desk shows the incident and a fresh location when available, and records explicit assistance updates. Stop sharing or sign out to clear the latest live fix. An incident snapshot is retained for assistance history.
7. In the operations safety desk, publish a travel, road, park or weather notice with an HTTPS source and expiry. A subscribed traveler sees it through ten-second in-app polling; browser notifications require separate permission and the website to stay active. Forecasts use Open-Meteo city coordinates, not private traveler GPS. Forecast-derived cautions are labeled separately from official warnings.
8. The traveler **Guest services & rewards** page and its navigation entry have been removed. Existing requests remain visible to accommodation operations; room booking, payments, live trip tracking and workforce tools remain available.
9. Show workforce scheduling, recorded attendance, demonstration payroll and occupancy/reconciliation in the hospitality operations desk. Values come from stored records; an empty dataset shows zero.

## Coverage and production boundaries

| Original problem | Implemented behavior | Requires a production integration or verified data |
| --- | --- | --- |
| Booking and reservations | Date-based rooms, shared apartments, experience requests, provider confirmation and reminder outbox | External accommodation inventory, real provider photos and synchronization |
| Payments and deposits | Consented demo deposits, balances, receipts, refund review and reconciliation | Live M-Pesa, verified payment callbacks, split-bill settlement and tips |
| Guest experience | Accommodation requests, check-in/out assistance, room-service requests, concierge messages and feedback | Automated AI concierge and voice delivery |
| Tour operations | Itinerary planning, provider assignment, dispatch board, SMS coordination and workforce shifts | Vehicle fleet integration and verified guide rosters |
| Traveler safety | Opt-in fresh location, SOS snapshot, operations assistance, source-linked notices, forecasts and emergency contacts | Verified official advisory feeds, staffed response and actual emergency dispatch |
| Community tourism | Fictional local provider discovery, bookings and tracked community-owned stay spending | Verified community businesses, live payments and rural SMS enrollment |
| Destination discovery | Subject-matched local photographs, sourced guides, food/culture categories and labeled sample events | Verified current event listings and operator-maintained content |
| Workforce | Shift scheduling, recorded attendance, completion and demo payroll | Recruitment marketplace and live M-Pesa payroll |
| Revenue analytics | Seven-day room occupancy, held inventory, recorded receipts and unpaid balances | Dynamic pricing and demand forecasting using sufficient historical data |
| Loyalty | Completed-stay points, referral links and separate marketing consent | Redeemable rewards, airtime payouts and actual personalized campaigns |
| Sustainability | Actual recorded demo spending with providers marked community owned | Verified conservation fees, carbon accounting, sightings and revenue-sharing agreements |
| Accessibility | English/Kiswahili controls, semantic labels, image descriptions and step-free filters | Voice/IVR, more languages and a full assistive-technology audit |

The website contains no USSD flow. Location and notifications require an active browser and connectivity; they are not a background rescue service. SMS uses the configured transport, defaulting to labeled local records. Safety reports do not imply emergency services have been dispatched. Room photos are samples, and the providers are fictional. See [image credits](image-credits.md) and [test results](test-results.md).
