# Commit related financial changes together

**Accepted** for debt payments, reversals and receipt approval.

- [record_debt_payment](../../supabase/migrations/20261229000000_atomic_debt_payments.sql) commits the expense, debt change and request record together. A matching active retry returns the original ID. `reverse_debt_payment` restores the debt and removes the expense once. The retained request prevents replay of a reversed payment. See [payment tests](../../src/modules/debts/tests/payments.mjs).
- [approve_receipt](../../supabase/migrations/20261230000000_atomic_receipt_approval.sql) locks the receipt and commits all splits, approval identity and status together. A failed split leaves the receipt reviewable. A matching authorized retry returns the original IDs. A changed request conflicts. See [receipt tests](../../src/modules/receipts/tests/receipts.mjs).

Separate calls could leave expenses behind after a status failure. A unique expense per receipt would prevent valid splits. After a lost response, check Activity and follow the [payment](../debt-payments.md) or [receipt](../receipt-approval.md) retry instructions.

[Manual and confirmed chat entries](../workflows.md) use a [single insert](../../src/modules/ledger/queries.ts) without those replay guarantees. A missing acknowledgement alone cannot tell you whether to submit again.
