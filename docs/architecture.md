# Where Ledgra reads and writes money

Start with the [domain model](domain-model.md) for ownership and the [workflow guide](workflows.md) for a specific save. The fastest way to investigate a missing expense is to identify the household, check which write ran and follow the row back to Activity.

## Current application

Next.js pages load data through [server queries](../src/modules/). Client dialogs collect input and call server actions. The [Supabase server client](../src/lib/supabase/server.ts) carries the session. PostgreSQL enforces [household membership and wallet access](../supabase/migrations/20261228000000_household_permissions.sql) and [ledger units](../supabase/migrations/20261227000000_ledger_units.sql). A selection in the UI alone cannot grant access.

| Entry point | Scope read | Destination for new records |
| --- | --- | --- |
| [Global Activity](../src/app/%28app%29/transactions/page.tsx) | `getRecentTransactions(100, undefined, { kind: "all" })` across accessible households | Choose a destination when more than one verified household is available. Filtering Activity does not select a destination. |
| [Household Activity](../src/app/%28app%29/%5BhouseholdId%5D/transactions/page.tsx) | `getRecentTransactions(100, undefined, { kind: "household", householdId })` for the route household | The route sets the dialog default. If you change households, look for the row in the destination household or global Activity. |
| [Receipts](../src/components/receipts/receipts-view.tsx) | All accessible ledgers or the selected household | Upload uses the selected household. Review uses each receipt’s own household. |
| [Chat](../src/components/chat/chat-panel.tsx) | Route household, sole ledger or explicit choice | Changing households starts a separate conversation and clears pending confirmation. |

Activity orders dated entries by `occurred_at` descending and excludes rows with no currency. The limit applies before [client filtering](../src/components/transactions/activity-filters.tsx). An old entry can fall outside the list. Check the household and date before inferring that a save failed. Each row keeps its own currency. See [financial rules](financial-rules.md) for reporting zones and amounts.

## Which write succeeded?

- Manual entry and confirmed chat call the [server action](../src/app/%28app%29/transactions/actions.ts), which delegates to the [ledger service](../src/modules/ledger/index.ts) for [one transaction insert](../src/modules/ledger/queries.ts). Chat can fail to acknowledge a successful save.
- Receipt images live in Storage. The [processor](../supabase/functions/process-receipt/index.ts) writes extraction results to the receipt. [Approval](../src/app/%28app%29/receipts/actions.ts) uses [one database transaction](receipt-approval.md) for the expenses, approval record and receipt status.
- Debt actions call [database functions](../supabase/migrations/20261229000000_atomic_debt_payments.sql) that change the expense, payment history and remaining balance together. A request ID protects a matching payment retry.

Path revalidation asks pages to refresh. To verify the outcome, follow the [four walkthroughs](workflows.md) to the persisted data each page reads.

## Planned organization

[Phase 3](../IMPLEMENTATION-ROADMAP.md#phase-3--organize-code-by-domain) proposes keeping Next.js and Supabase together while moving responsibilities under `src/modules`. Households would own scope, ledger would own posting and reversal, and wallets, budgeting and reporting would derive balances and totals. Receipts, debts and assistant would coordinate their own workflows. Follow today’s links until each route migrates, then check the same consumers and update the links. Atomic receipt approval would require a write change beyond moving files.
