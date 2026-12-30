import assert from "node:assert/strict"
import test from "node:test"
import * as temporal from "@js-temporal/polyfill"
import { z } from "zod"
import { loadLibrary } from "../../../../tests/load-library.mjs"

// The loader rejects unlisted runtime imports, including UI and client adapters.
const dates = loadLibrary("dates", { "@js-temporal/polyfill": temporal })
const money = loadLibrary("money")
const ledger = loadLibrary("../modules/ledger/rules", {
  zod: { z }, "@/lib/dates": dates, "@/lib/money": money,
})
const { prepareReceipt } = loadLibrary("../modules/receipts/rules", {
  "@/modules/ledger/rules": ledger,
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
