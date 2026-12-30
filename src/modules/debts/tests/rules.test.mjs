import assert from "node:assert/strict"
import test from "node:test"
import { loadLibrary } from "../../../../tests/load-library.mjs"
import * as dates from "../../../lib/dates.ts"
import * as money from "../../../lib/money.ts"

const { readForm } = loadLibrary("../modules/debts/rules", {
  "@/lib/dates": dates, "@/lib/money": money,
})

test("debt payments retain day parsing and cannot exceed the original balance", () => {
  const form = new FormData()
  form.set("name", "Loan")
  form.set("creditor", "Bank")
  form.set("totalAmount", "12.345")
  form.set("remainingAmount", "12.346")
  form.set("paymentDay", "28x")
  assert.throws(() => readForm(form, 3), /Balance exceeds the debt total/)
  form.set("remainingAmount", "12.345")
  const values = readForm(form, 3)
  assert.equal(values.remaining_minor, 12345)
  assert.equal(values.payment_day, 28)
  form.set("paymentDay", "29")
  assert.equal(readForm(form, 3).payment_day, null)
})
