import { z } from "zod"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { createClient } from "@supabase/supabase-js"
import ts from "typescript"
import * as temporal from "@js-temporal/polyfill"

const project = process.argv[2]
assert.match(project, /^ledgra-financial-[a-f0-9-]{18}$/)
const { API_URL, ANON_KEY } = JSON.parse(readFileSync(0, "utf8"))
assert.equal(API_URL, "http://127.0.0.1:55321")
assert.ok(ANON_KEY)
const ports = execFileSync("docker", ["port", `supabase_kong_${project}`, "8000/tcp"], { encoding: "utf8" })
assert.match(ports, /:55321$/m)

// Execute Ledgra's real readers, replacing only Next's request/session wiring.
function loadLibrary(name, imports = {}) {
  const source = readFileSync(new URL(`../../src/lib/${name}.ts`, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function("require", "exports", outputText)(key => {
    assert.ok(Object.hasOwn(imports, key), `Unexpected import: ${key}`)
    return imports[key]
  }, exports)
  return exports
}

const dates = loadLibrary("dates", { "@js-temporal/polyfill": temporal })
async function result(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}

async function signup(name) {
  const db = createClient(API_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { user } = await result(db.auth.signUp({
    email: `${name}@example.com`, password: crypto.randomUUID(),
  }))
  const household = await result(db.from("households").select("id").single())
  const readers = loadLibrary("queries", {
    "@/lib/dates": dates,
    "@/lib/supabase/server": { createClient: () => db },
    "next/navigation": { redirect: () => assert.fail("Expected a signed-in user") },
  })
  return { db, readers, user_id: user.id, household_id: household.id }
}

const a = await signup("owner-a")
const b = await signup("owner-b")
// B's signup created a BHD household before the preference change. Recreate
// the empty household to exercise capture of the new creator defaults.
await result(b.db.from("profiles").update({
  default_currency: "USD", currency_decimals: 2, timezone: "America/New_York",
}).eq("id", b.user_id).select().single())
await result(b.db.from("households").delete().eq("id", b.household_id))
b.household_id = crypto.randomUUID()
await result(b.db.from("households").insert({ id: b.household_id, created_by: b.user_id, name: "B" }))
await result(b.db.from("household_members").insert({ household_id: b.household_id, user_id: b.user_id }))
const shared = await signup("shared")
const { db } = shared
await result(db.from("households").delete().eq("id", shared.household_id))
await result(db.from("household_members").insert([a, b].map(({ household_id }) =>
  ({ household_id, user_id: shared.user_id }))))
assert.equal((await result(db.from("households").select())).length, 2)
assert.equal((await result(db.from("household_members").select())).length, 4)

function insert(actor, table, fields) {
  return result(actor.db.from(table).insert({ user_id: actor.user_id, currency_code: actor === a ? "BHD" : "USD", ...fields }).select().single())
}
for (const [actor, code, precision] of [[a, "BHD", 3], [b, "USD", 2]]) {
  const profile = await result(actor.db.from("profiles").select().eq("id", actor.user_id).single())
  assert.equal(profile.default_currency, code)
  assert.equal(profile.currency_decimals, precision)
}
const walletA = await insert(a, "wallets", { name: "Shared", balance_minor: 100000 })
const walletB = await insert(b, "wallets", { name: "Private", balance_minor: 5000 })
await result(a.db.from("household_wallets").insert({ household_id: a.household_id, wallet_id: walletA.id }))
const household_id = a.household_id
const envelope = await insert(a, "envelopes", { household_id, name: "Groceries" })
const debt = await insert(a, "debts", {
  household_id, name: "Loan", kind: "personal", total_amount_minor: 20000, remaining_minor: 20000,
})
const receipt = await insert(a, "receipts", { household_id, status: "pending" })
assert.equal((await result(db.from("debts").select().single())).remaining_minor, 20000)
assert.equal((await result(db.from("receipts").select().single())).status, "pending")
assert.deepEqual(await result(db.from("wallets").select("id")), [{ id: walletA.id }])

async function balances(expectedA, expectedB) {
  for (const [actor, wallet, amount] of [[a, walletA, expectedA], [b, walletB, expectedB], [shared, walletA, expectedA]]) {
    const wallets = await actor.readers.getWalletsWithBalance()
    assert.deepEqual(wallets.map(w => [w.id, w.available_minor]), [[wallet.id, amount]])
  }
}
await balances(100000, 5000)
assert.deepEqual(await result(db.from("transactions").select()), [])

const june = { from: new Date("2026-06-01"), to: new Date("2026-06-30") }
const july = { from: new Date("2026-07-01"), to: new Date("2026-07-31") }
function post(actor, wallet, type, amount_minor, occurred_at) {
  return insert(actor, "transactions", {
    household_id: actor.household_id, wallet_id: wallet.id, type, amount_minor, occurred_at,
    envelope_id: actor === a && type === "expense" ? envelope.id : null,
  })
}
await post(a, walletA, "income", 25000, "2026-06-01T00:00:00+03:00")
const expenseA = await post(a, walletA, "expense", 12345, "2026-06-30T23:59:59.999+03:00")
await post(b, walletB, "income", 1000, "2026-06-01T00:00:00-04:00")
const expenseB = await post(b, walletB, "expense", 1234, "2026-06-15T12:00:00Z")
await balances(112655, 4766)
await post(a, walletA, "expense", 1000, "2026-07-01T00:00:00+03:00")
await balances(111655, 4766)

// Members using different defaults must still agree on each ledger.
await result(db.from("profiles").update({ default_currency: "USD", currency_decimals: 2, timezone: "UTC" })
  .eq("id", shared.user_id).select().single())
const policy = await shared.readers.requireLedger(a.household_id)
assert.equal(policy.currency_code, "BHD")
assert.equal(policy.reporting_timezone, "Asia/Bahrain")
const { error: changedPolicy } = await a.db.from("households").update({ currency_code: "USD" }).eq("id", household_id)
assert.ok(changedPolicy)
const { error: changedZone } = await a.db.from("households")
  .update({ reporting_timezone: "UTC" }).eq("id", household_id)
assert.ok(changedZone)
const { error: foreignReceipt } = await a.db.from("receipts")
  .update({ raw_ai: { currency: "USD" } }).eq("household_id", household_id)
assert.ok(foreignReceipt)

const money = loadLibrary("money")
const chat = loadLibrary("chat/tools", {
  ai: { tool: config => config }, zod: { z },
  "@/lib/dates": dates, "@/lib/money": money, "@/lib/queries": shared.readers,
  "@/lib/supabase/server": { createClient: () => db },
})
const proposal = chat.createTransactionTool("BHD").inputSchema
const large = { type: "expense", amount: "9007199254740.991", currency: "BHD" }
assert.equal(money.parseAmountToMinor(proposal.parse(large).amount, 3), Number.MAX_SAFE_INTEGER)
assert.equal(proposal.safeParse({ ...large, amount: "1e3" }).success, false)
const spending = chat.querySpendingTool(household_id, 3, "BHD", "Asia/Bahrain")
const { summaries } = await spending.execute({
  allHouseholds: true, dateRange: { from: "2026-06-01", to: "2026-06-30" },
})
assert.equal(summaries.length, 2)
for (const [code, amount] of [["BHD", 12345], ["USD", 1234]]) {
  assert.equal(summaries.find(row => row.currency === code)?.expense, money.formatMoney(amount, code))
}
for (const fields of [
  { currency_code: "USD" }, { currency_code: null }, { wallet_id: walletB.id },
  { amount_minor: 0 }, { amount_minor: "9007199254740992" },
]) {
  const { error } = await a.db.from("transactions").insert({
    user_id: a.user_id, household_id, type: "expense", currency_code: "BHD", amount_minor: 1, ...fields,
  })
  assert.ok(error, JSON.stringify(fields))
}
const { error: linkError } = await db.from("household_wallets").insert({
  household_id: b.household_id, wallet_id: walletA.id,
})
assert.ok(linkError)
const trend = await shared.readers.getTrend(june, household_id)
assert.equal(trend.at(-1).expense, 12345)
assert.equal((await shared.readers.getTrend(july, household_id))[0].expense, 1000)

async function totals(actor, range, income, expense) {
  const observed = await shared.readers.getMonthlyTotals(range, actor.household_id)
  assert.deepEqual(observed, await actor.readers.getMonthlyTotals(range, actor.household_id))
  assert.deepEqual(observed, { income, expense, net: income - expense })
  if (actor === a) {
    const envelopes = await shared.readers.getEnvelopesWithSpend(range, household_id)
    assert.deepEqual(envelopes.map(e => [e.id, e.spent_minor]), [[envelope.id, expense]])
  }
  return observed
}

// Prove each target exists and is readable by its owner before testing isolation.
async function checkIsolation(owner, outsider, table, row, patch) {
  const read = client => client.from(table).select().eq("id", row.id)
  const before = await result(read(owner.db).single())
  assert.deepEqual(await result(read(outsider.db)), [])
  const target = outsider.db.from(table)
  assert.deepEqual(await result(target.update(patch).eq("id", row.id).select()), [])
  assert.deepEqual(await result(target.delete().eq("id", row.id).select()), [])
  assert.deepEqual(await result(read(owner.db).single()), before)
}
for (const [owner, outsider, expense] of [[a, b, expenseA], [b, a, expenseB]]) {
  await checkIsolation(owner, outsider, "transactions", expense, { amount_minor: 1 })
  const { error } = await outsider.db.from("transactions").insert({
    currency_code: owner === a ? "BHD" : "USD", household_id: owner.household_id, user_id: outsider.user_id, type: "expense", amount_minor: 1,
  })
  assert.equal(error?.code, "42501", "Expected a denied cross-household insert")
}
for (const [table, fields] of [
  ["envelopes", { name: "Denied" }],
  ["debts", { name: "Denied", kind: "personal" }],
  ["receipts", { status: "pending" }],
]) {
  const { error } = await b.db.from(table).insert({ ...fields, currency_code: "BHD", household_id, user_id: b.user_id })
  assert.equal(error?.code, "42501", `Expected a denied ${table} insert`)
}
await checkIsolation(a, b, "envelopes", envelope, { name: "Changed" })
await checkIsolation(a, b, "debts", debt, { remaining_minor: 1 })
await checkIsolation(a, b, "receipts", receipt, { status: "approved" })
await checkIsolation(a, b, "wallets", walletA, { balance_minor: 1 })
await checkIsolation(b, a, "wallets", walletB, { balance_minor: 1 })
// A successful owner mutation distinguishes RLS denial from a broken write path.
const control = await insert(a, "transactions", { household_id, type: "expense", amount_minor: 1 })
const changed = await result(a.db.from("transactions").update({ amount_minor: 2 })
  .eq("id", control.id).select().single())
assert.equal(changed.amount_minor, 2)
await result(a.db.from("transactions").delete().eq("id", control.id).select().single())

const count = (await result(db.from("transactions").select("id"))).length
assert.equal(count, 5)
await balances(111655, 4766)
console.log(JSON.stringify({
  count,
  juneBHD: await totals(a, june, 25000, 12345),
  juneUSD: await totals(b, june, 1000, 1234),
  julyBHD: await totals(a, july, 0, 1000),
  julyUSD: await totals(b, july, 0, 0),
}))
