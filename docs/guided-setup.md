# Guided setup and household creation

The global Dashboard offers setup. Settings reopens it after dismissal or completion. The same offer works for existing accounts and new signups. The app never infers a user's intentions from an empty ledger. Signup already creates a personal household. Explicitly select a household, enter an invitation code or request an additional household. Review each household's fixed currency and timezone separately from the profile defaults for new households. Cash wallets use the profile currency and stay private. Optional expense entry uses the existing manual dialog.

## Progress and interruptions

[Setup](../src/modules/setup/checklist.tsx) keeps the step, skips, selected household ID and status under a versioned account key in local storage. In-flight household and wallet creation use separate account-scoped UUIDs. No drafts, money, invitation codes or credentials are saved in these keys. Switching browsers, private sessions or clearing site data can lose checkpoints and request IDs. Check existing resources before starting another request. Without reliable storage and browser locking, avoid new household or wallet writes. Dismissal does not undo saved records.

The server checks membership again. A missing selection never falls back to the first household. Re-enter an invitation after an interrupted join only after checking current memberships. If an expense or envelope response is uncertain, inspect Activity or Envelopes before retrying. These writes have no new replay guarantee.

## Database boundary

[Migration](../supabase/migrations/20261231000000_atomic_household_creation.sql) SHA-256
`a9589eb71d3138d9ea2b9f8fc21d299219939f9f9fa020d8f2bc4f088f8e9cd7`.

The creation page, switcher and guide use the [same submission helper](../src/modules/households/ui/submit-household.ts) and [server action](../src/app/%28app%29/households/actions.ts). The authenticated create_household_once function derives the actor from auth.uid(). It serializes each actor and request UUID in a transaction. It inserts the household, initial membership and private receipt together. For a new setup request, the function locks and checks the displayed profile defaults before the existing trigger fixes ledger units. A stale preview requires confirmation of the refreshed defaults. Replay resolves before this check. The private receipt retains the original name and resulting ID for the account lifetime, including after household deletion. No legacy rows are repaired or backfilled. No existing policies change.

A null name checks status without creating. A matching request resolves only with current creator membership. A changed name conflicts. A departed creator or deleted household yields unavailable, with no recreation or access restoration. A missing request can be retried with the same UUID. A failed read cannot prove absence. The caller must explicitly select a previously completed household after an interrupted submission. Wallet creation checks an existing primary key against the signed-in owner and currency. If the recovered wallet uses another currency, setup acknowledges it without a write and requires a new explicit submission for a separate wallet. Wallet deletion has no durable replay history.

## Operator cutover • separate production approval required

1. Require a verified isolated restore, separate receipt object backup and reconciliation of writes since backup. Confirm this migration version is absent. Stop on a previously installed variant. Inventory grants including inherited and column privileges, trusted signup and RPC owners, and all writers including stale deployments. Require a known clean baseline of creation requests, household IDs, creator memberships, departures, deletions and ledger totals. Resolve historical exceptions before scheduling. Never restore a departed creator.
2. Rehearse on disposable data. With separate authorization use a short lock and statement timeout and run the migration intact. Its single DO statement fences direct INSERT for service_role and authenticated and closes API execution. Failure including lock contention rolls back the entire statement and means the pause is **unproven**. Stop. Verify committed privileges across all API roles, including anon. Unexpected grants require separate review. Signup still uses its trusted trigger. Old direct creates fail even through previous aliases.
3. Keep membership writes available. Trace every admitted invocation and database transaction, including queued retries and prepared work, through the maximum retry lifetime. Require terminal outcomes and two reconciled snapshots against the baseline and intervening events. Unknown telemetry, unexplained late commits, missing creators or empty households block release. A table lock cannot cover two REST calls. Never retry a legacy insert or infer membership.
4. Refresh the PostgREST schema cache. Verify the reviewed app while closed, including signup, invitation and posting. After confirmed drain and operator signoff run [release](../supabase/operations/release-household-creation.sql) separately. It briefly locks both tables and rejects **any** missing creator, even a legitimate historical departure. Such cases need separate review before proceeding. Verify only authenticated RPC access, one row and membership per replayed request and continued legacy denial.
5. For rollback run [pause](../supabase/operations/pause-household-creation.sql), verify effective closure and drain admitted calls again. Preserve committed households, memberships, private replay history and subsequent postings. Keep direct inserts fenced indefinitely. Recheck all roles before reconnecting any restored database, especially a pre-fence backup. Correct forward before reopening.

Release SHA-256 `347454a0f52a77efd9667263e1c1ecef114953fc555a9f0f544dffae552e169a`

Pause SHA-256 `432a4bc852972305a6b635153217955b479d327eeb565ecf606bd8fdba7f6a35`
