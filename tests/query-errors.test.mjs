import assert from "node:assert/strict"
import test from "node:test"
import { loadLibrary } from "./load-library.mjs"

test("a failed profile lookup cannot create a profile or leak database details", async () => {
  let inserts = 0
  let error = { message: "private database detail" }
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: () => ({ data: null, error }),
    insert() { inserts++; return query },
    single: () => ({ data: { id: "viewer" }, error: null }),
  }
  const db = {
    auth: { getUser: () => ({ data: { user: { id: "viewer" } } }) },
    from: () => query,
  }
  const { getProfile } = loadLibrary("../modules/identity/queries", {
    "@/lib/supabase/server": { createClient: () => db },
    "next/navigation": {},
  })
  await assert.rejects(getProfile(), { message: "Could not load data." })
  assert.equal(inserts, 0)
  error = null
  assert.deepEqual(await getProfile(), { id: "viewer" })
  assert.equal(inserts, 1)
})
