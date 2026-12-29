# Household and wallet permissions

A posting requires a signed-in member of the destination household. The database checks the author on insert and keeps the author and household fixed on edits. A member can choose no wallet, an active personal wallet or an active wallet shared with that household. The [ledger rules](ledger-policy.md) still apply. Seeing a wallet in another household gives no posting rights here.

Only the wallet owner can change the wallet or its shares. Leaving removes the departing owner’s shares in that household. Existing transactions stay in household history. Members may see the household transaction even when the wallet itself is private. Editing or deleting a wallet-linked transaction or debt requires access to that wallet. A payment also requires access to the wallet linked to the debt.

Envelope, receipt and debt references must belong to the destination. The app filters choices and clears incompatible selections. The database rechecks permission at submission. After rejection, refresh stale choices and correct the entry. Check Activity before retrying an unconfirmed save. See [receipt approval](receipt-approval.md) for concurrency and recovery.

## Upgrade and recovery

1. Back up the database, pause writes and rehearse the [forward migration](../supabase/migrations/20261228000000_household_permissions.sql) on a disposable copy. Compare transaction IDs, amounts, links and timestamps. No transaction backfill is required.
2. Audit existing memberships against invitation records and review existing shares with wallet owners. Earlier policies did not prove owner consent. The query below flags missing memberships and incompatible or unresolved currencies. It cannot establish consent. Resolve unconfirmed links before reopening access, including dormant links that could become active on rejoining. Keep an audit trail and preserve historical postings.
3. Confirm the trusted creation and invitation actions have their server-only credentials and table privileges. Direct membership insertion by ordinary clients stops working. Deploy the migration and updated app together. Existing invite codes remain valid. Leaving does not rotate them.
4. Run the [financial fixtures](../tests/financial/README.md). If the app must roll back, retain database enforcement and pause incompatible writes. For migration failure roll back the migration transaction or restore the snapshot in isolation and reconcile later writes before reopening. Never disable RLS for recovery.

```sql
select hw.household_id, hw.wallet_id
from public.household_wallets hw
join public.wallets w on w.id = hw.wallet_id
join public.households h on h.id = hw.household_id
left join public.household_members m
  on m.household_id = hw.household_id and m.user_id = w.user_id
where m.user_id is null or w.currency_code is null
   or w.currency_code is distinct from h.currency_code;
```
