import { checkChat } from "../../src/modules/assistant/tests/chat.mjs"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { createClient } from "@supabase/supabase-js"
import { loadLibrary, loadPostingAction, loadReaders } from "../load-library.mjs"
import * as temporal from "@js-temporal/polyfill"

function cliProject() {
  const project = process.argv[2]
  assert.match(project, /^ledgra-financial-[a-f0-9-]{18}$/)
  const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = JSON.parse(readFileSync(0, "utf8"))
  assert.equal(API_URL, "http://127.0.0.1:55321")
  assert.ok(ANON_KEY)
  const ports = execFileSync("docker", ["port", `supabase_kong_${project}`, "8000/tcp"], { encoding: "utf8" })
  assert.match(ports, /:55321$/m)

  return { project, API_URL, ANON_KEY, SERVICE_ROLE_KEY }
}

const demo = process.argv[2] === "--demo" ? await (await import("./demo.mjs")).startDemo() : null
const { project, API_URL, ANON_KEY, SERVICE_ROLE_KEY } = demo ?? cliProject()

const dates = loadLibrary("dates", { "@js-temporal/polyfill": temporal })
async function result(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}

async function signup(name) {
  const db = createClient(API_URL, ANON_KEY, {
    global: demo?.global ?? {}, auth: { persistSession: false, autoRefreshToken: false },
  })
  const { user } = await result(db.auth.signUp({
    email: `${name}@example.com`, password: crypto.randomUUID(),
  }))
  const household = await result(db.from("households").select("id").single())
  const { readers, modules } = loadReaders({
    "@/lib/dates": dates,
    "@/lib/supabase/server": { createClient: () => db },
    "next/navigation": { redirect: () => assert.fail("Expected a signed-in user") },
  })
  return { db, readers, modules, user_id: user.id, household_id: household.id }
}

const a = await signup("owner-a")
const b = await signup("owner-b")
// B's signup created a BHD household before the preference change. Recreate
// the empty household to exercise capture of the new creator defaults.
await result(b.db.from("profiles").update({
  default_currency: "USD", currency_decimals: 2, timezone: "America/New_York",
}).eq("id", b.user_id).select().single())
await result(b.db.from("households").delete().eq("id", b.household_id))
// Only the real invite action uses the disposable admin client.
// Every permission assertion below uses ordinary signed-in clients.
function householdActions(actor) {
  return loadLibrary("../app/(app)/households/actions", {
    "next/cache": { revalidatePath() {} },
    "next/navigation": {},
    "@/modules/identity/queries": { requireUser: () => ({ supabase: actor.db, user: { id: actor.user_id } }) },
    "@/lib/supabase/server": {
      createAdminClient: () => createClient(API_URL, SERVICE_ROLE_KEY, {
        global: demo?.global ?? {}, auth: { persistSession: false, autoRefreshToken: false },
      }),
    },
  })
}
async function join(member, owner) {
  const row = await result(owner.db.from("households").select("invite_code")
    .eq("id", owner.household_id).single())
  assert.deepEqual(await householdActions(member).joinHousehold(row.invite_code), { success: true })
}
const creationId = crypto.randomUUID()
const createB = () => householdActions(b).createHousehold("Household B", creationId, b.user_id)
const created = await createB()
assert.ok(created.householdId, created.error)
// Each psql invocation is a separate session after the real RPC committed.
const checkReceipt = () => transactionAccess(`do $$ begin
  if not exists (select from private.household_creations
    where actor = '${b.user_id}' and request_id = '${creationId}'
      and requested_name = 'Household B' and household_id = '${created.householdId}')
  then raise exception 'Committed creation receipt missing or changed'; end if;
end $$;`)
const gateScript = action => readFileSync(
  new URL(`../../supabase/operations/${action}-household-creation.sql`, import.meta.url), "utf8")
checkReceipt()
transactionAccess(gateScript("pause"))
assert.ok((await createB()).error)
checkReceipt()
transactionAccess(`begin; set local ledgra.verified_departures = '[]';\n${gateScript("release")}\ncommit;`)
assert.deepEqual(await createB(), created)
console.log("Committed creation receipt survived pause and replay")
b.household_id = created.householdId
const shared = await signup("shared")
const { db } = shared
await result(db.from("households").delete().eq("id", shared.household_id))
const all = { kind: "all" }
const selected = householdId => ({ kind: "household", householdId })
const scopedReaders = readers => [
  scope => readers.getRecentTransactions(100, undefined, scope),
  scope => readers.getEnvelopes(scope),
  scope => readers.getEnvelopesWithSpend(undefined, scope),
  scope => readers.getDebts(scope),
  scope => readers.getPendingReceipts(scope),
]
for (const read of scopedReaders(shared.readers)) {
  assert.deepEqual(await read(all), [])
  await assert.rejects(read(selected(a.household_id)))
}
await join(shared, a)
await join(shared, b)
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

if (demo) {
  await demo.prompt("inspect")
  const rows = await result(db.from("transactions").select("currency_code,type,amount_minor,occurred_at").order("occurred_at"))
  assert.equal(rows.length, 5)
  console.table(rows)
  console.log("June closing (minor units)", {
    BHD: 100000 + (await totals(a, june, 25000, 12345)).net,
    USD: 5000 + (await totals(b, june, 1000, 1234)).net,
  })
  await demo.prompt("test")
}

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
const chat = await checkChat({ a, b, shared, walletA, walletB, dates, money, all, selected })

for (const read of scopedReaders(shared.readers)) {
  const rows = await read(all)
  for (const id of [a.household_id, b.household_id]) {
    assert.deepEqual((await read(selected(id))).map(row => row.id),
      rows.filter(row => row.household_id === id).map(row => row.id))
  }
  await assert.rejects(read(selected("")))
}
for (const read of scopedReaders(b.readers)) await assert.rejects(read(selected(a.household_id)))
console.log("Empty, all, selected and unauthorized household scopes passed")
const spending = chat.querySpendingTool(household_id, 3, "BHD", "Asia/Bahrain")
const recent = (member) => shared.readers.getRecentTransactions(2, june, all, member)
assert.deepEqual((await recent()).map(t => t.id), [expenseA.id, expenseB.id])
assert.deepEqual((await recent(b.user_id)).map(t => t.amount_minor), [1234, 1000])
assert.deepEqual(await recent(shared.user_id), [])
assert.equal(await b.readers.getHousehold(household_id), null)
const budget = chat.getBudgetStatusTool(household_id, 3, "BHD")
assert.deepEqual((await budget.execute({})).budgets.map(row => row.name), ["Groceries"])

// Only the disposable project's authenticated grant is changed. Keep RLS active.
function transactionAccess(command) {
  execFileSync("docker", ["exec", "-i", "supabase_db_" + project,
    "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], { input: command })
}
transactionAccess("revoke select on public.transactions from authenticated")
try {
  const failure = { message: "Could not load data." }
  await assert.rejects(recent(shared.user_id), failure)
  await assert.rejects(shared.readers.getMonthlyTotals(june, household_id), failure)
  await assert.rejects(shared.readers.getWalletsWithBalance(), failure)
  await assert.rejects(budget.execute({}), failure)
  assert.deepEqual(await spending.execute({}), { success: false, error: failure.message })
} finally {
  transactionAccess("grant select on public.transactions to authenticated")
}
assert.deepEqual(await recent(shared.user_id), [])
assert.deepEqual((await recent()).map(t => t.id), [expenseA.id, expenseB.id])
assert.equal((await spending.execute({ limit: 1 })).summary.count, 1)
console.log("Reader ordering, member filters, empty results, failed reads and retry passed")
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
    const envelopes = await shared.readers.getEnvelopesWithSpend(range, selected(household_id))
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
const oldEnvelope = await insert(a, "envelopes", { household_id, name: "Reassign" })
const control = await insert(a, "transactions", {
  household_id, type: "expense", amount_minor: 1, envelope_id: oldEnvelope.id,
})
const { deleteEnvelope } = loadLibrary("../app/(app)/envelopes/actions", {
  "@/lib/money": money, ...a.modules, "next/cache": { revalidatePath() {} },
})
await deleteEnvelope(oldEnvelope.id, envelope.id)
const reassigned = await result(a.db.from("transactions").select().eq("id", control.id).single())
assert.deepEqual(reassigned, { ...control, envelope_id: envelope.id })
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

// Hold currency constant so the ledger unit guard cannot mask authorization failures.
const c = await signup("owner-c")
await join(shared, c)
const inC = (table, fields) => insert(c, table, {
  household_id: c.household_id, currency_code: "BHD", ...fields,
})
const foreignEnvelope = await inC("envelopes", { name: "Other" })
const foreignDebt = await inC("debts", {
  name: "Other", kind: "personal", total_amount_minor: 100, remaining_minor: 100,
})
const receiptC = await inC("receipts", { status: "pending" })
const privateA = await insert(a, "wallets", { name: "Private A", balance_minor: 500 })
const own = await insert(shared, "wallets", { name: "Mine", currency_code: "BHD" })
const elsewhere = await insert(c, "wallets", { name: "C only", currency_code: "BHD" })
await result(c.db.from("household_wallets").insert({
  household_id: c.household_id, wallet_id: elsewhere.id,
}))
const { canUseWallet } = loadLibrary("wallet-access")
const eligible = async id => (await shared.readers.getWallets())
  .filter(w => canUseWallet(w, id, "BHD")).map(w => w.id).sort()
assert.deepEqual(await eligible(household_id), [own.id, walletA.id].sort())
assert.deepEqual(await eligible(c.household_id), [own.id, elsewhere.id].sort())
const valid = {
  user_id: shared.user_id, household_id, currency_code: "BHD", type: "expense",
  amount_minor: 12345, wallet_id: walletA.id, envelope_id: envelope.id,
}
const write = fields => db.from("transactions").insert({ ...valid, ...fields }).select().single()
const posted = await result(write({}))
for (const wallet_id of [own.id, null]) await result(write({ wallet_id }))
const activity = await shared.readers.getRecentTransactions(50, undefined, selected(household_id))
assert.equal(activity.filter(t => t.id === posted.id && t.user_id === shared.user_id).length, 1)
async function snapshot() {
  return Promise.all([
    result(a.db.from("transactions").select().order("id")),
    result(a.db.from("debts").select().order("id")),
    result(a.db.from("receipts").select().order("id")),
    a.readers.getWalletsWithBalance(),
  ])
}
await denied(write({ receipt_id: receipt.id, wallet_id: null }))
await denied(write({ debt_id: debt.id, wallet_id: null }))
const privateDebt = await insert(a, "debts", {
  household_id, name: "Private card", kind: "personal", wallet_id: privateA.id,
  total_amount_minor: 100, remaining_minor: 100,
})
const before = await snapshot()
await denied(write({ wallet_id: null, debt_id: privateDebt.id }))
await denied(db.from("debts").update({ wallet_id: null }).eq("id", privateDebt.id))
await denied(db.from("debts").delete().eq("id", privateDebt.id))
assert.equal(before[3].find(w => w.id === walletA.id).available_minor, 111655 - 12345)
assert.equal(before[3].find(w => w.id === privateA.id).available_minor, 500)
async function denied(query) {
  const { error } = await query
  assert.equal(error?.code, "42501", error?.message ?? "Expected permission denial")
}
const invalid = [
  { user_id: a.user_id }, { envelope_id: foreignEnvelope.id },
  { debt_id: foreignDebt.id }, { receipt_id: receiptC.id },
  { wallet_id: privateA.id }, { wallet_id: elsewhere.id },
]
for (const fields of invalid) {
  await denied(write(fields))
  await denied(db.from("transactions").update(fields).eq("id", posted.id))
}
await denied(db.from("debts").update({ wallet_id: elsewhere.id }).eq("id", debt.id))
await denied(db.from("receipts").update({ line_items: [{ envelope_id: foreignEnvelope.id }] }).eq("id", receipt.id))
await denied(db.from("receipts").update({ suggested_envelope_id: foreignEnvelope.id }).eq("id", receipt.id))
await denied(db.from("household_wallets").insert({ household_id, wallet_id: privateA.id }))
assert.deepEqual(await result(db.from("household_wallets").delete()
  .eq("wallet_id", walletA.id).select()), [])
assert.deepEqual(await snapshot(), before)
await result(a.db.from("household_wallets").delete().eq("wallet_id", walletA.id).select().single())
await denied(write({}))
assert.deepEqual(await eligible(household_id), [own.id])
await denied(db.from("transactions").update({ wallet_id: null }).eq("id", posted.id))
await denied(db.from("transactions").delete().eq("id", posted.id))
await result(a.db.from("household_wallets").insert({ household_id, wallet_id: walletA.id }))
await result(db.from("household_wallets").insert({ household_id, wallet_id: own.id }))
assert.deepEqual(await householdActions(shared).leaveHousehold(household_id), { success: true })
await denied(db.rpc("approve_receipt", {
  p_household: household_id, p_receipt: receipt.id, p_currency: "BHD", p_total: 1,
  p_merchant: null, p_occurred_at: "2026-09-01T00:00:00Z",
  p_rows: [{ wallet_id: null, envelope_id: null, amount_minor: 1 }],
}))
const staleDebts = loadPostingAction("debts", {
  "@/lib/dates": dates, "@/lib/money": money, ...shared.modules,
  "next/cache": { revalidatePath: () => assert.fail("Revoked action refreshed") },
})
for (const mutate of [staleDebts.archiveDebt, staleDebts.deleteDebt]) {
  await assert.rejects(mutate(household_id, debt.id), /single|object|row/i)
}
for (const fields of [{}, { wallet_id: own.id }, ...invalid]) await denied(write(fields))
await denied(db.from("household_members").insert({ household_id, user_id: shared.user_id }))
assert.deepEqual(await result(db.from("transactions").select().eq("household_id", household_id)), [])
assert.deepEqual(await result(a.db.from("wallets").select().eq("id", own.id)), [])
assert.deepEqual(await snapshot(), before)
for (const read of scopedReaders(shared.readers)) await assert.rejects(read(selected(household_id)))
await join(shared, a)
assert.deepEqual(await result(a.db.from("wallets").select().eq("id", own.id)), [])
await result(write({}))
assert.ok((await householdActions(shared).joinHousehold("invalid-code")).error)
// Recover an owned BHD wallet after changing the profile and destination to USD.
const setupWallets = loadPostingAction("wallets", {
  "@/lib/dates": dates, "@/lib/money": money, ...shared.modules,
  "next/cache": { revalidatePath: () => assert.fail("Recovery must not create a wallet") },
})
const walletAttempt = new FormData()
walletAttempt.set("currency_code", "USD")
walletAttempt.set("name", "New wallet")
walletAttempt.set("balance", "10.50")
const walletSnapshot = () => result(db.from("wallets").select().order("id"))
const beforeRecovery = await walletSnapshot()
assert.equal(await setupWallets.createWallet(walletAttempt, {
  account: shared.user_id, id: own.id, household: b.household_id,
}), "other-currency")
assert.deepEqual(await walletSnapshot(), beforeRecovery)
console.log("Pending wallet across currencies confirmed without another write")

const operation = crypto.randomUUID()
const stale = { currency: "USD", zone: "America/New_York" }
const createControl = (preview = { currency: "BHD", zone: "Asia/Bahrain" }) =>
  householdActions(a).createHousehold("Disposable control", operation, a.user_id, preview)
assert.match((await createControl(stale)).error, /defaults changed/)
assert.deepEqual(await householdActions(a).createHousehold(null, operation, a.user_id), { missing: true })
transactionAccess("alter table public.household_members add constraint reject_fixture check (false) not valid")
try {
  assert.ok((await createControl()).error)
  transactionAccess(`do $$ begin
    if exists (select from public.households where name = 'Disposable control')
      or exists (select from private.household_creations where request_id = '${operation}')
    then raise exception 'partial creation'; end if;
  end $$;`)
} finally {
  transactionAccess("alter table public.household_members drop constraint reject_fixture")
}
const [temporary, duplicate] = await Promise.all([createControl(), createControl()])
assert.deepEqual(duplicate, temporary)
assert.deepEqual(await createControl(stale), temporary)
assert.deepEqual(await householdActions(a).createHousehold(null, operation, a.user_id), temporary)
assert.ok((await householdActions(a).createHousehold("Changed", operation, a.user_id)).error)
assert.ok(temporary.householdId)
const tempWallet = await insert(a, "wallets", { name: "Temporary" })
const tempTxn = await insert(a, "transactions", {
  household_id: temporary.householdId, wallet_id: tempWallet.id, amount_minor: 1,
})
await result(a.db.from("wallets").delete().eq("id", tempWallet.id).select().single())
assert.equal((await result(a.db.from("transactions").select("wallet_id").eq("id", tempTxn.id).single())).wallet_id, null)
assert.deepEqual(await householdActions(a).deleteHousehold(temporary.householdId), { success: true })
assert.deepEqual(await result(a.db.from("transactions").select().eq("id", tempTxn.id)), [])
assert.deepEqual(await createControl(), { unavailable: true })
const leaveId = crypto.randomUUID()
const leaveControl = () => householdActions(a).createHousehold("Leave control", leaveId, a.user_id)
const leaving = await leaveControl()
await join(shared, { ...a, household_id: leaving.householdId })
assert.deepEqual(await householdActions(a).leaveHousehold(leaving.householdId), { success: true })
assert.deepEqual(await leaveControl(), { unavailable: true })
assert.equal(await a.readers.getHousehold(leaving.householdId), null)
transactionAccess(`delete from public.households where id = '${leaving.householdId}'`)
console.log("Household permissions, atomic rollback, duplicate, departure and deletion replay passed")

const { checkPayments } = await import("../../src/modules/debts/tests/payments.mjs")
await checkPayments({ a, b, shared, walletA, walletB, privateA, privateDebt,
  result, denied, insert, dates, money, project })

const { checkReceipts } = await import("../../src/modules/receipts/tests/receipts.mjs")
await checkReceipts({ a, b, c, shared, walletA, walletB, privateA, own, envelope,
  foreignEnvelope, result, denied, insert, dates, money, project })
// Dedicated account keeps the financial baseline independent of template writes.
const starter = await signup("starter")
const { applyStarter } = loadLibrary("../modules/budgeting/apply-starter", {
  ...starter.modules, "@/lib/money": money, "./starter": loadLibrary("../modules/budgeting/starter"),
  "node:crypto": await import("node:crypto"), "next/cache": { revalidatePath() {} },
})
const save = (...names) => applyStarter(starter.user_id, starter.household_id, "BHD",
  names.map(name => ({ name, limit: "12.345" })))
const categories = () => result(starter.db.from("envelopes").select("*"))
const cash = async () => Promise.all(["wallets", "transactions"].map(table =>
  result(starter.db.from(table).select("*"))))
const beforeStarter = await cash()
const row = [{ name: "Transport", limit: "10" }]
await assert.rejects(applyStarter(starter.user_id, a.household_id, "BHD", row))
await assert.rejects(applyStarter(a.user_id, starter.household_id, "BHD", row))
await assert.rejects(applyStarter(starter.user_id, starter.household_id, "USD", row))
await assert.rejects(save("Rent", " ＲＥＮＴ "))
await assert.rejects(applyStarter(starter.user_id, starter.household_id, "BHD",
  [{ name: "Limit", limit: "0.0001" }]))
assert.equal((await categories()).length, 0)
const groups = [["Rent", "Food shop"], ["Books", " food  SHOP "]]
await Promise.allSettled(groups.map(names => save(...names)))
for (const names of groups) await save(...names)
assert.equal(await save("Rent", "Books", "Food shop"), 0)
const saved = await categories()
assert.equal(saved.length, 3)
assert.ok(saved.every(e => e.monthly_limit_minor === 12345 && e.household_id === starter.household_id))
await result(starter.db.from("envelopes").update({ name: "Housing", monthly_limit_minor: 20000 })
  .eq("name", "Rent").select().single())
await result(starter.db.from("envelopes").update({ archived_at: new Date().toISOString() })
  .eq("name", "Books").select().single())
await assert.rejects(save("Rent", "Other"))
await assert.rejects(save("Books"))
assert.equal(await save("housing"), 0)
assert.equal((await categories()).length, 3)
assert.equal((await categories()).find(e => e.name === "Housing").monthly_limit_minor, 20000)
assert.deepEqual(await cash(), beforeStarter)
console.log("Starter overlap, replay, collisions, scope and cash invariants passed")

const { checkTransfers, checkLongWallet } = await import("../../src/modules/ledger/tests/transfers.mjs")
await checkTransfers({ a, b, shared, money, spending, budget, insert, result, transactionAccess })

await checkLongWallet({ actor: await signup("long-wallet"), result })

const { checkActivity } = await import("../../src/modules/ledger/tests/activity.mjs")
await checkActivity({ a, b, shared, walletA, walletB, envelope, dates, money, insert, result })

if (demo) {
  await demo.prompt("reset")
  demo.close()
}
