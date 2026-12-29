# Use the household calendar for dated entries

**Accepted** for date-only postings and reporting ranges.

The creator’s zone seeds the household’s [fixed reporting timezone](../../supabase/migrations/20261227000000_ledger_units.sql). [postingInstant and calendarRange](../../src/lib/dates.ts) use local day boundaries. Midnight on July 1 in Bahrain is June 30 at 21:00 UTC. A June report excludes that instant. Grouping by UTC date would put the expense in June.

[getRecentTransactions](../../src/modules/ledger/queries.ts) evaluates a global date range separately for each household before combining results. The start is inclusive and the next day after the final date is exclusive. Adding 24 hours to the start would miss or double-count time on daylight saving transitions.

[Calendar tests](../../tests/ledger-rules.test.mjs) check Bahrain midnight, invalid dates and 23- and 25-hour days in New York.
