# Browser and database verification

Tests use only fictional demonstration providers, local telecom and explicit demo records. Run against a dedicated local dataset with `DEMO_MODE=true` and `AT_MODE=local`. They never send network SMS or move money.

## Chrome browser suite

Start the API on port 8000 and development web server on 5174 using the root README. Also build and serve the production preview for the actual PWA test, in another terminal:

```powershell
cd apps/web
npm.cmd run build
npm.cmd run preview
```

The preview is port 4173 and proxies the same API. Then, from the repository root in a test terminal:

```powershell
cd tests/e2e
npm.cmd install
npm.cmd test
```

The configuration uses installed Google Chrome (`channel: chrome`). Install Chrome or configure a Playwright browser for another environment. Defaults are `WEB_BASE_URL=http://localhost:5174` and `PREVIEW_BASE_URL=http://127.0.0.1:4173`. You can point both variables at the built preview to test that origin exclusively. Do not rebuild `dist/` or rewrite package files during a browser run.

The final seven tests cover two complete recovery workflows, unauthorized/duplicate ingress and rejected approval, all 11 route surfaces, mobile overflow and actual offline PWA hard navigation. Each workflow chooses an unused future date within seed availability so repeated checks respect provider capacity without deleting existing records. A full dedicated dataset eventually needs a new isolated database rather than bypassing capacity rules.

Screenshots go to `artifacts/`; portable release images are in `docs/evidence/screenshots/`. Failure traces are written to the ignored test-results directory. The final delivered suite passed all seven cases in 41.5 seconds.

## Frontend component and offline behavior tests

From `apps/web`, run `npm.cmd test`. The final 33 tests include real React SSR markup, financial/time display, recovery truthfulness/history, Supabase session/role boundaries and service-worker behavior. Node 22 uses the configured strip-types flag; the implementation PC used Node 26. These tests complement actual browser interaction and do not independently prove layout.

## API-only scenario

With the local API running, `python tests/e2e/http_scenario.py` from the root creates and recovers a fictional journey using actual HTTP requests. It refuses nonlocal telecom mode. Use a dedicated fixture date/database for repeat runs so historical confirmed reservations remain protected.

## Fresh isolated PostgreSQL verification

From `services/api`, run `python tests/postgres_verify.py`. This Windows helper expects PostgreSQL 18 binaries at `C:/Program Files/PostgreSQL/18/bin` and free loopback ports 55433 (database) and 8069 (temporary API). It creates a new SCRAM-protected cluster in ignored `artifacts/`, verifies its ownership marker and data directory, runs migrations and workflows, and stops only the processes it created. It accepts no existing database or password arguments.

The final current run verified migrations 1/2/3 twice, RLS on 30 domain tables, seven BIGINT currency columns, denied unprivileged reads, full recovery and simultaneous capacity-one requests. Scope is one API worker; multi-replica safety is not claimed. The temporary password file was removed. See `docs/evidence/postgres.json`.

Docker PostgreSQL 16 and managed Supabase remain separate deployment targets to verify. Never point ad hoc test scripts at a customer database.
