# Reject excess precision at decimal entry

**Accepted** for decimal parsing. **Proposed** for future settlement allocation.

[parseAmountToMinor](../../src/lib/money.ts) converts digits directly. BHD, KWD and OMR allow three fractional digits. The other supported currencies allow two. BHD 12.345 becomes 12,345 fils. USD 12.345 fails validation and requires correction. Silently rounding to cents could change the amount the user confirmed.

The numeric helper `toMinor` in that file uses `Math.round`. The [receipt processor’s separate converter](../../supabase/functions/process-receipt/amount.ts) validates precision. [Ledger tests](../../tests/ledger-rules.test.mjs) check the parser and processor. [Receipt approval](../../src/app/%28app%29/receipts/actions.ts) can assign a remaining amount to the receipt envelope. [Split tests](../../src/modules/receipts/tests/receipts.mjs) cover approved expenses.

[Task 6.9](../../IMPLEMENTATION-ROADMAP.md) proposes deterministic settlement allocation. Dividing 10,000 fils equally among three people leaves one fils after three shares of 3,333. Rounding each independently loses that fils. Who receives it remains open. Receipt allocation does not settle that question.
