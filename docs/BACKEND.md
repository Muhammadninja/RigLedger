# Ledger backend

Supabase Auth identifies each account. PostgreSQL stores `profiles`,
`fixed_expenses`, `driver_details`, `trips` (including attached receipts), and
`standalone_expenses`. Public Expo configuration contains only the project URL
and public key. Every ledger table enables and forces owner-scoped RLS.

## Saving and recovery

Each signed-in edit atomically updates the local record and its durable outbox.
A serial worker uploads changes, including edits made while offline. Writes use
the last known server revision; a concurrent edit raises a reviewable conflict.
A mutation identifier recognizes retries after a lost response. Soft deletes
retain a tombstone so an older device cannot silently recreate a deleted record.
Account-generation guards stop old workers when the account changes.

Cloud reads use owner-filtered keyset pages, including tombstone versions, rather
than relying on Supabase's default row limit. Full history is loaded into memory
for the current session. On disk, each active signed-in account caches up to 100
trips and 100 standalone expenses within a shared 256 KiB payload budget. Only
confirmed cloud copies can be evicted. Unsynced and legacy records are retained.
New edits stop before the serialized device state exceeds the 2 MiB budget;
pre-existing oversized records remain readable and are never discarded.

The root retries on foreground/online events and periodically while active.
Profile provides sync status, retry, and conflict choices. A fresh session using
only partial cached history shows a warning and blocks statement export until
the complete cloud read succeeds.

## Existing tester records

The storage key remains `rigledger-expense-store`. No reset or destructive
storage migration is performed. Previously signed-in accounts enqueue their
legacy unbacked records for upload. Anonymous records stay in local mode until
the driver signs in and chooses **Back up local records to this account** in
Profile. The original local source remains available; it is not silently moved
to whichever account signs in next.

## Weeks and statements

`work_week_start` optionally assigns a trip or standalone expense to a work week
independently of its actual date. Legacy rows fall back to their transaction date.
Driver weeks count from the earliest available start/work record, not ISO week
numbers. History, dashboard totals and weekly statements use the same assignment.
Combined diesel/DEF purchases have one receipt total and separate component
amounts. PostgreSQL validates that the components equal the stored total.

Statements include trip expenses, standalone expenses and itemized fixed costs
once each. Fixed costs use saved current settings prorated over the requested
dates; historical fixed-rate snapshots are not yet implemented. Monthly amounts
use the existing 4.33-week approximation. These are estimates, not tax advice.

## Deployment and verification

`202610210000_work_week.sql` and `202610210001_cloud_ledger.sql` are additive.
They were applied through the configured project's SQL editor. That manual step
does not register CLI migration-history entries. Do not blindly replay policy,
trigger or constraint creation against an already migrated project.

Checks include TypeScript, ESLint, unit/service tests, mobile/desktop browser
flows with mocked HTTP/auth, and disposable PostgreSQL tests for ownership,
receipt validation, version checks and tombstones. Browser fixtures never contact
a real tester account. Live Auth JWT issuance and native printing need separate
signed-in/device verification; do not treat mocked HTTP as that verification.

Theme/language preferences and device image pointers remain local. Profile photo
and receipt file upload, paid subscriptions and password-recovery completion are
separate capabilities and are not represented as working cloud features here.
