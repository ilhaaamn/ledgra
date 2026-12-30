import assert from "node:assert/strict"
import test from "node:test"
import { loadLibrary } from "../../../../tests/load-library.mjs"
import * as dates from "../../../lib/dates.ts"
import * as money from "../../../lib/money.ts"

const { readForm } = loadLibrary("../modules/wallets/rules", {
  "@/lib/dates": dates, "@/lib/money": money,
})

test("wallet card days reject 29 and retain USD precision", () => {
  const form = new FormData()
  form.set("name", "Card")
  form.set("kind", "credit_card")
  form.set("creditLimit", "12.34")
  form.set("statementDay", "1")
  form.set("dueDay", "29")
  assert.throws(() => readForm(form, 2), /Statement day and due day/)
  form.set("dueDay", "28")
  const values = readForm(form, 2)
  assert.equal(values.credit_limit_minor, 1234)
  assert.equal(values.statement_day, 1)
  assert.equal(values.due_day, 28)
  form.set("creditLimit", "12.345")
  assert.throws(() => readForm(form, 2), /precision/)
})
