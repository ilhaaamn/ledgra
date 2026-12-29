# Keep amounts in their ledger currency

**Accepted** for storage and grouping.

A new household takes the creator’s currency once. A wallet has its own currency. In the [ledger migration](../../supabase/migrations/20261227000000_ledger_units.sql), `freeze_ledger_policy` protects established units and `check_ledger_units` checks compatible links and postings. Using a changing profile preference instead could turn 1,000 fils (BHD 1.000) into 1,000 cents (USD 10.00) without changing the stored integer.

[groupByCurrency](../../src/lib/money.ts) keeps BHD and USD totals separate and skips rows without a code. A single converted total would need an exchange rate and valuation date. Neither is supplied by grouping.

Unverified histories require [evidence before assignment](../ledger-policy.md). Keep original integers and instants intact. See [grouping tests](../../tests/ledger-rules.test.mjs) and the [legacy migration rehearsal](../../tests/financial/legacy.sql).
