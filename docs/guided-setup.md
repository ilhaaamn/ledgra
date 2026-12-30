# Guided setup and household creation

The global Dashboard offers setup. Settings reopens it after dismissal or completion. The same offer works for existing accounts and new signups. The app never infers a user's intentions from an empty ledger. Signup already creates a personal household. Explicitly select a household, enter an invitation code or request an additional household. Review each household's fixed currency and timezone separately from the profile defaults for new households. Cash wallets use the profile currency and stay private. Optional expense entry uses the existing manual dialog.

## Progress and interruptions

[Setup](../src/modules/setup/checklist.tsx) keeps the step, skips, selected household ID and status under a versioned account key in local storage. In-flight household and wallet creation use separate account-scoped UUIDs. No drafts, money, invitation codes or credentials are saved in these keys. Switching browsers, private sessions or clearing site data can lose checkpoints and request IDs. Check existing resources before starting another request. Without reliable storage and browser locking, avoid new household or wallet writes. Dismissal does not undo saved records.

The server checks membership again. A missing selection never falls back to the first household. Re-enter an invitation after an interrupted join only after checking current memberships. If an expense or envelope response is uncertain, inspect Activity or Envelopes before retrying. These writes have no new replay guarantee.

## Database boundary

[Migration](../supabase/migrations/20261231000000_atomic_household_creation.sql) SHA-256
`fa5d1f7dd370e9e528eddde95d91942172a661ce45c34d7538a7585af0022989`.

The creation page, switcher and guide use the [same submission helper](../src/modules/households/ui/submit-household.ts) and [server action](../src/app/%28app%29/households/actions.ts). The authenticated create_household_once function derives the actor from auth.uid(). It serializes each actor and request UUID in a transaction. It inserts the household, initial membership and private receipt together. For a new setup request, the function locks and checks the displayed profile defaults before the existing trigger fixes ledger units. A stale preview requires confirmation of the refreshed defaults. Replay resolves before this check. The private receipt retains the original name and resulting ID for the account lifetime, including after household deletion. No legacy rows are repaired or backfilled. No existing policies change.

A null name checks status without creating. A matching request resolves only with current creator membership. A changed name conflicts. A departed creator or deleted household yields unavailable, with no recreation or access restoration. A missing request can be retried with the same UUID. A failed read cannot prove absence. The caller must explicitly select a previously completed household after an interrupted submission. Wallet creation checks an existing primary key against the signed-in owner and currency. If the recovered wallet uses another currency, setup acknowledges it without a write and requires a new explicit submission for a separate wallet. Wallet deletion has no durable replay history.

## Separately approved rollout

1. Back up the database and verify restoration in isolation. Check the private schema, extensions.gen_random_bytes, auth.uid(), ledger triggers and earlier migrations. Record unmatched historical memberships for separate review. Leave them unchanged.
2. Rehearse on disposable data. Run the [financial tests](testing.md) twice, including a rejected initial membership, simultaneous requests, replay after departure and deletion, and normal signup and invitation. Check the new private table has no client grants, the function is owned by a trusted migration role, and authenticated callers can execute it.
3. Pause household creation and drain old application instances. Apply the additive migration before releasing the new application. Refresh PostgREST's schema cache and check the active RPC type. Older clients still use two writes and cannot provide atomicity. Release all callers together, validate a test creation and replay, then resume creation. Invitation redemption still needs the trusted server client.
4. For rollback, pause creation, drain new calls and roll back the application while keeping creation paused. Retain committed households, memberships and replay history. Correct forward and validate before reopening. Do not delete receipts or revert live data to a backup without separately reconciling subsequent writes.
