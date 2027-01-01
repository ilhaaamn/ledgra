# Financial rules

Start with the [wallet and household diagram](domain-model.md). The examples below assume the reader can see all the entries described.

## One expense today

Sam spends BHD 12.345 on groceries in Home, using Mira’s shared cash wallet and the Groceries envelope. The transaction stores a positive 12,345 fils. Its expense type determines the direction. BHD has three decimal places and USD has two, so USD 12.34 is 1,234 cents. See [ledger units](ledger-policy.md) and [money conversion](../src/lib/money.ts).

With no other activity, a BHD 100.000 opening balance and a BHD 50.000 monthly limit, the same row affects several views.

| View (BHD) | Before | After |
| --- | ---: | ---: |
| Cash available | 100.000 | 87.655 |
| Household expenses this month | 0.000 | 12.345 |
| Household net income minus expenses | 0.000 | −12.345 |
| Groceries spent | 0.000 | 12.345 |
| Groceries remaining | 50.000 | 37.655 |

Omitting the wallet leaves cash unchanged. Omitting the envelope leaves Groceries unchanged. Either way the expense still counts in the household total. A rejected insert adds nothing.

### How the readers count entries

The [queries](../src/modules/) answer different questions.

- **Wallet availability** uses visible linked income minus expenses across dates and households. For ordinary wallets, add that flow and the signed net of active [wallet transfers](wallet-transfers.md) to the stored opening balance. Readers with different transaction visibility can get different totals.
- **Credit cards** use outstanding = max(0, −flow) + remaining amounts on visible active debts linked to the card. Available credit = max(0, credit limit − outstanding).
- **Envelope spending** sums linked expenses in the selected household and period, optionally filtered by author. The start is inclusive and the end exclusive. In Home’s reporting zone, June 30 at 23:59:59.999 counts in June and July 1 at midnight counts in July. Both affect wallet flow. The [financial fixtures](../tests/financial/fixtures.mjs) exercise this boundary with additional income and expenses.

## Rollover today and under the proposal

The [envelope screen](../src/app/%28app%29/envelopes/page.tsx) shows the saved rollover setting. The current spending query does not carry unused budget into the next month.

Suppose the monthly limit stays at 100 and January spending is 75. That leaves 25 unused.

| Rule | February starts with | After spending 80 |
| --- | ---: | ---: |
| Today, either setting | 100 | 20 |
| Proposed, rollover off | 100 | 20 |
| Proposed, rollover on | 100 + 25 = 125 | 45 |

[Task 5.3](../IMPLEMENTATION-ROADMAP.md#phase-5--complete-everyday-money-management) suggests carrying only positive unused amounts. Overspending, historical edits and changes to the limit still need policy decisions.

## Reversing a debt payment today

In a separate example, a debt has 100 outstanding and a linked envelope. Pay 40 from a cash wallet holding 150. Assume the payment is the only expense in its period.

| State | Debt remaining | Cash available | Envelope and household spending each |
| --- | ---: | ---: | ---: |
| Before payment | 100 | 150 | 0 |
| After payment | 60 | 110 | 40 |
| After reversal in Activity | 100 | 150 | 0 |

The [payment functions](../supabase/migrations/20261229000000_atomic_debt_payments.sql) check access to both the funding wallet and any wallet on the debt. They commit the linked expense, debt change and request record together. Overpayment fails. Reversal removes the expense and restores the debt. It creates no income. The private request record survives so a second reversal cannot restore another 40.

If confirmation is lost, check Activity and retry unchanged in the same tab. A matching active request returns the same expense ID. Replaying a reversed request fails. To correct a payment, reverse it and submit a new one. Ordinary expenses use normal deletion. See [payment recovery](debt-payments.md) and [executable reversal cases](../src/modules/debts/tests/payments.mjs).
