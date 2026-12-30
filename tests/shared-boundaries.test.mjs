import assert from "node:assert/strict"
import test from "node:test"
import * as temporal from "@js-temporal/polyfill"
import { z } from "zod"
import { loadLibrary } from "./load-library.mjs"

// The loader rejects unlisted runtime imports, including UI and client adapters.
const dates = loadLibrary("dates", { "@js-temporal/polyfill": temporal })
const money = loadLibrary("money")
const ledger = loadLibrary("../modules/ledger/rules", {
  zod: { z }, "@/lib/dates": dates, "@/lib/money": money,
})
const { prepareReceipt } = loadLibrary("../modules/receipts/rules", {
  "@/modules/ledger/rules": ledger,
})
const { transactionProposal } = loadLibrary("../modules/assistant/proposal", {
  zod: { z }, "@/lib/money": money,
})

test("wallet and debt days preserve integer-prefix parsing and the 28-day limit", () => {
  assert.deepEqual(["", "0", "1", "12x", "28", "29"].map(dates.parseDay), [null, null, 1, 12, 28, null])
})

test("chat proposals require a positive amount in the selected currency", () => {
  const input = { type: "expense", amount: "12.345", currency: "BHD" }
  const bhd = transactionProposal("BHD")
  assert.deepEqual(bhd.parse(input), input)
  assert.equal(bhd.safeParse({ ...input, amount: "0" }).success, false)
  const usd = transactionProposal("USD")
  assert.equal(usd.safeParse(input).success, false)
  assert.equal(usd.safeParse({ ...input, currency: "USD" }).success, false)
  assert.ok(usd.safeParse({ ...input, currency: "USD", amount: "12.34" }).success)
})

test("invalid receipt allocations can be corrected before posting", () => {
  const household = { currency_code: "BHD", reporting_timezone: "Asia/Bahrain" }
  const receipt = { status: "done", currency_code: "BHD" }
  const form = new FormData()
  const prepare = () => prepareReceipt(household, receipt, form)
  form.set("amount", "12.345")
  form.set("currency_code", "USD")
  assert.throws(prepare, /Check receipt status and currency/)
  form.set("currency_code", "BHD")
  assert.throws(prepare, /Missing receipt date/)
  form.set("occurred_at", "2026-02-30")
  assert.throws(prepare, RangeError)
  form.set("occurred_at", "2026-06-15")
  const splits = [{ wallet_id: "a", amount: "5.000" }]
  form.set("wallet_splits", JSON.stringify(splits))
  assert.throws(prepare, /Wallet amounts must add up to the total/)
  splits.push({ wallet_id: "b", amount: "7.345" })
  form.set("wallet_splits", JSON.stringify(splits))
  assert.deepEqual(prepare(), {
    totalMinor: 12345, occurredAtIso: "2026-06-14T21:00:00Z",
    rows: [
      { wallet_id: "a", envelope_id: null, amount_minor: 5000 },
      { wallet_id: "b", envelope_id: null, amount_minor: 7345 },
    ],
  })
})
