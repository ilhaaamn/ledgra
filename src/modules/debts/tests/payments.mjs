import { loadPostingAction } from "../../../../tests/load-library.mjs"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"

export async function checkPayments({ a, b, shared, walletA, walletB, privateA, privateDebt,
  result, denied, insert, dates, money, project }) {
  // The caller verified the disposable project's Docker port and API URL.
  // SQL is for fault injection only. All writes below use ordinary sessions.
  function sql(command) {
    execFileSync("docker", ["exec", "-i", "supabase_db_" + project,
      "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], { input: command })
  }
  const h = a.household_id
  function plan(actor = a, extra = {}) {
    const unit = actor === a ? 1000 : 100
    return insert(actor, "debts", {
      household_id: actor.household_id, name: "Plan", creditor: "Shop", kind: "installment",
      total_amount_minor: 500 * unit, remaining_minor: 500 * unit,
      installment_count: 5, installment_amount_minor: 100 * unit, ...extra,
    })
  }
  function request(debt, amount, wallet = null) {
    return {
      p_household: debt.household_id, p_debt: debt.id, p_request: crypto.randomUUID(),
      p_amount: amount, p_wallet: wallet, p_currency: debt.currency_code,
      p_occurred_at: "2026-08-04T00:00:00Z",
    }
  }
  const pay = (q, actor = a) => actor.db.rpc("record_debt_payment", q)
  const reverse = (debt, id, actor = a) => actor.db.rpc("reverse_debt_payment", {
    p_debt: debt.id, p_transaction: id,
  })
  async function check(debt, amount, paid, count, actor = a) {
    const row = await result(actor.db.from("debts").select().eq("id", debt.id).single())
    const entries = await result(actor.db.from("transactions").select().eq("debt_id", debt.id))
    assert.deepEqual([row.remaining_minor, row.installments_paid, entries.length], [amount, paid, count])
    assert.equal(entries.reduce((s, t) => s + t.amount_minor, 0), debt.remaining_minor - amount)
  }

  // Real server actions, wallet and Activity readers.
  for (const [actor, wallet, factor] of [[a, walletA, 1000], [b, walletB, 100]]) {
    const paths = []
    const imports = {
      "@/lib/dates": dates, "@/lib/money": money, ...actor.modules,
      "next/cache": { revalidatePath: path => paths.push(path) },
    }
    const { recordDebtPayment } = loadPostingAction("debts", imports)
    const { deleteTransaction } = loadPostingAction("transactions", imports)
    const debt = await plan(actor)
    const balance = async () => (await actor.readers.getWalletsWithBalance())
      .find(w => w.id === wallet.id).available_minor
    const period = dates.parseDateRange("2026-08-01", "2026-08-31")
    const expense = async () => (await actor.readers.getMonthlyTotals(period, debt.household_id)).expense
    const baseline = await expense()
    const before = await balance()
    const fd = new FormData()
    fd.set("request_id", crypto.randomUUID())
    fd.set("amount", "100")
    fd.set("currency_code", debt.currency_code)
    fd.set("wallet_id", wallet.id)
    fd.set("occurred_at", "2026-08-04")
    const submit = () => recordDebtPayment(debt.household_id, debt.id, fd)
    const first = await submit()
    assert.ok(first.ok, first.error)
    assert.deepEqual(paths, ["/debts", `/${debt.household_id}/debts`, "/dashboard",
      `/${debt.household_id}/dashboard`, "/transactions", `/${debt.household_id}/transactions`, "/wallets"])
    assert.deepEqual(await submit(), first)
    await check(debt, 400 * factor, 1, 1, actor)
    assert.equal(await expense(), baseline + 100 * factor)
    assert.equal(await balance(), before - 100 * factor)
    const activity = await actor.readers.getRecentTransactions(50, undefined, { kind: "household", householdId: debt.household_id })
    assert.equal(activity.filter(t => t.debt_id === debt.id && t.id === first.id).length, 1)
    const row = activity.find(t => t.id === first.id)
    assert.equal(row.source, "manual")
    assert.equal(row.user_id, actor.user_id)
    assert.equal(row.wallet_id, wallet.id)
    assert.equal(Date.parse(row.occurred_at), Date.parse(actor === a ? "2026-08-03T21:00Z" : "2026-08-04T04:00Z"))
    assert.equal((await actor.readers.getDebts({ kind: "household", householdId: debt.household_id }))
      .find(d => d.id === debt.id).remaining_minor, 400 * factor)
    assert.equal((await deleteTransaction(first.id)).ok, false)
    assert.ok((await deleteTransaction(first.id, debt.id)).ok)
    assert.ok((await deleteTransaction(first.id, debt.id)).ok)
    assert.equal((await submit()).ok, false)
    await check(debt, 500 * factor, 0, 0, actor)
    assert.equal(await balance(), before)
    assert.equal(await expense(), baseline)
    const ordinary = await insert(actor, "transactions", {
      household_id: debt.household_id, type: "expense", amount_minor: 1,
    })
    assert.ok((await deleteTransaction(ordinary.id)).ok)
    assert.deepEqual(await result(actor.db.from("transactions").select().eq("id", ordinary.id)), [])
  }

  const opening = await plan(a, { remaining_minor: 360000 })
  await check(opening, 360000, 1, 0)
  const carry = await result(pay(request(opening, 60000)))
  await check(opening, 300000, 2, 1)
  await result(reverse(opening, carry))
  await check(opening, 360000, 1, 0)
  const fresh = await plan()
  const edited = await result(a.db.from("debts").update({ remaining_minor: 360000 })
    .eq("id", fresh.id).select().single())
  await check(edited, 360000, 1, 0)

  const partial = await plan()
  const first = await result(pay(request(partial, 40000)))
  await check(partial, 460000, 0, 1)
  const second = await result(pay(request(partial, 60000)))
  await check(partial, 400000, 1, 2)
  await result(reverse(partial, first))
  await check(partial, 440000, 0, 1)
  await result(reverse(partial, second))
  await check(partial, 500000, 0, 0)

  const race = await plan()
  const q = request(race, 100000, walletA.id)
  const ids = await Promise.all([result(pay(q)), result(pay(q))])
  assert.equal(ids[0], ids[1])
  assert.equal((await pay({ ...q, p_amount: 1 })).error?.code, "P1503")
  // A second household member retries the same lost response in a shared tab.
  assert.equal((await pay(q, shared)).error?.code, "P1503")
  await denied(pay(q, b))
  await denied(reverse(race, ids[0], b))
  await denied(pay(request(race, 1000, privateA.id), shared))
  await denied(pay(request(privateDebt, 1), shared))
  await denied(a.db.from("transactions").update({ amount_minor: 1 }).eq("id", ids[0]))
  await denied(a.db.from("transactions").delete().eq("id", ids[0]))
  await denied(a.db.from("debts").update({ remaining_minor: 1 }).eq("id", race.id))
  await denied(a.db.from("debts").delete().eq("id", race.id))
  await result(a.db.from("debts").update({ name: "Renamed" }).eq("id", race.id).select().single())
  await check(race, 400000, 1, 1)
  await Promise.all([result(reverse(race, ids[0])), result(reverse(race, ids[0], shared))])
  await check(race, 500000, 0, 0)
  await Promise.all([a, shared].map(actor => result(pay(request(race, 100000), actor))))
  await check(race, 300000, 2, 2)
  const competing = await plan()
  const attempts = await Promise.all([a, shared].map(actor => pay(request(competing, 300000), actor)))
  assert.equal(attempts.filter(r => r.error?.code === "P1501").length, 1)
  assert.equal(attempts.filter(r => r.data).length, 1)
  await check(competing, 200000, 3, 1)
  for (const amount of [0, -1, 200001]) assert.ok((await pay(request(competing, amount))).error)
  await check(competing, 200000, 3, 1)
  const short = await plan(a, { total_amount_minor: 450000, remaining_minor: 450000 })
  await result(pay(request(short, 400000)))
  const payoff = await result(pay(request(short, 50000)))
  await check(short, 0, 5, 2)
  await result(reverse(short, payoff))
  await check(short, 50000, 4, 1)

  const fault = await plan()
  const attempt = request(fault, 100000)
  async function failDuring(operation) {
    sql(`create function public.fail_balance() returns trigger language plpgsql as $$
      begin raise exception 'fixture balance failure'; end $$;
      create trigger fail_balance before update of remaining_minor on public.debts
        for each row execute function public.fail_balance();`)
    try {
      assert.equal((await operation()).error?.message, "fixture balance failure")
    } finally {
      sql("drop trigger fail_balance on public.debts; drop function public.fail_balance();")
    }
  }
  await failDuring(() => pay(attempt))
  await check(fault, 500000, 0, 0)
  const retry = await result(pay(attempt))
  await failDuring(() => reverse(fault, retry))
  await check(fault, 400000, 1, 1)
  await result(reverse(fault, retry))
  await check(fault, 500000, 0, 0)
  assert.equal(fault.household_id, h)
  console.log("Atomic payments, retries, concurrent submissions and rollback passed")
}
