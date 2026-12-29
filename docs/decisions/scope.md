# Read across households, post to one

**Accepted** for current Activity queries and transaction destinations.

[Global Activity](../../src/app/%28app%29/transactions/page.tsx) requests the latest 100 accessible entries and defaults new entries to the first household. [Household Activity](../../src/app/%28app%29/%5BhouseholdId%5D/transactions/page.tsx) passes the route household to both the query and the dialog. In [getRecentTransactions](../../src/modules/ledger/queries.ts), the author filter is independent of household scope.

The [save action](../../src/app/%28app%29/transactions/actions.ts) takes one household ID. If you switch the destination from Home to Travel, look in Travel after saving. Restricting every read to one household would simplify selection but lose the combined view.

**Proposed** in [Task 3.4](../../IMPLEMENTATION-ROADMAP.md) is a required destination choice when several households are available. Today a default can send a valid expense to the wrong household.

[Manual entry tests](../../tests/manual-transaction.test.mjs) cover a changed destination and a missing ID. They exercise the save boundary, leaving the dialog defaults to the pages above.
