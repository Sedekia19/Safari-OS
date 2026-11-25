# Africa's Talking integration

SAFARI OS uses provider SMS as a transaction channel: booking requests leave the backend, deterministic replies change booking state, and cancellations start recovery. A traveler approves a replacement before the replacement provider receives a request. SMS acceptance, handset delivery, provider acceptance, and payment are separate facts.

## Modes

| Mode | Behavior | Required access |
| --- | --- | --- |
| `AT_MODE=local` | Labeled local outbox and demo replies exercise the real domain workflow. No network message leaves the PC. | None |
| `AT_MODE=sandbox` | Calls the official sandbox messaging API; messages appear in its configured simulator. | Sandbox key, simulator recipient, allowlist |
| `AT_MODE=production` | Calls the production endpoint; this can incur charges. | Provisioned account, approved sender/shortcode, consented recipients, allowlist, booking authorization |

No real network exchange is claimed until configured credentials have been exercised. Adapter tests mock the HTTP boundary, verifying the contract rather than telecom delivery.

## Sandbox setup

1. Create an Africa's Talking developer account and open its Sandbox application.
2. Generate a sandbox API key. Store it in API environment variables, never frontend `VITE_*` variables or source control.
3. Open the official simulator and register the consented demonstration provider number.
4. Set `AT_MODE=sandbox`, `AT_ENVIRONMENT=sandbox`, `AT_USERNAME=sandbox`, and `AT_API_KEY`.
5. Set `AT_ALLOWED_RECIPIENTS` to consented E.164 simulator numbers, comma separated, and use matching provider profile numbers. The seeded fictional numbers are not real recipients and must not be contacted.
6. Assign each consented number to its demo provider using an operations session and `PATCH /api/providers/{provider_id}/contact` with `{ "phone": "+YOUR-CONSENTED-NUMBER", "authorized": true }`. The server rejects numbers outside `AT_ALLOWED_RECIPIENTS`; each provider number must be unique. The authenticated `/api/providers` response lists provider IDs. Obtain a development operations token from `POST /api/auth/demo` with `{ "role": "ops" }`, then supply it as `Authorization: Bearer <token>`. In production use an enrolled operations identity instead.
7. Set `AT_SENDER_ID` only if registered and accepted in the simulator. A supported two-way shortcode is needed for replies; an alphanumeric sender alone provides no reply path.
8. Generate a strong random `AT_WEBHOOK_SECRET`. Expose only needed callback routes through HTTPS.
9. Configure dashboard inbound SMS to `https://YOUR-HOST/api/webhooks/africastalking/sms?key=YOUR-SECRET`, delivery reports to `/api/webhooks/africastalking/delivery?key=YOUR-SECRET`, and provisioned USSD to `/api/webhooks/africastalking/ussd?key=YOUR-SECRET`.
10. Restart the API, verify its integrations status, plan a journey, and authorize booking requests. Observe the message in the official simulator. Reply `YES <reference>`, then `CANCEL <reference>`, then approve and confirm a replacement.

The callback secret is an application gate, not a claim of cryptographic provider signing. At a trusted proxy restrict callback origin where practical, redact query strings from access logs, rotate secrets, verify sender ownership, and deduplicate message IDs. Never enable callbacks with an empty secret.

## Production activation

After a consented pilot and service provisioning, set `AT_MODE=production`, `AT_ENVIRONMENT=production`, and the actual account `AT_USERNAME` and `AT_API_KEY`. Configure the approved sender or shortcode, exact HTTPS callbacks, shared secret, and recipient allowlist. Production SMS requires both production flags; the backend rejects a mismatched environment. Disable demo identity before exposing the application to real users, connect the production browser sign-in flow, and use enrolled organization-scoped provider and operations identities. Sending still requires explicit workflow authorization. A production account can incur telecom charges; do not use unconsented real numbers as test recipients.

## Contracts

Outbound SMS is a form-encoded `POST` with `apiKey` and `Accept: application/json` headers:

- Sandbox: `https://api.sandbox.africastalking.com/version1/messaging`
- Production: `https://api.africastalking.com/version1/messaging`

Fields are `username`, `to`, `message`, and optional `from` for a registered sender. Inspect each recipient status; HTTP 200 is not proof of delivery. Link the returned provider message ID to later delivery reports.

Inbound fields include `id`, `from`, `to`, `text`, and `date`. Transaction commands are exact, case-insensitive, reference bound: `YES`, `ACCEPT`, `NDIYO`, `KUBALI`, `NO`, `HAPANA`, `CANCEL`, or `FUTA`, followed by a booking reference. Ambiguous text never authorizes a booking change. Invalid sender or state is rejected.

USSD uses `sessionId`, `serviceCode`, `phoneNumber`, and cumulative `text` separated by `*`. Respond plain text beginning with `CON` for another menu or `END` to close. Configure the provisioned code first. Check identity and booking ownership on each action and disclose no private traveler data.

## Tanzania

The official country list includes Tanzanian SMS shortcodes and USSD. A new account does not automatically have inbound SMS or USSD access. Confirm network coverage, KYC, sender approval, code provisioning, commercial terms, and callback setup with Africa's Talking before launch. Voice and mobile money are not implied by SMS availability.

## Primary references

- [Official Python SDK and sandbox initialization](https://github.com/AfricasTalkingLtd/africastalking-python)
- [Official SMS adapter source and HTTP contract](https://github.com/AfricasTalkingLtd/africastalking-python/blob/master/africastalking/SMS.py)
- [SMS sending](https://developers.africastalking.com/docs/sms/sending)
- [Country and product availability](https://help.africastalking.com/en/articles/2727792-which-countries-are-africa-s-talking-products-in)
- [Tanzanian two-way shortcode provisioning](https://help.africastalking.com/en/articles/4161210-shortcode-tanzania-2-way-sms)
- [USSD callback setup](https://help.africastalking.com/en/articles/9915125-how-do-i-go-live-with-ussd)
- [Messaging statuses and delivery](https://help.africastalking.com/en/articles/16150386-messaging-error-codes)

Checked 25 November 2026; reconfirm availability and terms before launch.
