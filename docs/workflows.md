# Follow a transaction to its next reader

Use the [architecture map](architecture.md) to select a household. Each walkthrough ends with a check you can make after reloading. Display examples use the en-US locale. The formatter follows the runtime locale, so decimal separators and currency placement can vary.

```mermaid
flowchart TD
  Chat[Chat proposal] --> Confirm{User confirms?}
  Confirm -->|No| Stop[No write]
  Confirm -->|Yes| Save[Manual save]
  Dialog[Transaction dialog] --> Save
  Save --> Ledger[Ledger validation and insert]
  Review[Receipt review] --> Allocation[Receipt validation and allocation]
  Allocation --> Approval[Atomic approval RPC]
  Ledger --> Activity[Reload Activity]
  Approval --> Activity
```

## Manual expense

1. In the [transaction dialog](../src/modules/ledger/ui/transaction-dialog.tsx), choose a BHD household and an eligible cash wallet. Submit an expense with amount `"12.345"`. The dialog sends the household ID, amount, type and date to [createTransaction](../src/app/%28app%29/transactions/actions.ts).
2. The [ledger service](../src/modules/ledger/index.ts) requires a user and loads the household. Its [posting rules](../src/modules/ledger/rules.ts) check the currency and use [postingInstant](../src/lib/dates.ts) with the household reporting zone. In [money.ts](../src/lib/money.ts), `decimalsFor("BHD")` gives 3 and `parseAmountToMinor("12.345", 3)` gives 12345. The [insert](../src/modules/ledger/queries.ts) into `transactions` stores positive `amount_minor = 12345`, `currency_code = BHD`, `type = expense` and `source = manual`.
3. Reload [Activity](../src/app/%28app%29/transactions/page.tsx). [getRecentTransactions](../src/modules/ledger/queries.ts) returns the row. [signedAmount](../src/modules/ledger/ui/activity-filters.tsx) negates the expense and calls `formatMoney(-12345, "BHD")`, displaying **-BHD 12.345**. [Wallets](../src/app/%28app%29/wallets/page.tsx) calls [getWalletOverview](../src/modules/wallets/queries.ts). With no other changes, the selected wallet has 12.345 BHD less.

**If the save fails.** Excess precision or a nonpositive amount fails before insertion. A rejected insert leaves the dialog available for correction. A transport error, timeout or server error can leave the outcome unknown. Check Activity before resubmitting. The in-flight guard cannot deduplicate a later request.

[Ledger tests](../tests/ledger-rules.test.mjs) cover precision and receipt conversion. [Manual action tests](../tests/manual-transaction.test.mjs) check the insert payload with a test double, rejection and retry. To check the signed display separately, run these from the repository root on Node 22.6+ after setup.

```sh
node --experimental-strip-types --test tests/*.test.mjs
node --experimental-strip-types --input-type=module -e 'import {formatMoney} from "./src/lib/money.ts"; console.log(formatMoney(-12345,"BHD"))'
```

## Receipt processing and approval

1. The [uploader](../src/modules/receipts/ui/receipt-uploader.tsx) puts images in Supabase Storage and passes the paths to [registerReceipt](../src/app/%28app%29/receipts/actions.ts). It inserts a pending receipt with household currency. Upload and registration are separate, so check for a registered receipt after an interruption.
2. The action calls the [Edge Function](../supabase/functions/process-receipt/index.ts) with the receipt ID. Missing invocation configuration skips the call, fetch exceptions are caught and HTTP errors go unchecked. A row can stay pending. The function attempts to mark it processing, reads images, extracts data and saves totals and items as `done`. On failure it attempts to record `error`. [ReceiptsView](../src/modules/receipts/ui/receipts-view.tsx) calls [getPendingReceipts](../src/modules/receipts/queries.ts) and the [card](../src/modules/receipts/ui/receipt-card.tsx) offers review for `done`. Extraction alone posts nothing.
3. The [approval form](../src/modules/receipts/ui/receipt-approval-form.tsx) sends corrections and allocations to [approveReceipt](../src/app/%28app%29/receipts/actions.ts). The action loads the receipt and calls [prepareReceipt](../src/modules/receipts/rules.ts) before posting. It requires a matching household, currency and `done` status for a new posting. Wallet splits must total the receipt. Category and wallet allocations can produce several expenses linked by `receipt_id`. Their amounts should sum to 12345 minor units for a 12.345 BHD total.
4. Reload [Activity](../src/app/%28app%29/transactions/page.tsx) for the expenses and Receipts for the approved card (only the five newest by creation date appear under Recently approved). The [approval RPC](receipt-approval.md) commits the reviewed expenses and status together. A failed split leaves the receipt ready for correction.

**Before retrying.** Check Receipts and Activity. Repeating an identical managed approval returns the original IDs. A changed submission conflicts. Leave legacy receipts with existing links for manual reconciliation and never upload another copy to recover a lost response.

## Debt payment and reversal

1. The [payment dialog](../src/modules/debts/ui/record-payment-dialog.tsx) stores a request ID in session storage per household and debt. [recordDebtPayment](../src/app/%28app%29/debts/actions.ts) calls [record_debt_payment](../supabase/migrations/20261229000000_atomic_debt_payments.sql). The function locks the debt, records private payment history, inserts a linked expense and reduces the remaining balance atomically. Overpayment fails without posting.
2. Compare [Debts](../src/app/%28app%29/debts/page.tsx) via [getDebts](../src/modules/debts/queries.ts) with [Activity](../src/app/%28app%29/transactions/page.tsx). A 12.345 BHD payment against 50.000 BHD leaves 37.655 BHD and one expense. After a lost reply, check both. A same-tab retry with the same ID, actor, debt, amount, wallet and instant returns the existing transaction ID. Changed payment details or a reversed request fail. A new ID represents another request.
3. In Activity, the [delete dialog](../src/modules/ledger/ui/delete-transaction-dialog.tsx) passes both IDs to [deleteTransaction](../src/app/%28app%29/transactions/actions.ts). For a debt payment it invokes [reverse_debt_payment](../supabase/migrations/20261229000000_atomic_debt_payments.sql). The function removes the matching expense, restores the balance and marks the private payment reversed. Reload both pages. With no intervening changes, the expense disappears and 50.000 BHD remains.

**If reversal is repeated**, the function returns without restoring twice. Missing payment history requires reconciliation. See the [payment fixtures](../src/modules/debts/tests/payments.mjs) and [debt guide](debt-payments.md).

## Chat confirmation

1. The [panel](../src/modules/assistant/ui/chat-panel.tsx) sends messages and a household ID to the [chat route](../src/app/api/chat/route.ts). The route checks the household and supplies its currency to [createTransactionTool](../src/modules/assistant/tools.ts). The [proposal schema](../src/modules/assistant/proposal.ts) checks currency and precision without writing. “Spent 12.345 BHD on groceries” can produce a proposal. [Chat messages](../src/modules/assistant/ui/chat-messages.tsx) render a confirmation card. The card offers Edit and Confirm. Closing the editor without submitting leaves the ledger unchanged.
2. Choosing **Confirm** or submitting **Save changes** in the editor calls the [card](../src/modules/assistant/ui/transaction-confirmation-card.tsx), which submits the proposed or edited fields through [createTransaction](../src/app/%28app%29/transactions/actions.ts). The same manual insert and validation apply. If you submit 10.000 BHD through Save changes, check [Activity](../src/app/%28app%29/transactions/page.tsx) via [getRecentTransactions](../src/modules/ledger/queries.ts) for **-BHD 10.000**.
3. A rejected save shows an error without sending a successful tool result. If the save is unconfirmed, check Activity before retrying. If only the tool result fails, the transaction has already saved. Sending another confirmation risks a duplicate.
