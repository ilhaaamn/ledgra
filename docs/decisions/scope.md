# Read across households, post to one

**Accepted** for current Activity queries and transaction destinations.

[Global Activity](../../src/app/%28app%29/transactions/page.tsx) requests the latest 100 accessible entries and asks for a destination when several verified households are available. [Household Activity](../../src/app/%28app%29/%5BhouseholdId%5D/transactions/page.tsx) passes the route household to both the query and the dialog. In [getRecentTransactions](../../src/modules/ledger/queries.ts), the author filter is independent of household scope.

The [save action](../../src/app/%28app%29/transactions/actions.ts) takes one household ID. If you switch the destination from Home to Travel, look in Travel after saving. Restricting every read to one household would simplify selection but lose the combined view.

[Household queries](../../src/modules/households/queries.ts) resolve `{ kind: "all" }` from the signed-in viewer’s verified memberships and `{ kind: "household", householdId }` through the membership-protected household lookup. An absent route selection means all. An invalid or stale selection fails. A successful lookup with zero memberships yields no financial records.

A selected household or a single verified ledger can supply a destination. Choose a household before creating debt or envelopes, uploading receipts or starting chat from a combined view. Changing chat households discards the previous proposal. Existing receipt approvals and debt payments use the source record’s household. The database rechecks access when posting.

[Manual entry tests](../../tests/manual-transaction.test.mjs) cover a changed destination and a missing ID. They exercise the save boundary, leaving the dialog defaults to the pages above.
