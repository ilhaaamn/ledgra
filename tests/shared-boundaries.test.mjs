import assert from "node:assert/strict"
import test from "node:test"
import * as temporal from "@js-temporal/polyfill"
import { loadLibrary } from "./load-library.mjs"
import "../src/modules/assistant/tests/proposal.test.mjs"
import "../src/modules/receipts/tests/rules.test.mjs"
import "../src/modules/debts/tests/rules.test.mjs"
import "../src/modules/wallets/tests/rules.test.mjs"

// The loader rejects unlisted runtime imports, including UI and client adapters.
const dates = loadLibrary("dates", { "@js-temporal/polyfill": temporal })

test("wallet and debt days preserve integer-prefix parsing and the 28-day limit", () => {
  assert.deepEqual(["", "0", "1", "12x", "28", "29"].map(dates.parseDay), [null, null, 1, 12, 28, null])
})
