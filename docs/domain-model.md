# Ledgra domain model

A **user** signs in and owns wallets. A **household** groups financial records under one currency and reporting time zone. A **membership** links a user to a household. A user can belong to several households.

## Who can use a wallet today?

A **wallet** represents a funding source, such as cash or a credit card. Its owner controls its settings and shares. Sharing lets other members post against it while ownership stays with the user.

```text
Mira (user) ──owns──► Cash (wallet)
     │                    │
     │ membership         │ optional share (household_wallets)
     ▼                    ▼
    Home (household) ◄──membership── Sam (user)
     │
     └── transactions, envelopes, receipts and debts
```

For a transaction in Home, Sam must be a signed-in member. Sam can omit the wallet, use Sam’s own wallet without sharing it or use Mira’s Cash while she belongs to Home and shares it there. Any selected wallet must be active and match Home’s currency. Sharing Cash only with another household gives Sam no right to use it in Home, even if both users belong to both households.

If Mira withdraws the share or leaves Home, the old transactions stay in Home. Sam can still see those household entries without being able to use Cash there. The transaction can retain a private wallet ID without granting readers access to the wallet record or its balance. If a stale selection fails, refresh the choices and correct the entry. If confirmation is lost, check Home’s Activity for the amount, date and merchant before submitting again. An ordinary expense can be duplicated. If access changed while a payment was in flight, reconcile the entry with the household before starting a new payment.

See the [read policies](../supabase/migrations/20260619000000_households.sql), [posting and sharing checks](../supabase/migrations/20261228000000_household_permissions.sql) and [permission examples](../tests/financial/fixtures.mjs).

## What the household records today

| Term | Meaning |
| --- | --- |
| Transaction | An income or expense entry with an author, household, amount and occurrence time. Wallet and envelope links are optional. |
| Envelope | A household spending category with a monthly limit. Assigning an expense consumes budget without moving money a second time. |
| Budget period | The time window used to count spending, normally a calendar month in the household’s reporting zone. |
| Receipt | Purchase evidence and extracted details for review. A pending receipt alone contributes no spending. Approval can create an expense. |
| Debt | An obligation with an outstanding amount. A linked wallet can identify the credit account carrying it. |
| Payment | A reduction of a debt recorded with a linked expense. The wallet funding the payment can differ from the debt’s wallet. |
| Report | A summary calculated from visible entries for a selected scope and period, such as income, expenses and net flow. |

Follow the [financial rules](financial-rules.md) to calculate the effect of one entry. Compare the [active types](../src/lib/supabase/types.ts) and [receipt approval](../src/app/%28app%29/receipts/actions.ts).

## Proposed concepts

- A **transfer** would move money between two authorized wallets without counting either side as income or spending. The current transaction types are income and expense. Linked transfer posting and reversal remain open in [Task 5.2](../IMPLEMENTATION-ROADMAP.md#phase-5--complete-everyday-money-management).
- A **savings goal** would track progress toward a target by a deadline. Whether contributions earmark funds or move them between wallets is undecided in [Task 6.5](../IMPLEMENTATION-ROADMAP.md#phase-6--add-planning-and-shared-finance-tools).
