# Verification — 2026-10-26

No production database, real user record, live payment, paid resource or public
application deployment was changed. `.env` contents were not printed. No
`AGENTS.md` existed in the project or checked parents. README, backend/security
notes, all existing migrations and application financial/sync/auth paths were
read before changes.

## Confirmed defects and fixes

| Confirmed current behavior | Implemented correction |
| --- | --- |
| Lease driver zeroed truck lease and hid compensation fields | Weekly and mileage lease charges included; actual matched payments replace accrual |
| Earnings summed unclassified `grossPay` | Explicit carrier/driver/unknown meaning; original values retained; shared compensation model |
| Current rates rewrote prior overhead | Effective-dated fixed snapshots; trip compensation snapshots; explicit backdating |
| Fixed DEF duplicated actual purchases | Consumable budgets excluded; one combined receipt total; expense IDs deduplicated |
| Monthly costs used `/4.33` | Allocation over actual calendar month |
| Historical dashboard hid standalone records | Selected-week list supports edit/delete, with actual date separate from assignment |
| Gross repeated as main KPI | Driver result/profit, scope notes, incomplete income and payable-mile labels |
| History/export used their own gross sums | Shared income/period analysis, explicit partial data and report scopes |
| Premium flag persisted on device | Server-owned entitlement table; local grants ignored; data export remains accessible |
| Recovery completion/receipt/account lifecycle absent | Implemented flows and server handlers; real service verification remains blocked |
| Double click could hit underlying Driver Setup after save | Disabled modal retained through double-tap interval before navigation |

Examples in tests: Company $0.60 × 1,000 payable miles = $600 (even with 1,200 total
miles); 25% of $2,000 carrier revenue = $500; Company business fuel is not a driver
deduction; $20 explicit driver deduction produces $580. Lease $650/week previously
became $0, now $650, or one $650 actual payment replacing that estimate. Changing a
later rate leaves earlier results unchanged. A $100 diesel + $20 DEF receipt is
$120 once, including when duplicated by ID across collections. Missing or
unresolved income is marked incomplete and the original amount is preserved.

## Executed checks

| Command | Actual final result |
| --- | --- |
| `npm test` | 49 passed, 0 failed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, 0 warnings |
| `npm run build -- --clear` | Web production export passed with fake public test configuration |
| `npm run check:secrets` | Passed for source/history/exported client pattern scan |
| `npm run test:e2e` | 40 passed, mobile 390×844 and desktop 1440×1000 Chrome |
| `npm run test:security` | Passed on disposable local PostgreSQL |
| `npm run test:backend` | Blocked / nonzero exit: local Supabase and test keys missing |
| Clean `npm ci` audit | 13 warnings: 6 high, 7 moderate; no forced update retained |
| `git diff --check` | Passed |

Real backend HTTP verification is **blocked**, not passed.

- Unit/store/service/server tests cover financial models, known/missing income,
  historical rates, actual-versus-estimated costs, cents, report totals, revision
  conflicts, retries, account separation, cache retention, failed reads, file
  validation, immutable receipt retries, account deletion and sandbox billing.
- TypeScript and ESLint are run against application and tests.
- Web production export and secret-pattern scan use fake public configuration.
  Browser tests block all external requests; Auth/REST responses are fixtures.
- Temporary PostgreSQL migration/RLS tests pass with two SQL users and anonymous
  role. They include entitlement write denial, event deduplication/out-of-order
  handling and client hard-delete denial. Sandbox shared-memory restrictions
  required running the isolated cluster with permission outside the sandbox.
- `npm run test:backend` was invoked without local credentials and correctly failed
  as blocked. Docker and Supabase CLI are not installed; no designated disposable
  test credentials were supplied. It made no Auth/API/Storage request.

## Dependency audit

Fresh npm audit and a clean install report **13 vulnerabilities: 6 high,
7 moderate, 0 critical**, rather than the historical 39. A compatible audit-fix
experiment pulled conflicting optional Expo 58 peers; it was rejected and the
original lock graph restored. Only the explicit, already locked Expo FileSystem
SDK 55 dependency was added. No forced framework update was retained.

Remaining paths: Expo CLI/code-signing (`node-forge`, `zod`), native build asset
inspection (`image-size`), tunnel/build tools (`uuid`, xcode), and Expo Router
query decoding (`decode-uri-component` via query-string). CLI vulnerabilities are
primarily development/build inputs, not the receipt upload implementation.
Router decoding can affect web navigation and remains a pilot concern; no claim
of non-exploitability is made. Do not expose development servers or process
untrusted build assets. Patched compatible framework/tool versions and regression
validation are still required. npm's proposed forced Expo downgrade/router major
upgrade is not accepted as a safe fix.

## Real-service and device blockers

Not executed: actual Supabase signup/email confirmation/login/logout/recovery,
JWT/HTTP authorization for two users and anonymous callers, real private Storage
links/upload/delete, expired sessions, real network interruption/two devices,
server account deletion, restore from backup, native camera/gallery/share/print,
and App Store/Play purchase restoration. SQL fixtures/mocks/JS exports do not
prove any of these. Native account API deployment and redirect allowlists are
also unconfigured.

The localhost-only HTTP runner is reproducible with `npm run test:backend` and
`RIGLEDGER_TEST_URL`/`RIGLEDGER_TEST_ANON_KEY`; it refuses remote URLs and never
loads the working `.env`. It tests real signup/session issuance, owner and foreign
CRUD attempts, Storage, entitlement forgery denial, revision conflicts, refresh,
logout and reset-email request. Completing recovery from local mail, interruption,
account endpoint and phone flows still requires manual/device verification.

## Short iPhone / Android checklist (not executed)

1. Install a private development build on each platform; use disposable accounts.
   Confirm keyboard scrolling, back navigation, safe areas and light/dark themes.
2. Add a fuel total, expand optional gallons/DEF, switch methods and verify preserved
   input and one receipt total. Save twice quickly, reopen, edit and reload.
3. Pick Today/Yesterday/calendar date, change device timezone, and confirm the same
   calendar date. Assign a past work week; find, edit and delete it there.
4. Enter Company payable miles and percentage examples; compare Dashboard, Selected
   Trips scope, History and PDF/JSON export. Check missing income and unknown rates.
5. Use camera/gallery; deny then allow permission. Upload offline, restart, retry,
   view an expiring private link, delete the file while preserving the expense.
6. Make edits offline, restart, reconnect. Use a second device to create conflicts,
   soft-delete and retry interrupted writes. Check no duplicate/mixed accounts.
   Switch users with pending edits, then return to the first account.
7. Register/confirm/login/logout, refresh/expire session, request and complete password
   recovery through native links. Attempt foreign CRUD and file access through API.
8. Export all data, expire/cancel entitlement and export again. With disposable data,
   run account deletion, interrupt/retry cleanup, verify Auth/ledger/files and local
   caches are removed. Review other offline devices separately.

## Pilot decision

Local ledger behavior is suitable for further isolated review. A connected closed
pilot is **not approved as verified** until real Supabase/Auth/Storage/lifecycle,
phone tests and dependency remediation are completed. Payment distribution/provider
selection remains explicit; target $6.99/month, no live billing enabled. Review the
whole-week replacement rule for partial actual payments and the treatment of
legacy ambiguous records with the business owner before relying on past results.

## Screenshots from the final browser run

All contain isolated fixture data, no real account. Images were visually inspected.

- [Mobile compensation](screenshots/2026-10-26-mobile-compensation.png)
- [Selected Trips scope](screenshots/2026-10-26-mobile-selected-trips.png)
- [Historical expense editing result](screenshots/2026-10-26-mobile-historical-expenses.png)
- [Expense form and calendar controls](screenshots/2026-10-26-mobile-expense-form.png)
- [Dark dashboard](screenshots/2026-10-26-mobile-dark-dashboard.png)
- [Desktop compensation](screenshots/2026-10-26-desktop-compensation.png)
- [Exported statement](screenshots/2026-10-26-desktop-report.png)
