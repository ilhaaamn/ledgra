import assert from "node:assert/strict"
import { loadLibrary } from "../../../../tests/load-library.mjs"

// Parse the quoted format independently, including embedded CRLF and doubled quotes.
function records(text) {
  const rows = []
  let fields = []
  let offset = 0
  for (const m of text.matchAll(/"((?:[^"]|"")*)"(,|\r\n)/g)) {
    assert.equal(m.index, offset)
    offset += m[0].length
    fields.push(m[1].replaceAll('""', '"'))
    if (m[2] === "\r\n") {
      assert.equal(fields.length, 14)
      rows.push(fields)
      fields = []
    }
  }
  assert.equal(offset, text.length)
  assert.equal(rows.shift()[0], "Transaction ID")
  return rows
}

export async function checkExport({ a, b, shared, activity, money, dates, result, selected, all, oldest }) {
  async function download(actor, scope, filters) {
    // Next.js request cookies are unavailable once the handler returns.
    let inRequest = true
    const identity = "@/modules/identity/queries"
    const reader = activity({ modules: { ...actor.modules, [identity]: {
      requireUser() {
        assert.ok(inRequest, "Stream attempted to reopen the request session")
        return actor.modules[identity].requireUser()
      },
    } } })
    const { exportActivity } = loadLibrary("../modules/ledger/export", {
      ...actor.modules, "./activity": reader, "./csv": loadLibrary("../modules/ledger/csv"),
      "@/lib/money": money, "@/lib/dates": dates,
    })
    const response = await exportActivity(new Request("http://localhost/transactions/export", {
      method: "POST", body: new URLSearchParams(filters),
    }), scope)
    inRequest = false
    return response
  }
  const filters = { q: "History fixture", type: "expense", min: "12.34", max: "12.340" }
  const cursor = (await activity(shared).searchActivity(all, filters)).next
  for (const [actor, scope, count] of [[shared, all, 310], [shared, selected, 155], [b, all, 155]]) {
    const response = await download(actor, scope, cursor)
    assert.equal(response.status, 200)
    assert.match(response.headers.get("content-disposition"), /attachment/)
    assert.match(response.headers.get("cache-control"), /no-store/)
    const rows = records(await response.text())
    let query = actor.db.from("transactions").select("id,currency_code,amount_minor,merchant")
      .eq("note", filters.q).order("occurred_at", { ascending: false }).order("id", { ascending: false })
    if (scope === selected) query = query.eq("household_id", a.household_id)
    const expected = await result(query)
    assert.equal(rows.length, count)
    assert.deepEqual(rows.map(row => row[0]), expected.map(t => t.id))
    for (const code of ["USD", "BHD"]) {
      const group = rows.filter(row => row[7] === code)
      const source = expected.filter(t => t.currency_code === code)
      assert.equal(group.length, source.length)
      assert.equal(group.reduce((sum, row) => sum + Number(row[9]), 0),
        source.reduce((sum, t) => sum + t.amount_minor, 0))
      for (const [index, row] of group.entries()) {
        assert.equal(row[8], code === "USD" ? "12.34" : "12.340")
        assert.equal(row[1], code === "USD" ? "2002-01-01" : "2002-01-02")
        assert.equal(row[10], source[index].merchant ? "'" + source[index].merchant : "")
        if (actor === shared) assert.equal(row[13], code === "BHD" ? "Shared (archived)" : "Unavailable")
      }
    }
    assert.ok(rows.some(row => row[10] === "'  =1+1, \"test\"\r\nnext"))
  }
  const [old] = records(await (await download(shared, selected, {
    q: "Oldest", wallet: oldest.wallet_id, envelope: oldest.envelope_id, member: a.user_id,
    from: "2001-01-02", to: "2001-01-02", transaction_id: crypto.randomUUID(),
  })).text())
  assert.equal(old[0], oldest.id)
  assert.equal(old[12], "Groceries (archived)")
  assert.equal(old[13], "Shared (archived)")
  assert.equal((await download(b, selected, {})).status, 404)
  for (const [actor, scope, household] of [[b, all, a.household_id], [shared, selected, b.household_id]]) {
    assert.deepEqual(records(await (await download(actor, scope, { household, after: "bad" })).text()), [])
  }
  assert.equal((await download(shared, all, { household: "invalid" })).status, 400)
  assert.equal((await download(shared, all, [["household", a.household_id], ["household", b.household_id]])).status, 400)
  console.log("Activity CSV: 310 rows, two currencies, equal timestamps, exact totals, escaping and isolation passed")
}
