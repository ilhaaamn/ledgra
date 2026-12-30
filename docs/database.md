# Ledgra database guide

Start with the [local demo](testing.md). It applies the [SQL migrations](../supabase/migrations)
in filename order to an empty PostgreSQL database. Read later migrations before
relying on the initial schema. For example, [households](../supabase/migrations/20260619000000_households.sql)
moves personal records into households and [ledger units](../supabase/migrations/20261227000000_ledger_units.sql)
fixes currency and reporting time zone per household.

For a schema change, add a later timestamped SQL file. Rehearse both a clean
install and an upgrade with representative legacy rows. Compare row counts,
minor units and links, and document backfill and recovery before rollout.
The [ledger rehearsal](ledger-policy.md) shows how to test an upgrade.
Demo reset only discards the demo. It cannot undo a deployed migration.

## Follow a write

1. The [server client](../src/lib/supabase/server.ts) supplies the signed-in
   session. Table grants let a request reach row-level security (RLS).
   Policies use the actor from `auth.uid()` to limit visible and writable rows.
   An unauthorized update can affect zero rows without an error. Read the row
   back as its owner to verify denial.
2. Household membership permits reading household transactions. It does
   not expose every personal wallet. A posting can use an eligible personal
   wallet or a wallet shared with the destination household. Database checks
   also reject an envelope, debt or receipt from another household.
   See [permissions and revocation](household-permissions.md). A service-role
   client bypasses RLS. Keep it server-side and test access with ordinary users.
3. Use the database functions for multi-row writes. [Household creation](guided-setup.md) commits initial membership and a private retry record with the household. [record_debt_payment and
   reverse_debt_payment](../supabase/migrations/20261229000000_atomic_debt_payments.sql)
   update payment history and debt progress together. [approve_receipt](../supabase/migrations/20261230000000_atomic_receipt_approval.sql)
   commits the receipt and its split rows together. Follow the [payment](debt-payments.md)
   and [receipt](receipt-approval.md) retry rules after an uncertain response.
4. Check the next read through [module queries](../src/modules/). A June
   expense of 12345 minor units reduces a BHD wallet by 12.345 and contributes
   to spending in the household's June period.

## Receipt files

The private [receipts bucket](../supabase/migrations/20260615200421_storage.sql)
uses the uploader's user ID as the first folder for select, insert, update
and delete. Access to a household receipt row alone does not grant access to
another member's image. [storage_paths](../supabase/migrations/20260617200000_receipt_storage_paths.sql)
holds the ordered object paths for multiple photos. See the
[receipt workflow](workflows.md) for server processing. To verify Storage
separately, use local Storage and two ordinary users. Check an owner's upload
and download, then denial of the same path to the other user.

## Type changes

The [browser](../src/lib/supabase/client.ts), [server](../src/lib/supabase/server.ts)
and [middleware](../src/lib/supabase/middleware.ts) import
[types.ts](../src/lib/supabase/types.ts). With a full local Supabase stack
running at the intended migration revision, `pnpm db:types` runs the CLI
with `--local` and redirects output to `src/lib/supabase/types.generated.ts`.
That separate file can be truncated even on failure. Preserve local edits,
check command success and compare tables and RPC signatures before updating
the active types. Run `pnpm typecheck` and the [relevant tests](testing.md).
The lightweight demo does not expose a CLI project for type generation.
