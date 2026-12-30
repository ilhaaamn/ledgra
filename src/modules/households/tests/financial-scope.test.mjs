import assert from "node:assert/strict"
import test from "node:test"
import { loadLibrary } from "../../../../tests/load-library.mjs"

const scope = loadLibrary("../modules/households/scope")

function fixture(members, households) {
  const supabase = {
    from(table) {
      const result = table === "household_members" ? members : households
      return { select: () => ({
        eq: () => result,
        in: () => ({ order: () => result }),
      }) }
    },
  }
  return loadLibrary("../modules/households/queries", {
    "@/modules/households/scope": scope,
    "@/modules/identity/queries": { requireUser: () => ({ user: { id: "viewer" }, supabase }) },
  })
}

test("only an omitted route selection reads all, and membership order never chooses a destination", async () => {
  const { readScope, soleLedger } = scope
  const { resolveScope } = fixture({ data: [] })
  const a = { id: "A" }, b = { id: "B" }
  assert.deepEqual(readScope(undefined), { kind: "all" })
  assert.equal(soleLedger([]), undefined)
  assert.equal(soleLedger([a]), a)
  assert.equal(soleLedger([a, b]), undefined)
  assert.equal(soleLedger([b, a]), undefined)
  for (const malformed of ["", "all", null, ["A", "B"]]) {
    await assert.rejects(resolveScope(readScope(malformed)))
  }
  await assert.rejects(resolveScope({ kind: "invalid" }))
})

test("empty, failed and stale membership lookups stay distinct", async () => {
  const all = { kind: "all" }
  assert.deepEqual(await fixture({ data: [] }).resolveScope(all), [])
  const members = { data: [{ household_id: "A" }] }
  const failure = { error: { message: "private detail" } }
  for (const readers of [fixture(failure), fixture(members, failure), fixture(members, { data: [] })]) {
    await assert.rejects(readers.resolveScope(all), { message: "Could not load data." })
  }
})
