import { checkExport } from "./export.mjs"
import assert from "node:assert/strict"
import { z } from "zod"
import { loadLibrary } from "../../../../tests/load-library.mjs"

export async function checkActivity({ a, b, shared, walletA, walletB, envelope, dates, money, insert, result }) {
  const activity = actor => loadLibrary("../modules/ledger/activity", {
    ...actor.modules, zod: { z }, "@/lib/dates": dates, "@/lib/money": money,
  })
  const search = actor => activity(actor).searchActivity
  const all = { kind: "all" }
  const selected = { kind: "household", householdId: a.household_id }
  const receipt = await insert(a, "receipts", { household_id: a.household_id, status: "done" })
  await result(a.db.rpc("approve_receipt", {
    p_household: a.household_id, p_receipt: receipt.id, p_currency: "BHD",
    p_merchant: 'Oldest, "100%_*"', p_total: 12345, p_occurred_at: "2001-01-01T22:00:00Z",
    p_rows: [{ amount_minor: 12345, wallet_id: walletA.id, envelope_id: envelope.id }],
  }))
  const oldest = await result(a.db.from("transactions").select().eq("receipt_id", receipt.id).single())
  for (const [actor, wallet, currency, minor] of [[a, walletA, "BHD", 12340], [b, walletB, "USD", 1234]]) {
    await result(actor.db.from("transactions").insert(Array.from({ length: 155 }, (_, i) => ({
      household_id: actor.household_id, user_id: actor.user_id, currency_code: currency,
      type: "expense", wallet_id: wallet.id, amount_minor: minor, note: "History fixture",
      merchant: i === 0 ? '  =1+1, "test"\r\nnext' : null,
      occurred_at: i < 80 ? "2002-01-01T22:00:00.000001Z" : "2002-01-01T22:00:00.000002Z",
    }))))
  }
  const archived_at = "2003-01-01T00:00:00Z"
  // More matching envelope names than the standard PostgREST row cap.
  // Write a referenced match after the first thousand unused names.
  await result(a.db.from("envelopes").insert(Array.from({ length: 1001 }, (_, i) => ({
    household_id: a.household_id, user_id: a.user_id, currency_code: "BHD",
    name: envelope.name + " archive " + i, archived_at,
  }))))
  const last = await insert(a, "envelopes", { household_id: a.household_id, name: envelope.name + " last" })
  const lateMatch = await insert(a, "transactions", {
    household_id: a.household_id, type: "expense", amount_minor: 111,
    envelope_id: last.id, occurred_at: "2003-01-01T00:00:00Z",
  })
  for (const [table, item] of [["wallets", walletA], ["envelopes", envelope], ["envelopes", last]]) {
    await result(a.db.from(table).update({ archived_at }).eq("id", item.id).select().single())
  }
  const references = actor => activity(actor).activityReferences
  for (const scope of [all, selected]) {
    const options = await references(shared)(scope)
    assert.equal(options.wallets.find(w => w.id === walletA.id)?.name, walletA.name + " (archived)")
    assert.equal(options.envelopes.find(e => e.id === envelope.id)?.name, envelope.name + " (archived)")
    assert.ok(!options.wallets.some(w => w.id === walletB.id))
    assert.ok(!options.envelopes.some(e => e.name.startsWith(envelope.name + " archive ")))
    assert.ok(!(await shared.readers.getEnvelopes(scope)).some(e => e.id === envelope.id))
  }
  assert.ok(!(await shared.readers.getWallets()).some(w => w.id === walletA.id))
  const excluded = await references(b)(all)
  assert.ok(!excluded.wallets.some(w => w.id === walletA.id))
  assert.ok(!excluded.envelopes.some(e => e.id === envelope.id))
  await assert.rejects(references(b)(selected))
  console.log("Archived references isolated from write options and excluded households")
  const read = search(shared)
  for (const scope of [all, selected]) {
    let reference = shared.db.from("transactions").select("id").not("currency_code", "is", null)
      .order("occurred_at", { ascending: false }).order("id", { ascending: false })
    if (scope === selected) reference = reference.eq("household_id", a.household_id)
    const expected = (await result(reference)).map(t => t.id)
    assert.equal(expected.at(-1), oldest.id)
    for (const params of [{}, { q: "history FIXTURE", min: "12.34", max: "12.340" }]) {
      const seen = []
      let page = await read(scope, params)
      while (true) {
        seen.push(...page.transactions.map(t => t.id))
        assert.ok(seen.length <= expected.length)
        if (!page.next) break
        page = await read(scope, Object.fromEntries(new URLSearchParams(page.next)))
      }
      if (!params.q) assert.deepEqual(seen, expected)
      else assert.equal(new Set(seen).size, scope === all ? 310 : 155)
    }
    const matches = await read(scope, { q: envelope.name, envelope: last.id })
    assert.deepEqual(matches.transactions.map(t => t.id), [lateMatch.id])
    const filters = { q: 'oldest, "100%_*"', envelope: envelope.id, wallet: walletA.id,
      member: a.user_id, type: "expense", from: "2001-01-02", to: "2001-01-02", min: "12.345", max: "12.345" }
    assert.deepEqual((await read(scope, filters)).transactions.map(t => t.id), [oldest.id])
    assert.equal((await read(scope, { ...filters, q: envelope.name })).transactions[0].id, oldest.id)
    for (const link of [{ transaction_id: oldest.id }, { receipt_id: receipt.id }]) {
      assert.equal((await read(scope, link)).linked.id, oldest.id)
      assert.equal((await search(b)(all, link)).linked, undefined)
    }
  }
  assert.equal((await read(all, { q: "History fixture", min: "12.341" })).transactions.length, 0)
  assert.equal((await search(b)(all, { q: "Oldest", household: a.household_id })).transactions.length, 0)
  await assert.rejects(search(b)(selected, {}))
  assert.equal(await read(all, { after: "invalid" }), null)
  await checkExport({ a, b, shared, activity, money, dates, result, selected, all, oldest })
  console.log("Activity traversal, filters, oldest links and isolation passed")
}
