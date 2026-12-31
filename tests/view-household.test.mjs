import test from "node:test"
import assert from "node:assert/strict"
import { loadLibrary } from "./load-library.mjs"

const households = [{ id: "11111111-abcd", name: "Personal" }, { id: "22222222-abcd", name: "Personal" }]
function view(path, query, householdId) {
  return loadLibrary("../modules/households/ui/use-view-household", {
    "next/navigation": {
      useParams: () => ({ householdId }),
      usePathname: () => path,
      useSearchParams: () => new URLSearchParams(query),
    },
  }).useViewHousehold(households)
}

test("household context respects scoped paths and only supported filters", () => {
  const [a, b] = households
  const filter = "household=" + b.id
  assert.equal(view("/dashboard", ""), null)
  for (const path of ["/dashboard", "/debts", "/envelopes", "/setup"]) {
    assert.equal(view(path, filter), b.id)
    assert.equal(view(path, "household=unknown"), undefined)
    assert.equal(view(path, filter + "&" + filter), undefined)
  }
  assert.equal(view("/transactions", filter), null)
  assert.equal(view("/" + a.id + "/transactions", filter, a.id), a.id)
  assert.equal(view("/unknown/dashboard", filter, "unknown"), undefined)
})

test("duplicate household names stay distinguishable even with matching short IDs", () => {
  const { householdLabel } = loadLibrary("../modules/households/view-label")
  const [a, b] = households
  assert.equal(householdLabel(a, [a]), "Personal")
  assert.notEqual(householdLabel(a, households), householdLabel(b, households))
  const other = { ...a, id: "11111111-efgh" }
  assert.notEqual(householdLabel(a, [a, other]), householdLabel(other, [a, other]))
})
