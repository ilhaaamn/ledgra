# Receipt approval and recovery

The [form](../src/modules/receipts/ui/receipt-approval-form.tsx) sends the reviewed total and date. The [action](../src/app/%28app%29/receipts/actions.ts) uses the household currency and timezone, assigns wallet amounts to categories in form order, assigns the remainder to the receipt envelope and combines identical wallet/envelope pairs. No wallet means an expense without a wallet debit. BHD 12.345 is 12345 minor units and USD 12.34 is 1234.

The [migration](../supabase/migrations/20261230000000_atomic_receipt_approval.sql) makes one authenticated RPC responsible for approval. It locks the receipt, checks the actor's membership, currency and destinations, and requires positive integer rows summing to the reviewed total. The reviewer can correct the extracted total. The processor's estimate is not a spending limit. Expense insertion, private approval identity and approved status commit together. Several rows per receipt are legitimate. A unique transaction index on receipt ID would break splits.

After a lost response, reload Receipts and Activity. The same authorized actor can resubmit the same receipt, ordered allocations, corrected total, merchant and instant. The original transaction IDs are returned even if a subsequent authorized Activity edit or deletion changed those expenses. A different request conflicts. Never retry by uploading a replacement or rerunning extraction. A failed split leaves no posting and the receipt stays reviewable. Check permissions again if a wallet or membership changed.

## Upgrade audit

Pause approvals and drain old requests. Save a backup. Before migration, review this read-only inventory with an authorized operator.

```sql
select r.household_id, r.id, r.status, r.currency_code, r.total_minor,
       count(t.id) as linked_rows, sum(t.amount_minor) as linked_minor
from public.receipts r left join public.transactions t on t.receipt_id = r.id
group by r.id
having r.status = 'approved' or count(t.id) > 0;
```

Check original evidence, currencies, dates, wallets and categories. Counts and amounts alone cannot distinguish a split from repeated posting. An approved legacy receipt has no replay record. An unapproved receipt with linked expenses is blocked from approval. Preserve these records for manual reconciliation, including when totals differ. Do not remove links to bypass the check. There is no backfill or automatic repair.

## Coordinated deployment

1. Obtain separate production approval. Schedule brief approval downtime. Confirm migrations through atomic debt payments, the postgres migration owner, RLS and the authenticated grants in the target environment.
2. With approval traffic paused, apply the forward migration transactionally and refresh the PostgREST schema cache. Old clients now fail on the first linked insert. Late processor updates cannot reopen approved receipts. The new client on an old database fails closed when the RPC is missing.
3. Release the matching action and form. Check one authorized split, its replay, Activity and balances in an isolated environment. Resume approval after confirming compatible client versions. Ask stale clients to refresh.
4. If a problem appears, pause approvals again. Keep guards and private history in place while rolling forward or restoring a compatible client. An old client can run with approval unavailable. Once managed approvals exist, removing the migration requires a separate reconciliation decision.

Only for an unused migration with all writers stopped, the following restores the earlier schema. Keep approvals paused because the former two-request protocol can duplicate expenses. Reconcile the deployment tool's migration ledger before reapplying.

```sql
begin;
lock table public.receipts, public.transactions, private.receipt_approvals in access exclusive mode;
do $$ begin
  if exists (select from private.receipt_approvals) then raise exception 'Managed approvals exist'; end if;
end $$;
drop function public.approve_receipt(uuid,uuid,text,bigint,text,timestamptz,jsonb);
drop trigger guard_receipt_write on public.transactions;
drop trigger guard_receipt_write on public.receipts;
drop function private.guard_receipt_write();
drop table private.receipt_approvals;
commit;
```

Run [the financial fixtures](../tests/financial/README.md) before rollout. No real receipt images or AI requests are required.
