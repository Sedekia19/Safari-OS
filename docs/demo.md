# Authenticated demonstration runbook

Start the API and web app using the README. Open http://localhost:5174 and create a traveler account. Registration and sign-in are required; opening an operations URL does not grant operations access. USSD has been removed. SMS remains available, and local SMS records are clearly labeled as simulated transport.

For room photos, apartment sharing, destination discovery, safety, guest services and workforce features, follow the [hospitality demonstration](hospitality-demo.md).

## Prepare the accounts

Use the backend console instructions in [authentication](authentication.md) to provision an operations account and the provider accounts needed for the demonstration. Use separate browser profiles for traveler, provider and operations, or sign out between accounts. There are no default passwords and no public operations registration.

## Present the workflow

1. As the traveler, switch EN / SW to show the translated booking and sign-in controls. Open **Plan a trip** and select Zanzibar, tomorrow, one guest, USD 100, six hours from noon, culture, food and sunset.
2. Generate the itinerary, review its cost and schedule, and explicitly authorize booking requests. Each reservation remains pending until the assigned provider accepts.
3. Sign in as each assigned provider in the Partner workspace and accept its request. Alternatively, an authenticated operator can submit the labeled local SMS event using the displayed reference; this does not demonstrate network delivery.
4. Return to the traveler account. In **Payments & receipts**, authorize fictional ledger records and record a 30% demo deposit against the guide booking. Download its demonstration JSON receipt if helpful.
5. As the assigned guide, cancel that confirmed reservation. SAFARI OS records the disruption and evaluates replacements against the budget and schedule. The operator can inspect the same recovery in **Recovery center**.
6. As the traveler, inspect the alternatives and approve an eligible replacement. Only the owning traveler can approve; the operator cannot impersonate them.
7. As the replacement provider, accept the new request. Confirm that the itinerary and budget update and recovery is marked complete only after this acceptance.
8. As the traveler, request a demo refund on the canceled payment. As the operator, open **Command** and confirm that fictional refund. The traveler can see the refund status and reduced budget exposure and community spending.
9. Sign out and refresh to show that private booking data is protected. Sign in again to restore the account's own records.

## What to explain

The provider network is fictional demonstration inventory. In local SMS mode, transport is simulated while reservations and recovery are persisted backend transitions. M-Pesa is not connected; deposits, receipts and refunds are fictional ledger records and move no money. Language support covers navigation and the new booking, planning, payment and sign-in screens; provider names and operational history retain their original language.

The old shared three-role demo studio is not available to credential-authenticated travelers. Present the real role-specific screens instead. There is no USSD service, live mobile-money adapter, voice integration, password-reset email, MFA, or verified external safety feed in this build.
