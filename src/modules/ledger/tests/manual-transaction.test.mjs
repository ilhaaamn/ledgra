import assert from "node:assert/strict"
import test from "node:test"
import * as money from "../../../lib/money.ts"
import * as dates from "../../../lib/dates.ts"
import { loadLibrary, loadLedger } from "../../../../tests/load-library.mjs"
import { z } from "zod"

const household = crypto.randomUUID()
function fixture(decimals = 3) {
  const paths = [], rows = []
  let failureStatus = null
  const actor = {
    user: { id: crypto.randomUUID() },
    supabase: {
      from(table) {
        assert.equal(table, "transactions")
        return {
          insert(row) {
            if (failureStatus !== null) return { status: failureStatus, error: { message: "private database detail" } }
            rows.push(row)
            return { error: null }
          },
        }
      },
    },
  }
  const imports = {
    zod: { z },
    "@/lib/money": money,
    "@/lib/dates": dates,
    "next/cache": { revalidatePath: path => paths.push(path) },
    "@/modules/identity/queries": { requireUser: () => actor },
    "@/lib/supabase/server": {},
    "@/modules/receipts/queries": {},
    "@/modules/households/queries": { getHousehold: () => ({ currency_code: decimals === 3 ? "BHD" : "USD", reporting_timezone: "Asia/Bahrain" }) },
  }
  const actions = loadLibrary("../app/(app)/transactions/actions", {
    ...imports, "@/modules/ledger": loadLedger(imports),
  })
  return {
    paths, rows,
    rejectInsert(status) { failureStatus = status },
    save(fields = {}) {
      const fd = new FormData()
      for (const [key, value] of Object.entries({
        type: "expense", amount: "12.345", household_id: household, occurred_at: "2026-06-15", ...fields,
      })) fd.set(key, value)
      return actions.createTransaction(fd)
    },
  }
}

test("rejection is safe, corrected retry writes once and refreshes only on success", async () => {
  const db = fixture()
  db.rejectInsert(403)
  const result = await db.save()
  assert.equal(result.ok, false)
  assert.doesNotMatch(result.error, /private database detail/)
  assert.deepEqual(db.paths, [])
  assert.deepEqual(db.rows, [])
  db.rejectInsert(null)
  assert.deepEqual(await db.save({ merchant: " corrected " }), { ok: true })
  assert.equal(db.rows.length, 1)
  assert.equal(db.rows[0].merchant, "corrected")
  assert.equal(db.rows[0].amount_minor, 12345)
  assert.equal(db.rows[0].currency_code, "BHD")
  assert.equal(Date.parse(db.rows[0].occurred_at), Date.parse("2026-06-14T21:00Z"))
  assert.equal(db.rows[0].household_id, household)
  assert.deepEqual(db.paths, [
    "/transactions", "/dashboard", "/wallets", `/${household}/dashboard`, `/${household}/transactions`,
  ])
})

test("malformed input never reaches persistence or refresh", async () => {
  const db = fixture()
  for (const fields of [
    ...["", "-1", "0", "12xyz", "1.2345", "9".repeat(20), "1e3"].map(amount => ({ amount })),
    { currency_code: "USD" }, { type: "transfer" }, { household_id: "" }, { wallet_id: "bad" },
    { envelope_id: "bad" }, { occurred_at: "2026-02-30" },
  ]) assert.equal((await db.save(fields)).ok, false)
  assert.deepEqual(db.rows, [])
  assert.deepEqual(db.paths, [])
})

test("USD income keeps the selected household and optional chat defaults", async () => {
  const db = fixture(2)
  const other = crypto.randomUUID()
  const result = await db.save({ household_id: other, type: "income", amount: "12.34", occurred_at: "" })
  assert.equal(result.ok, true)
  assert.equal(db.rows[0].amount_minor, 1234)
  assert.equal(db.rows[0].household_id, other)
  assert.equal(db.rows[0].type, "income")
  assert.equal(db.rows[0].wallet_id, null)
  assert.ok(Date.parse(db.rows[0].occurred_at))
})

test("a lost response may follow a commit, so check Activity before retrying", async () => {
  const db = fixture()
  for (const status of [0, 408, 502, 504]) {
    db.rejectInsert(status)
    const result = await db.save()
    assert.equal(result.ok, false)
    assert.match(result.error, /Check Activity before retrying/)
  }
  assert.deepEqual(db.paths, [])
})

test("pure posting rules use the destination calendar, trusted actor and supplied clock", () => {
  const { manualTransaction, preparePosting } = loadLibrary("../modules/ledger/rules", {
    zod: { z }, "@/lib/money": money, "@/lib/dates": dates,
  })
  const usd = { currency_code: "USD", reporting_timezone: "America/New_York" }
  const now = "2026-03-01T00:00:00.000Z"
  const actor = crypto.randomUUID()
  const input = manualTransaction.parse({
    household_id: household, amount: "12.34", type: "expense", user_id: crypto.randomUUID(),
    source: "receipt", note: "  ", wallet_id: "", envelope_id: "",
  })
  const prepare = fields => preparePosting({ ...input, ...fields }, usd, actor, now)
  assert.deepEqual(prepare({}).row, {
    user_id: actor, household_id: household, amount_minor: 1234, type: "expense",
    currency_code: "USD", source: "manual", occurred_at: now,
    wallet_id: null, envelope_id: null, merchant: null, note: null,
  })
  assert.equal(prepare({ occurred_at: "2026-06-01" }).row.occurred_at, "2026-06-01T04:00:00Z")
  assert.equal(prepare({ occurred_at: "2026-06-01T00:00:00+03:00" }).row.occurred_at, "2026-05-31T21:00:00Z")
  assert.equal(prepare({ amount: "12.345" }).ok, false)
  assert.equal(preparePosting(input, null, actor, now).ok, false)
})

test("a setup expense cannot post after switching accounts", async () => {
  const db = fixture()
  assert.deepEqual(await db.save({ setup_account: crypto.randomUUID() }),
    { ok: false, error: "Account changed. Reload setup first." })
  assert.deepEqual(db.paths, [])
  assert.deepEqual(db.rows, [])
})
