# Ledger currency and calendar

A new household takes its creator’s currency and IANA time zone once. A wallet has its own fixed currency. Links and postings must agree with both units. Profile preferences only supply defaults. Use ungrouped decimals with a period and at most three fractional digits for BHD, KWD and OMR, two for the other supported currencies. BHD 12.345 is 12,345 fils. USD 12.34 is 1,234 cents.

Date-only entries start at the household’s local day boundary. A report includes the first day’s start and excludes the start of the day after the last date. Calculate each household separately before combining matching currencies. Show separate currency totals without exchange or a combined net.

## Upgrade and recovery

Coordinate the [migration](../supabase/migrations/20261227000000_ledger_units.sql), app and receipt processor. Pause writers and back up the database first. Old writers that omit currency can fail. Existing rows retain their integers and instants and start unverified. The app flags unverified ledgers, excludes them from reports and blocks writes. A profile preference cannot establish past units.

1. Rehearse on a disposable database with only the migrations preceding 20261227000000 applied. Run `psql "$LOCAL_DATABASE_URL" -f tests/financial/legacy.sql` as postgres from the repository root. It exercises both ledger and permission migrations, legacy unlink and departure, rejected edits, a synthetic assignment and rollback in one transaction.
2. Confirm each household’s historical currency and zone and every linked wallet’s currency against original records. Keep an audit of IDs and evidence. Leave ambiguous or internally mixed histories unresolved, including connected ledgers. Never rescale balances or change instants.
3. For a verified group, as postgres in one transaction, set wallet currency_code, then household currency_code and reporting_timezone. Set currency_code on envelopes, receipts, debts, assets and finally transactions. Check all linked wallet currencies, references, row counts, balances and timestamps against the snapshot. Roll back on any discrepancy. Verify ordinary member reads before resuming writes.
4. Before commit use ROLLBACK. For a committed mistake keep writers paused and restore the verified snapshot with its matching application version in isolation. Reconcile any later writes before cutover. Established policies cannot be edited through settings.
