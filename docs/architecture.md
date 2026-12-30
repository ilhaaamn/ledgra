# Where Ledgra reads and writes money

Start with the [domain model](domain-model.md) for ownership and the [workflow guide](workflows.md) for a specific save. The fastest way to investigate a missing expense is to identify the household, check which write ran and follow the row back to Activity.

## Current application

Next.js pages load data through [server queries](../src/modules/). Client dialogs collect input and call server actions. The [Supabase server client](../src/lib/supabase/server.ts) carries the session. PostgreSQL enforces [household membership and wallet access](../supabase/migrations/20261228000000_household_permissions.sql) and [ledger units](../supabase/migrations/20261227000000_ledger_units.sql). A selection in the UI alone cannot grant access.

| Entry point | Scope read | Destination for new records |
| --- | --- | --- |
| [Global Activity](../src/app/%28app%29/transactions/page.tsx) | `getRecentTransactions(100, undefined, { kind: "all" })` across accessible households | Choose a destination when more than one verified household is available. Filtering Activity does not select a destination. |
| [Household Activity](../src/app/%28app%29/%5BhouseholdId%5D/transactions/page.tsx) | `getRecentTransactions(100, undefined, { kind: "household", householdId })` for the route household | The route sets the dialog default. If you change households, look for the row in the destination household or global Activity. |
| [Receipts](../src/modules/receipts/ui/receipts-view.tsx) | All accessible ledgers or the selected household | Upload uses the selected household. Review uses each receipt’s own household. |
| [Chat](../src/modules/assistant/ui/chat-panel.tsx) | Route household, sole ledger or explicit choice | Changing households starts a separate conversation and clears pending confirmation. |

Activity orders dated entries by `occurred_at` descending and excludes rows with no currency. The limit applies before [client filtering](../src/modules/ledger/ui/activity-filters.tsx). An old entry can fall outside the list. Check the household and date before inferring that a save failed. Each row keeps its own currency. See [financial rules](financial-rules.md) for reporting zones and amounts.

## Which write succeeded?

- Manual entry and confirmed chat call the [server action](../src/app/%28app%29/transactions/actions.ts), which delegates to the [ledger service](../src/modules/ledger/index.ts) for [one transaction insert](../src/modules/ledger/queries.ts). Chat can fail to acknowledge a successful save.
- Receipt images live in Storage. The [processor](../supabase/functions/process-receipt/index.ts) writes extraction results to the receipt. [Approval](../src/app/%28app%29/receipts/actions.ts) uses [one database transaction](receipt-approval.md) for the expenses, approval record and receipt status.
- Debt actions call [database functions](../supabase/migrations/20261229000000_atomic_debt_payments.sql) that change the expense, payment history and remaining balance together. A request ID protects a matching payment retry.

Path revalidation asks pages to refresh. To verify the outcome, follow the [four walkthroughs](workflows.md) to the persisted data each page reads.

## Start in the owning module

Each workflow below has a `ui/` and a `tests/` directory beside its rules or queries. Next.js pages resolve routes. Server actions keep session checks, save order and path revalidation. Follow the action import in a dialog to see which module receives the authenticated client. The [top-level tests](../tests/) preserve the Node discovery command, provide the shared loader and run the disposable financial services.

| Workflow and UI | Validation | Persistence or next reader | Tests |
| --- | --- | --- | --- |
| [Household switcher](../src/modules/households/ui/household-switcher.tsx) | [Scope](../src/modules/households/scope.ts) selects a default destination only for a sole ledger | [Membership queries](../src/modules/households/queries.ts) resolve access | [Empty and denied selections](../src/modules/households/tests/financial-scope.test.mjs) |
| [Activity](../src/modules/ledger/ui/activity-screen.tsx) and [manual entry](../src/modules/ledger/ui/transaction-dialog.tsx) | [Posting rules](../src/modules/ledger/rules.ts) | [Ledger service](../src/modules/ledger/index.ts) calls the [insert and reader](../src/modules/ledger/queries.ts) | [Screen](../src/modules/ledger/tests/activity-screen.test.mjs) and [manual saves](../src/modules/ledger/tests/manual-transaction.test.mjs) |
| [Chat confirmation](../src/modules/assistant/ui/transaction-confirmation-card.tsx) | [Proposal schema](../src/modules/assistant/proposal.ts) supplies the [AI tool](../src/modules/assistant/tools.ts) | Only confirmation or an explicit editor save calls the [manual action](../src/app/%28app%29/transactions/actions.ts). The assistant owns no financial writer. | [Proposal checks](../src/modules/assistant/tests/proposal.test.mjs) and [simulated chat](../src/modules/assistant/tests/chat.mjs) |
| [Receipt review](../src/modules/receipts/ui/receipt-approval-form.tsx) | [Allocation rules](../src/modules/receipts/rules.ts) use ledger amounts and dates | [Receipt queries](../src/modules/receipts/queries.ts) fetch the household receipt. The [action](../src/app/%28app%29/receipts/actions.ts) submits one ledger approval RPC. | [Allocation checks](../src/modules/receipts/tests/rules.test.mjs) and [replay](../src/modules/receipts/tests/receipts.mjs) |
| [Debts](../src/modules/debts/ui/debts-screen.tsx) | [Debt form](../src/modules/debts/rules.ts) | [Debt queries](../src/modules/debts/queries.ts) save the plan. [Payment actions](../src/app/%28app%29/debts/actions.ts) use the ledger RPC. | [Form](../src/modules/debts/tests/rules.test.mjs) and [payments](../src/modules/debts/tests/payments.mjs) |
| [Wallets](../src/modules/wallets/ui/wallets-screen.tsx) | [Wallet form](../src/modules/wallets/rules.ts) shares the [day parser](../src/lib/dates.ts) with debts | [Wallet queries](../src/modules/wallets/queries.ts) save settings and derive balances | [Card limits](../src/modules/wallets/tests/rules.test.mjs) and [balance fixtures](../tests/financial/fixtures.mjs) |

[Envelope screens](../src/components/envelopes/) still use [budgeting queries](../src/modules/budgeting/queries.ts). [Dashboard charts](../src/components/dashboard/) use [reporting queries](../src/modules/reporting/queries.ts). Both retain their existing feature directories.

```mermaid
flowchart LR
  UI[Feature UI] --> Controls[Shared UI]
  UI --> Actions[Server actions]
  Actions --> Queries[Authenticated queries and RPCs]
  Queries --> DB[Supabase]
  Actions --> Rules[Domain rules]
  Rules --> Values[Shared money and dates]
  Tools[AI tools] --> Proposal[Proposal validation]
  Proposal --> Values
  Upload[Receipt uploader] --> Storage[Storage]
```

Keep [shared controls](../src/components/ui/) independent of feature workflows. Pure rules may use value types, [money](../src/lib/money.ts), dates and validation libraries. Keep session checks, storage calls and AI requests with their adapters. [Boundary tests](../tests/shared-boundaries.test.mjs) load the rules with only their expected runtime dependencies.
