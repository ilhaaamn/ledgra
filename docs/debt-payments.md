# Debt payments and reversals

Record a payment from Debts. To correct one, reverse it in Activity and record the corrected amount as a new payment. Ordinary expenses still use normal deletion.

## How a payment works

The client keeps a request ID in the current browser tab until confirmation or a definite rejection of the initial attempt. An invalid retry cannot clear an earlier unconfirmed request. To abandon that request, check Activity and explicitly start a new payment. A lost response means the result is unknown. Check Activity first. Retry unchanged in that tab if needed. A different tab or a new submission after confirmation can create another payment. No automatic retry runs.

The server parses a positive amount using the household currency and converts the selected date in the reporting zone. PostgreSQL serializes payments and reversals on the debt row. It checks the actor, [household and wallet permissions](household-permissions.md) and remaining balance before committing one linked expense, the balance change and the request record together. Matching retries return the same expense ID. Reusing an ID under another account or with different payment details fails. A reversal removes the active expense and restores the balance. The private request record survives to prevent double reversal or replay.

A new plan of 500 entered with 360 remaining starts with one 100 installment completed and 40 credited toward the next. For five installments of 100, paying 40 then 60 completes one installment. Reversing the 40 leaves 60 credited and zero installments complete. Paying the exact outstanding balance completes a shorter final installment. Excess payments fail. A debt with payment history keeps its plan, principal and balance protected from manual edits and deletion. Description changes and archiving remain available.

## Upgrade and recovery

1. Pause payment and reversal writers. Back up the database and compare the debt balances, counters and linked expenses against original records. Resolve inconsistencies separately. Rehearse on a disposable copy with the Task 1.4 schema.
2. Apply the [forward migration](../supabase/migrations/20261229000000_atomic_debt_payments.sql) as postgres and deploy the matching application. Old clients that split these writes will encounter a rejection. Keep the private schema outside the Data API. Preserve the request records across backup and recovery.
3. There is no inferred backfill. At the first new payment the existing balance and completed count become the opening position. A partial opening installment carries forward when principal paid agrees with the stored count. Older expenses have no verified request record. Reversing them requires reconciliation because earlier writes could have applied only one side or capped an overpayment.
4. Compare the original snapshot, verify a new payment and reversal with an ordinary household member, and run the [financial fixtures](../tests/financial/README.md). If migration fails, roll it back before enabling clients. After committed payments, keep the guards and request records, pause incompatible clients and repair forward. Reconcile any subsequent writes before restoring a backup.
