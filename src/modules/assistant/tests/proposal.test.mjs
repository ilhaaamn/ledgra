import assert from "node:assert/strict"
import test from "node:test"
import { loadLibrary } from "../../../../tests/load-library.mjs"
import { z } from "zod"

const money = loadLibrary("money")
const { transactionProposal } = loadLibrary("../modules/assistant/proposal", {
  zod: { z }, "@/lib/money": money,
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
