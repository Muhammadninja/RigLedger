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
   saved notice. Reload, edit, then delete it with confirmation.
2. Enter blank, negative, nonnumeric amounts and an impossible date. Check errors
   and confirm no record is saved. Double-click Save: only one record is created.
3. Try Fuel total entry and calculation by gallons, including optional DEF.
4. Add a trip with manually typed US cities, gross pay and mileage. Add, edit and
   delete its expenses. Check history search, dates and selected-trip totals.
5. Export a trip statement. On web select Save as PDF in the browser print dialog.
   The statement explicitly excludes standalone expenses and fixed overhead.
6. Review at 390px and 1440px widths, light and dark themes. Check Profile local
   status. Test offline without losing locally saved data.

## Optional Supabase

Copy `.env.example` to `.env` and supply only a public URL and anon/publishable
key for a **separate test project**. Never put service_role, secret keys or a
database password in Expo variables. See [security notes](docs/SECURITY.md)
before applying any SQL. The configured project's initial ledger schema was
applied on 2026-10-20; see [repair details](docs/SUPABASE_REPAIR.md).

## Limits and assumptions

- Monthly fixed overhead is approximated as monthly amount / 4.33 per week.
  Selected-trip overhead is prorated by inclusive calendar days. Tax is an
  estimate, not a tax filing calculation. These business rules need owner review.
- Expenses survive week rollover. Signed-in accounts sync trips, standalone
  expenses, driver setup and personal details to Supabase. Existing local-mode
  records can be backed up from Profile without clearing their source.
  Device storage keeps a bounded cache of confirmed cloud records and retains
  pending edits. See [backend and recovery details](docs/BACKEND.md).
- Weekly statements include trip expenses, standalone expenses and fixed costs.
  An explicit work-week assignment preserves the actual trip/receipt date.
- Receipt upload/view and production billing are not implemented. Payment UI
  explicitly reports unavailable; history and exports are accessible locally.
- Cloud Auth, password recovery completion, sync and native printing need a
  separate Supabase/native environment for end-to-end verification.

See [verification results](docs/VERIFICATION.md) and [Codex Cloud setup](docs/CLOUD_SETUP.md).

The test site's [Feedback form](docs/FEEDBACK.md) is one message field and a Send
button. Testers need no code or login. The owner-only server connection delivers
messages to the private development queue; until connected, sending reports an
error and keeps the message. Local expense mode needs no changes.
