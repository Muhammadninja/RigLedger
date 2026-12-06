# RigLedger

US truck driver expense tracker built with Expo Router, React Native, Zustand,
AsyncStorage and optional Supabase sync. The UI uses English and USD.

## Run locally

Use Node 22 or later and npm. No Supabase credentials are needed for local mode.

```sh
npm ci
npm run web
```

Open the web address printed by Expo. For native development use `npm start`
with an Expo-compatible development environment. Native device execution has
not been verified in this change.

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm run check:secrets
npm run test:security
# Local Supabase credentials required (see docs/BACKEND.md):
npm run test:backend
```

Browser tests serve the exported build on port 8094 and block external requests.
They use isolated test data. On macOS installed Google Chrome is used; otherwise
Playwright Chromium is used. `PLAYWRIGHT_CHANNEL` can override this choice.
Security tests require `initdb`, `pg_ctl`, and `psql` on PATH. They create and
destroy a temporary PostgreSQL cluster, accept no database URL, and never
connect to an existing database.

## Manual review

Use a fresh browser profile to avoid changing existing local records.

1. Add an expense using only an amount; verify English labels, USD, date and
   local-save notice. Reload, edit, then delete it with confirmation.
2. Enter blank, negative, nonnumeric amounts and an impossible date. Check errors
   and confirm no record is saved. Double-click Save: only one record is created.
3. Try Fuel total entry and calculation by gallons, including optional DEF.
4. Add a trip with manually typed US cities, gross pay and mileage. Add, edit and
   delete its expenses. Check history search, dates and selected-trip totals.
5. Export a trip statement. On web select Save as PDF in the browser print dialog.
   The statement identifies standalone expenses and estimated fixed allocations.
6. Review at 390px and 1440px widths, light and dark themes. Check Profile local
   status. Test offline without losing locally saved data.

## Optional Supabase

Copy `.env.example` to `.env` and supply only a public URL and anon/publishable
key for a **separate test project**. Never put service_role, secret keys or a
database password in Expo variables. See [security notes](docs/SECURITY.md)
before applying any SQL. The configured project's initial ledger schema was
applied on 2026-10-20; see [repair details](docs/SUPABASE_REPAIR.md).

## Financial rules and backend

Income is explicitly classified as carrier revenue, driver earnings, or unresolved
legacy data. Company/Lease pay uses separately entered payable miles or an
explicit percentage of carrier revenue. New trips snapshot pay terms. Original
legacy amounts are preserved; missing income is shown as incomplete.

Fixed rates have effective dates. Monthly estimates allocate by actual calendar
month; undated legacy rates are disclosed and excluded. Actual matched payments
replace the corresponding weekly estimate. Fuel/DEF receipts count once.
Weekly worked-day counts prorate fixed estimates. Weeks marked as not worked
carry fixed estimates and logged expenses into the next worked week; rate
changes apply prospectively and do not rewrite past trips.
Company business expenses do not automatically reduce driver earnings. Tax
reserves are user estimates. See the complete [financial contract](docs/BACKEND.md).

Private receipt upload/view/delete, recovery completion, account JSON export,
authenticated deletion and server-controlled entitlements are implemented for test
configuration. They have **not** been verified against real Supabase HTTP or
native devices. No payment provider is selected; billing returns unavailable,
with a target price of $6.99/month. Reading/export remains accessible.

Do not apply migrations to the working project. Follow the migration preflight,
separate test setup, environment and backup instructions in
[BACKEND.md](docs/BACKEND.md). `npm run test:backend` requires **local disposable
Supabase**, refuses non-local URLs and never reads the working `.env`.

See [verification results](docs/VERIFICATION.md) and [Codex Cloud setup](docs/CLOUD_SETUP.md).

The test site's [Feedback form](docs/FEEDBACK.md) is one message field and a Send
button. Testers need no code or login. The owner-only server connection delivers
messages to the private development queue; until connected, sending reports an
error and keeps the message. Local expense mode needs no changes.
