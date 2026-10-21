# Supabase schema repair — 2026-10-20

The configured Supabase project had no tables in its public schema. Confirmed
with both the dashboard and an information_schema query. The app expects
`profiles`, `fixed_expenses`, and `trips`, so cloud reads could not succeed.

Applied the table definitions, index, grants, and owner policies from
`supabase/migrations/202610110001_ledger.sql` through the project SQL editor in
one transaction, followed by a PostgREST schema reload notification. No existing
records were edited. The optional receipts migration was not applied remotely.

Verification:

- The migration and isolation tests passed on disposable local PostgreSQL.
- The remote database reports all three tables, enabled and forced RLS, two
  owner policies per table, authenticated CRUD grants, and no anonymous SELECT.
- Public-key API probes recognize all three tables and reject unauthenticated
  reads with permission denied, as expected.
- Signed-in app sync was not verified: the deployed browser session was in local
  mode. Standalone expenses are still local-only under the existing sync model.

This manual application does not register a Supabase CLI migration-history entry.
Do not blindly replay the initial migration: its CREATE POLICY statements are
not idempotent.
