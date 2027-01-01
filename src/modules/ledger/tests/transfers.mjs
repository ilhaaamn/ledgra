import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { loadLibrary } from "../../../../tests/load-library.mjs"

export async function checkTransfers({ a, b, shared, money, spending, budget, insert, result, transactionAccess }) {
  const wallet = (name, balance_minor, kind = "cash", fields = {}) =>
    insert(a, "wallets", { name, balance_minor, kind, ...fields })
  const bank = await wallet("Transfer bank", 500000, "bank")
  const cash = await wallet("Transfer cash", 50000)
  const card = await wallet("Transfer card", 0, "credit_card")
  const archived = await wallet("Archived cash", 0, "cash", { archived_at: new Date().toISOString() })
  const usd = await wallet("USD bank", 9000, "bank", { currency_code: "USD" })
  const usdCash = await wallet("USD cash", 0, "cash", { currency_code: "USD" })
  await result(a.db.from("household_wallets").insert({ household_id: a.household_id, wallet_id: bank.id }))
  const params = { p_request: crypto.randomUUID(), p_source: bank.id, p_destination: cash.id,
    p_currency: "BHD", p_amount: 100000 }
  const post = (actor = a, changes = {}) => actor.db.rpc("post_wallet_transfer", { ...params, ...changes })
  const reverse = (actor = a) => actor.db.rpc("reverse_wallet_transfer", { p_request: params.p_request })
  const overview = (actor = a) => actor.readers.getWalletOverview()
  const amount = (state, w) => state.wallets.find(row => row.id === w.id)?.available_minor
  const balances = async (source, destination) => {
    const state = await overview()
    assert.equal(amount(state, bank), source)
    assert.equal(amount(state, cash), destination)
    assert.equal(source + destination, 550000)
    assert.equal(state.wallets.find(w => w.id === bank.id).balance_minor, 500000)
  }
  const operation = name => transactionAccess(readFileSync(
    new URL("../../../../supabase/operations/" + name + "-wallet-transfers.sql", import.meta.url), "utf8"))
  const denied = async query => assert.ok((await query).error)
  const reports = () => Promise.all([
    a.readers.getMonthlyTotals(undefined, a.household_id),
    a.readers.getTrend(undefined, a.household_id),
    a.readers.getEnvelopesWithSpend(undefined, { kind: "household", householdId: a.household_id }),
    a.readers.getRecentTransactions(100, undefined, { kind: "all" }),
    spending.execute({}), spending.execute({ allHouseholds: true }), budget.execute({}),
  ])
  await balances(500000, 50000)
  assert.equal((await overview()).enabled, false)
  await denied(post())
  operation("release")
  assert.equal((await overview()).enabled, true)
  transactionAccess(`do $$ begin
    if exists (
      select from unnest(array['anon','authenticated','service_role']) roles(r)
      where has_table_privilege(r, 'private.wallet_transfers', 'select,insert,update,delete')
        or has_function_privilege(r, 'public.post_wallet_transfer(uuid,uuid,uuid,text,bigint)', 'execute') <> (r = 'authenticated')
        or has_function_privilege(r, 'public.reverse_wallet_transfer(uuid)', 'execute') <> (r = 'authenticated')
        or has_function_privilege(r, 'public.wallet_transfer_state()', 'execute') <> (r = 'authenticated')
    ) then raise exception 'Unexpected transfer privileges'; end if;
  end $$;`)
  const before = await reports()
  const other = await result(shared.db.from("wallets").select("id").eq("user_id", shared.user_id)
    .eq("currency_code", "BHD").is("archived_at", null).limit(1))
  assert.ok(other.length)
  await denied(post(shared, { p_destination: other[0].id }))
  await denied(post(b))
  for (const changes of [{ p_destination: bank.id }, { p_currency: "USD" }, { p_amount: 0 },
    { p_amount: -1 }, { p_amount: 9007199254740991 }, { p_amount: null }, { p_request: null },
    ...[card, archived, usd].map(w => ({ p_destination: w.id }))]) await denied(post(a, changes))
  assert.deepEqual((await overview()).history, [])
  await balances(500000, 50000)

  transactionAccess(`
    create function private.reject_test_transfer() returns trigger language plpgsql as $$
    begin raise exception 'Simulate lost commit'; end; $$;
    create trigger fail_test_transfer after insert on private.wallet_transfers
      for each row execute function private.reject_test_transfer();`)
  try {
    await denied(post())
    await balances(500000, 50000)
    assert.deepEqual((await overview()).history, [])
  } finally {
    transactionAccess("drop function private.reject_test_transfer() cascade")
  }
  const actions = loadLibrary("../modules/ledger/transfers", {
    "next/cache": { revalidatePath() {} }, "@/lib/money": money, ...a.modules,
  })
  const submit = (value = "100.000", account = a.user_id) =>
    actions.postTransfer(account, params.p_request, bank.id, cash.id, "BHD", value)
  assert.ok((await submit("100.0001")).error)
  assert.ok((await submit("100", b.user_id)).error)
  assert.deepEqual(await Promise.all([submit(), submit(), result(post())]),
    [{ status: "posted" }, { status: "posted" }, "posted"])
  await balances(400000, 150000)
  assert.equal((await overview()).history.length, 1)
  const member = await overview(shared)
  assert.equal(amount(member, bank), 400000)
  assert.equal(amount(member, cash), undefined)
  assert.deepEqual(member.history, [])
  assert.equal(amount(await overview(b), bank), undefined)
  await denied(reverse(shared))
  await result(a.db.from("household_wallets").delete().eq("wallet_id", bank.id).select().single())
  assert.equal(amount(await overview(shared), bank), undefined)
  assert.ok(!Object.hasOwn((await result(shared.db.rpc("wallet_transfer_state"))).net, bank.id))
  await result(a.db.from("household_wallets").insert({ household_id: a.household_id, wallet_id: bank.id }))
  await denied(post(a, { p_amount: 1 }))
  await denied(a.db.from("wallets").delete().eq("id", cash.id))
  await denied(a.db.from("wallets").update({ kind: "credit_card" }).eq("id", bank.id))
  await denied(a.db.from("wallets").update({ archived_at: new Date().toISOString() }).eq("id", bank.id))
  await balances(400000, 150000)
  assert.deepEqual(await reports(), before)

  operation("pause")
  await denied(post())
  assert.deepEqual(await Promise.all([result(reverse()), actions.reverseTransfer(a.user_id, params.p_request)]),
    ["reversed", true])
  await balances(500000, 50000)
  assert.ok((await overview()).history[0].reversed_at)
  operation("release")
  assert.equal(await result(post()), "reversed")
  await balances(500000, 50000)
  assert.deepEqual(await reports(), before)
  const key = crypto.randomUUID()
  const dollars = value => actions.postTransfer(a.user_id, key, usd.id, usdCash.id, "USD", value)
  assert.ok((await dollars("12.345")).error)
  assert.equal((await dollars("12.34")).status, "posted")
  assert.equal(amount(await overview(), usdCash), 1234)
  assert.ok(await actions.reverseTransfer(a.user_id, key))
  assert.equal(amount(await overview(), usdCash), 0)
  await result(a.db.from("wallets").delete().eq("id", usdCash.id).select().single())
  assert.equal((await dollars("12.34")).status, "reversed")
  assert.equal(amount(await overview(), usd), 9000)
  console.log("Transfers: 500+50 to 400+150, retries, reversal, gates, authorization, reports and assistant passed")
}

export async function checkLongWallet({ actor, result }) {
  const create = name => result(actor.db.from("wallets").insert({
    user_id: actor.user_id, name, currency_code: "BHD", balance_minor: 0,
  }).select().single())
  const source = await create("Long history")
  const destination = await create("Savings")
  await result(actor.db.from("transactions").insert(Array.from({ length: 1001 }, () => ({
    user_id: actor.user_id, household_id: actor.household_id, type: "income",
    amount_minor: 1, wallet_id: source.id, currency_code: "BHD",
  }))))
  const key = crypto.randomUUID()
  await result(actor.db.rpc("post_wallet_transfer", {
    p_request: key, p_source: source.id, p_destination: destination.id, p_currency: "BHD", p_amount: 1000,
  }))
  const balances = await actor.readers.getWalletsWithBalance()
  assert.equal(balances.find(w => w.id === source.id).available_minor, 1)
  assert.equal(balances.find(w => w.id === destination.id).available_minor, 1000)
  await result(actor.db.rpc("reverse_wallet_transfer", { p_request: key }))
  assert.equal((await actor.readers.getWalletsWithBalance()).find(w => w.id === source.id).available_minor, 1001)
  console.log("Wallet transfer includes all 1001 ordinary postings")
}
