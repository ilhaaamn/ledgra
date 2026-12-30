import { loadPostingAction } from "../../../../tests/load-library.mjs"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"

export async function checkReceipts({ a, b, c, shared, walletA, walletB, privateA, own,
  envelope, foreignEnvelope, result, denied, insert, dates, money, project }) {
  // fixtures.mjs verified the isolated Docker project and loopback endpoint.
  const sql = input => execFileSync("docker", ["exec", "-i", "supabase_db_" + project,
    "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8" }).trim()
  const h = a.household_id
  const receipt = await insert(a, "receipts", { household_id: h, status: "done" })
  const row = (amount_minor, wallet_id = null, envelope_id = null) =>
    ({ amount_minor, wallet_id, envelope_id })
  const request = {
    p_household: h, p_receipt: receipt.id, p_total: 12345, p_merchant: "Market",
    p_currency: "BHD", p_occurred_at: "2026-09-01T00:00:00Z",
    p_rows: [row(7000, walletA.id, envelope.id), row(1000, own.id, envelope.id), row(4345, own.id)],
  }
  const rpc = (changes = {}, actor = shared) =>
    actor.db.rpc("approve_receipt", { ...request, ...changes })
  const linked = () => result(a.db.from("transactions").select().eq("receipt_id", receipt.id))
  const status = async () => (await result(a.db.from("receipts").select().eq("id", receipt.id).single())).status
  const balance = async () => (await a.readers.getWalletsWithBalance()).find(w => w.id === walletA.id).available_minor
  const before = await balance()
  await denied(shared.db.from("transactions").insert(request.p_rows.map(r => ({
    ...r, user_id: shared.user_id, household_id: h, receipt_id: receipt.id,
    source: "receipt", type: "expense", currency_code: "BHD",
  }))))
  await denied(shared.db.from("receipts").update({ status: "approved" }).eq("id", receipt.id))
  await denied(rpc({}, c))
  await denied(rpc({ p_rows: [row(12345, privateA.id)] }))
  await denied(rpc({ p_rows: [row(12345, null, foreignEnvelope.id)] }))
  for (const invalid of [
    { p_currency: "USD" }, { p_total: 12344 }, { p_rows: [] },
    { p_rows: [row(-1), row(12346)] }, { p_rows: [row(12344.5), row(0.5)] },
    { p_rows: [{ ...row(12345), user_id: a.user_id }] },
  ]) assert.ok((await rpc(invalid)).error)
  assert.deepEqual(await linked(), [])
  assert.equal(await status(), "done")

  sql(`create function private.test_split() returns trigger language plpgsql as $$
      begin
        if new.amount_minor = 1000 then raise exception 'Injected second split'; end if;
        return new;
      end $$;
      create trigger test_split before insert on public.transactions for each row
        when (new.receipt_id = '${receipt.id}') execute function private.test_split();`)
  assert.match((await rpc()).error.message, /Injected second split/)
  assert.deepEqual(await linked(), [])
  assert.equal(await balance(), before)
  assert.equal(await status(), "done")
  // Leave time for the Docker psql probe to start even on a busy local engine.
  sql(`create or replace function private.test_split() returns trigger language plpgsql as $$
    begin perform pg_sleep(1); return new; end $$;`)

  const concurrent = Promise.all([result(rpc()), result(rpc())])
  let blocked = false
  for (let i = 0; i < 12 && !blocked; i++) {
    await new Promise(resolve => setTimeout(resolve, 40))
    blocked = sql("select exists(select from pg_stat_activity where query ilike '%approve_receipt%' and cardinality(pg_blocking_pids(pid)) > 0)") === "t"
  }
  const [first, second] = await concurrent
  sql("drop trigger test_split on public.transactions; drop function private.test_split()")
  assert.ok(blocked, "Expected overlapping database requests")
  assert.deepEqual(first, second)
  assert.equal(first.length, 3)
  assert.deepEqual(await result(rpc()), first)
  assert.ok((await rpc({ p_merchant: "Changed" })).error)
  assert.equal(await status(), "approved")
  assert.deepEqual((await linked()).map(t => row(t.amount_minor, t.wallet_id, t.envelope_id))
    .sort((x,y) => y.amount_minor - x.amount_minor), [request.p_rows[0], request.p_rows[2], request.p_rows[1]])
  assert.equal(await balance(), before - 7000)
  for (const state of ["processing", "done", "error"]) {
    assert.ok((await a.db.from("receipts").update({ status: state }).eq("id", receipt.id)).error)
  }
  assert.equal(await status(), "approved")
  assert.equal((await a.readers.getRecentTransactions(100, undefined, { kind: "household", householdId: h })).filter(t => first.includes(t.id)).length, 3)

  // Reproduce processor writes as service_role (temporary grants rolled back).
  sql(`begin;
    grant select, update on public.receipts to service_role;
    set local role service_role;
    do $$ begin
      update public.receipts set status = 'done' where id = '${receipt.id}';
      raise exception 'Unexpected reopen';
    exception when raise_exception then
      if sqlerrm <> 'Cannot reopen receipt' then raise; end if;
    end $$;
    rollback;`)
  const legacy = await insert(a, "receipts", { household_id: h, status: "done" })
  sql(`insert into public.transactions
    (user_id, household_id, type, source, receipt_id, currency_code, amount_minor)
    select '${a.user_id}', '${h}', 'expense', 'receipt', '${legacy.id}', 'BHD', 12345
    from generate_series(1,2)`)
  const history = () => result(a.db.from("transactions").select().eq("receipt_id", legacy.id).order("id"))
  const original = await history()
  assert.equal(original.length, 2)
  assert.match((await rpc({ p_receipt: legacy.id })).error.message, /requires review/)
  assert.deepEqual(await history(), original)
  assert.equal((await result(a.db.from("receipts").select().eq("id", legacy.id).single())).status, "done")

  // The real form action, including parsing, allocation and revalidation.
  for (const [actor, wallet, amount, minor] of [[a, walletA, "12.345", 12345], [b, walletB, "12.34", 1234]]) {
    const household_id = actor.household_id
    const r = await insert(actor, "receipts", { household_id, status: "done" })
    const paths = []
    const actions = loadPostingAction("receipts", {
      "@/lib/money": money, "@/lib/dates": dates, ...actor.modules,
      "next/cache": { revalidatePath: path => paths.push(path) },
    })
    const form = new FormData()
    form.set("receipt_id", r.id)
    form.set("amount", amount)
    form.set("occurred_at", "2026-09-02")
    form.set("wallet_splits", JSON.stringify([{ wallet_id: wallet.id, amount }]))
    if (actor === a) form.set("item_categories", JSON.stringify([{ envelope_id: envelope.id, amount_minor: 8000 }]))
    const approve = () => actions.approveReceipt(household_id, form)
    await approve() // Discard the committed response.
    assert.equal((await approve()).error, null)
    const refresh = ["/receipts", "/dashboard", "/wallets", "/transactions"]
    assert.deepEqual(paths, [...refresh, ...refresh])
    const read = () => result(actor.db.from("transactions").select().eq("receipt_id", r.id))
    const posted = await read()
    assert.equal(posted.length, actor === a ? 2 : 1)
    for (const row of posted) {
      assert.equal(row.source, "receipt")
      assert.equal(row.user_id, actor.user_id)
      assert.equal(row.wallet_id, wallet.id)
      assert.equal(Date.parse(row.occurred_at), Date.parse(actor === a ? "2026-09-01T21:00Z" : "2026-09-02T04:00Z"))
    }
    assert.equal(posted.reduce((n,t) => n + t.amount_minor, 0), minor)
    await result(actor.db.from("transactions").delete().eq("id", posted[0].id).select().single())
    assert.equal((await approve()).error, null)
    assert.equal((await read()).length, posted.length - 1)
  }
  console.log("Atomic receipt splits, lock contention, rollback, permissions and replay passed")
}
