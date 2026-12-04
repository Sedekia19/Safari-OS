# Authentication

The default `AUTH_MODE=local` requires an email/password account. Open the website and choose **Create account** to register a traveler. Sign-in restores the account's own bookings. A browser refresh restores a valid session; sign-out revokes it on the server. Passwords are stored as salted scrypt hashes, and only a hash of the random session token is stored in the database. The browser receives an HttpOnly, SameSite cookie scoped to `/api`, with an eight-hour expiry. Production cookies require HTTPS.

Public registration cannot select an organization, provider identity, or privileged role. It creates a traveler in the fictional local demonstration organization while `DEMO_MODE=true`. Public registration is disabled when demo data is disabled. Existing provider and journey demo records are preserved, and a new traveler does not inherit the shared demo traveler's bookings.

## Business and operations accounts

An administrator with access to the backend console can provision an account. Run from `services/api` after starting the application at least once:

```powershell
.\.venv\Scripts\python.exe -m app.accounts --email operator@example.com --name "Operations" --role ops
```

Enter and confirm the password at the hidden prompts. Passwords are not accepted as shell arguments. To enroll a provider, use `--role provider --provider-id <existing-provider-id>`. For an organization other than the demo organization, also supply `--organization <organization-id>`. The provider must belong to that organization.

The account's role is assigned by the backend. Operations can inspect journeys and confirm demo refunds; only the owning traveler can approve a replacement. A provider can accept or cancel only its own bookings. Use separate browser profiles or sign out between these accounts when presenting the workflow. The old three-role identity switching is unavailable with password authentication.

## Other authentication modes

`AUTH_MODE=supabase` retains the optional Supabase integration. Set server `SUPABASE_URL`, disable `DEMO_MODE`, enroll backend user memberships, and configure both public Vite Supabase variables. Partial browser configuration fails closed. Supabase sessions remain in memory and use the existing verified membership flow.

`AUTH_MODE=demo` is reserved for isolated legacy backend regression tests, requires `DEMO_MODE=true`, and is forbidden in production. The default browser application does not request shared demonstration identities. `POST /api/auth/demo` is rejected in local password mode.

## Endpoints

- `POST /api/auth/register`: email, password of 10–128 characters, and display name. Creates a traveler and a session.
- `POST /api/auth/login`: verifies email/password and issues a new session cookie. Failed attempts are throttled.
- `GET /api/auth`: validates the current cookie or configured bearer session and returns membership.
- `POST /api/auth/logout`: revokes the current local session and expires its cookie.

Cookie-authenticated writes validate a supplied Origin against the application and configured CORS origins. Set exact application origins behind your reverse proxy. Password reset, email delivery/verification, and MFA are not implemented by the local account service. Use an appropriate identity provider if those are required.

USSD screens, configuration, and active endpoints have been removed. SMS provider coordination remains available.
