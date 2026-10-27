# Backend implementation and test deployment

Updated 2026-10-26. **Not certified for a connected pilot.** No production SQL,
remote writes, live billing, paid resources, or public deployment were performed.
`AGENTS.md` was absent in the workspace and checked parent directories.

## Financial contract

Original `grossPay` is retained. `grossPayMeaning` explicitly identifies carrier
revenue, driver earnings before deductions, or unresolved legacy data. Missing
meaning is unresolved, never silently migrated. Edit a trip to classify its
original amount; the full JSON export always preserves the original.

- Company driver: explicit `payableMiles × perMileAmount`, or carrier revenue ×
  the saved percentage. Business costs are excluded from driver earnings. Only
  expenses explicitly assigned to the driver are deducted.
- Lease driver: the same compensation choices, less applicable expenses and
  estimated overhead, including weekly lease and lease mileage charges.
- Owner operator: explicitly classified carrier revenue less applicable costs.
- Payable miles are entered separately from total/odometer miles. Lease mileage
  uses total miles. No automatic assumption that odometer miles are payable.
- New trips snapshot compensation settings. Changing settings cannot change their
  earnings. Old trips without terms are disclosed; current rates are not applied
  retroactively. Explicit driver-earnings amounts need no inferred pay rate.
- `fixed_expenses.data.rateHistory` stores effective dates and full rate snapshots,
  including driver type. Driver Setup defaults to today; selecting an earlier date
  explicitly recalculates past estimates. Undated legacy settings remain intact
  but are excluded with a warning. No past rate is invented.
- Weekly fixed amounts allocate by seven calendar days. Monthly amounts allocate
  over the actual number of days in each calendar month. Totals round to cents at
  the end of an allocation; independently rounded subperiods can differ by a cent.
- Fuel/DEF budgets are retained as legacy settings, excluded from accruals. A
  combined fuel receipt's total includes its components once. Identical expense
  IDs appearing in trip and standalone collections are counted once.
- Actual Lease/Insurance payments replace truck-lease/cargo-insurance estimates
  for their assigned work week. Other fixed payments require an explicit match.
  This is a replacement of that week's whole estimate, not a partial-payment
  reconciliation. All actual payments still count. Different IDs for duplicate
  human entries cannot be inferred automatically.
- Dashboard, selected-trip analysis, History and statements use the shared model.
  Selected Trips excludes standalone records and includes daily estimated fixed
  allocations across the selected dates; it is not a whole-week result.
- Results are calculated earnings/profit, not bank receipts. Tax reserve is a user
  estimate, not a computed tax obligation. Categories are not automatic deductions.

## Schema and migration procedure

Auth owns profiles, driver details, fixed settings/history, trips and standalone
expenses. Trip expense arrays are part of the trip revision; they are not a second
ledger. `financial_data` adds classification, payable miles, calendar dates and
compensation snapshots without modifying legacy `gross_pay`. Money columns use
numeric(14,2); pay rates retain fractional cents in JSON/profile numeric fields.

Migration `202610260001_financial_backend.sql` adds financial data, category
constraints, week indexes, receipt metadata and server-owned entitlements/events.
New nested expense writes validate positive cent amounts, unique IDs, categories,
receipt component totals and dates. The constraint is NOT VALID for untouched
legacy rows; invalid old JSON is preserved but must be explicitly corrected before
a later update can sync. Export before repairs. It revokes client hard deletes for trips/expenses, preserving tombstones. It was
validated only against disposable PostgreSQL fixtures. **It was not applied to
any Supabase project.**

Before any application:

1. Use local Supabase or a designated disposable project, never the working URL.
2. Inspect `supabase migration list --local` (or `--linked` only after confirming
   the disposable project). Inspect `supabase_migrations.schema_migrations`, table
   columns, constraints, triggers, grants, RLS policies and Storage bucket config.
   The prior project's SQL-editor application did not record CLI history.
3. Back up the target. Match each existing object against migrations 20261011 and
   20261021. Reconcile already-applied versions explicitly; do not replay them.
4. On a fresh local stack apply migrations in filename order. On an existing test
   schema apply only missing migrations after reviewing its differences. The new
   migration assumes the preceding documented schema and is not replay-safe.
5. Run SQL tests and the real HTTP suite below. Validate existing data exports
   before enabling the new client; older schemas reject its new financial column.

No destructive local storage reset is used. Existing keys and account partitions
are preserved. Anonymous records require explicit backup to an authenticated
account. New fields are optional, so loading old records is additive.

## Auth and sync

Signup supports configured email confirmation. Login/logout and persisted refresh
use Supabase Auth. Allowlist `EXPO_PUBLIC_AUTH_REDIRECT_URL`, pointing to
`/(auth)/reset-password` for recovery (the web route is `/reset-password`). The
screen consumes PKCE codes or token-fragment links, clears the web fragment, and
updates the password. Test confirmation and recovery in local mail/native deep
links; code presence does not prove the redirect configuration works.

Signed-in changes persist with an account-specific outbox. Conditional revision
updates detect conflicts; mutation IDs recognize response-loss retries. Soft
deletes prevent stale resurrection. Account-generation guards stop old workers.
Profile exposes retry and explicit device/cloud conflict choices. Failed/partial
multi-table downloads never replace cached history. Keyset pages load full history;
exports are blocked until that read completes. A disk cache may evict only copies
with confirmed server revisions; unknown and pending records remain. Device
budget errors are visible. Sync can be retried on foreground, online, or manually.
The browser HTTP fixture is not a real two-device or Supabase verification.

## Private receipts

Save an expense, reopen Edit, then choose gallery/camera. JPEG/PNG/WebP uploads
(maximum 10 MiB) use a private `receipts` bucket, user-prefixed immutable paths,
owner RLS, metadata with an owned-parent guard and 60-second viewing links.
PDFs are supported by the service/bucket validation; the current picker UI selects
images. Camera/gallery permission and native file behavior require device tests.

Selected upload drafts persist separately per account/expense: native document
storage, web data URLs. A quota failure prevents claiming the draft was saved.
Explicit Upload/retry survives screen reopening; it is not an automatic upload
worker. Expense data survives upload failure. Retrying the same draft uses the
same immutable object path and recognizes duplicate metadata. After success the
draft is removed. Receipt deletion is retryable and does not delete its expense.

Authenticated `/api/account` with `{ "action": "cleanupReceipts" }` scans complete
live ledger history and removes unreferenced files older than 24 hours, including
uploads missing metadata. Any failed history read cancels cleanup. Deploy an
operator-controlled schedule or invoke on demand after verification; no schedule
was activated here. Do not directly delete `storage.objects` SQL rows as file
cleanup. Account deletion includes all user-prefixed files, including orphans.

## Entitlements and payments

`entitlements` is readable by its owner, writable only by the server.
`payment_events` and `apply_entitlement_event` are server-only; processing is
transactional, event IDs deduplicate retries, older events cannot overwrite newer
state. Canceled subscriptions retain access through `valid_until`; expiration is
checked when entitlements load. Local persisted premium flags are ignored.
Ledger reading/export remains available independently of subscription status.
All paid server features must check the same entitlement on the server.

Target price: **USD 6.99/month**. Choose distribution first: App Store/Google Play
requires their purchase/receipt verification and restore lifecycle; direct web
sales need a web provider and its verified customer mapping. The generic sandbox
handler accepts an injected raw-body signature verifier; the public endpoint
returns 503 until a real provider adapter is configured. No payment succeeded or
was simulated. Remaining integration: provider SDK verification, customer-to-user
mapping, sandbox checkout/purchase, renewal/cancel/refund/restore event mapping,
and real sandbox lifecycle tests. Never enable live mode during this verification.

## Account export/deletion and operations

Profile exports complete ledger JSON (including raw legacy financial fields,
fixed-rate history and pending-change count), with a web download/native share.
Cloud history must load first. Native sharing needs a device check.

Delete requires a signed-in JWT, explicit `DELETE MY ACCOUNT`, and no pending
outbox. The server derives owner ID from Auth, ignores supplied owners, cleans
files in pages and only then deletes Auth (cascading owned rows). Interrupted
cleanup returns failure and can be retried. Only after server success does the
client remove that account's ledger cache/drafts and sign out. Anonymous/other
account caches remain. Test only disposable accounts. Copies on other offline
devices cannot be remotely erased; reconnect/sign out or clear those devices.

Server environment: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`. The privileged key stays server-only. Public Expo
variables are listed in `.env.example`; native account requests also need
`EXPO_PUBLIC_API_URL`. No server endpoint was deployed. API errors are generic;
do not log tokens, request bodies, receipts or email addresses.

Before production setup: private deployment, HTTPS and Auth redirect allowlists,
reviewed migrations, private bucket limits/policies, provider sandbox checks,
secret manager, rate limiting/monitoring and a tested backup policy. Back up
PostgreSQL and Storage objects separately; database backup alone does not contain
receipt bytes. Restore into a new disposable project, reconcile paths/metadata,
compare owner record counts and financial totals, run RLS/HTTP checks, then make
any separate cutover decision. Keep the original backup unchanged. No automatic
rollback drops columns or historical records; prefer additive forward repairs.

## Reproducible verification

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm run test:security
npm run test:e2e
# Requires a running LOCAL Supabase with reviewed migrations and test email setup:
RIGLEDGER_TEST_URL=http://127.0.0.1:54321 \
RIGLEDGER_TEST_ANON_KEY=your-local-public-key npm run test:backend
```

`test:security` creates/destroys a temporary PostgreSQL cluster and cannot target
an existing DB. `test:backend` refuses non-local URLs, never reads `.env`, and uses
real Auth/REST/Storage HTTP when configured. It leaves disposable Auth users for
manual lifecycle/recovery checks. See VERIFICATION.md for actual executed results,
remaining blockers and phone checklist.
