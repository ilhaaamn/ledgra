import test from "node:test"
import assert from "node:assert/strict"
import { initial, progressKey, reconcile, restore } from "../src/modules/setup/progress.ts"

test("progress survives reload and dismissal only for the same account", () => {
  const household = crypto.randomUUID()
  const saved = { step: "Expense", skipped: ["Wallet"], household, status: "dismissed" }
  const storage = new Map([[progressKey("a"), JSON.stringify(saved)]])
  assert.deepEqual(restore(storage.get(progressKey("a"))), saved)
  assert.deepEqual(restore(storage.get(progressKey("b"))), initial)
  assert.deepEqual(reconcile(saved, [household]), saved)
})

test("scope changes and departed memberships require another explicit choice", () => {
  const saved = { ...initial, step: "Expense", household: crypto.randomUUID() }
  for (const ids of [[], [crypto.randomUUID()]]) {
    assert.deepEqual(reconcile(saved, ids), { ...initial, step: "Household" })
  }
  assert.equal(reconcile({ ...saved, household: null }, [saved.household]).step, "Household")
})

test("malformed checkpoints and unexpected draft fields are discarded", () => {
  for (const raw of ["{", "null", JSON.stringify({ ...initial, draft: "test" }),
    JSON.stringify({ ...initial, household: "invalid" })]) {
    assert.deepEqual(restore(raw), initial)
  }
})
