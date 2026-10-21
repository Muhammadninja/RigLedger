# Supabase security verification

The initial schema and additive cloud-ledger migrations were applied to the
configured project. See [backend notes](BACKEND.md) and [initial repair](SUPABASE_REPAIR.md).
No credentials are recorded here.

## Confirmed locally

- `.env` is ignored and not tracked. Source, Git history and exported web bundle
  scans found no recognized service_role/secret keys or database password URLs.
  The scan is a detector, not a proof against every possible secret format.
- Build/start checks reject private keys in public Expo configuration. Runtime
  accepts only anon JWTs or Supabase publishable keys. This is unit tested.
- Cloud writes check returned errors, retain failed operations for retry and scope
  trip deletion to the signed-in user's ID. Local account snapshots are separated.
- SQL migrations enable/force RLS on profiles, fixed_expenses and trips. Owner
  guards are restrictive to protect against permissive legacy policies.
- An optional receipts migration defines a private bucket with both owner and
  user-prefix checks. It prepares security; it does not implement a receipts UI.

`npm run test:security` boots a new temporary PostgreSQL instance with two fixture
users and authenticated/anonymous roles. Positive own-user controls and negative
cross-user read/insert/update/delete checks cover trip expenses, profiles, fixed
expenses and receipt objects. Spoofed ownership, missing JWT claims and anonymous
access are denied, including in the presence of a legacy broad storage policy.

These are SQL fixtures in `auth.users`, not accounts created through Supabase
Auth. The test uses a fixture `auth.uid()` and storage schema. It verifies SQL
authorization behavior, not actual GoTrue JWT issuance or Storage HTTP behavior.

## Not confirmed remotely

Live ledger schema/grants/RLS are inspected separately after migration. Auth
redirect URLs, JWT issuance, bucket privacy, Storage HTTP authorization and signed
URLs remain unverified. SQL files alone do not establish remote configuration.

Docker/Supabase CLI and a designated test Supabase project were unavailable.
Complete HTTP tests must use local Supabase or a separate test project with two
real Auth users: verify each user's own CRUD succeeds, all foreign ownership
attempts fail, and anonymous access returns no private data. Never run these
tests against working user records. Review compatibility with existing deployed
tables and policies before applying migrations; these files assume the documented
schema. Expense sync relies on Supabase Auth JWTs and database RLS, whose deployed
configuration remains open. The separate write-only Feedback endpoint does not
access Supabase, expenses or receipts; its server token is restricted to the
private GitHub issue queue. See FEEDBACK.md for its public submission limits.
