import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import * as React from "react"
import * as jsx from "react/jsx-runtime"
import ts from "typescript"
import { loadLibrary } from "./load-library.mjs"

// Exercise the page-to-screen boundary without a Next request or a database.
function loadComponent(path, imports) {
  const source = readFileSync(new URL("../src/" + path + ".tsx", import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    },
  })
  const exports = {}
  new Function("require", "exports", outputText)(key => {
    assert.ok(Object.hasOwn(imports, key), key)
    return imports[key]
  }, exports)
  return exports
}

function find(element, type) {
  if (!React.isValidElement(element)) return
  if (element.type === type) return element.props
  return React.Children.toArray(element.props.children).map(child => find(child, type)).find(Boolean)
}

test("Activity keeps the receipt opener and filters on the same scoped rows", async () => {
  const ledgers = [{ id: "a", currency_code: "BHD" }, { id: "b", currency_code: "USD" }]
  const members = [{ user_id: "user", display_name: "Member" }]
  const { soleLedger } = loadLibrary("../modules/households/queries", { "@/modules/identity/queries": {} })
  const imports = {
    react: React, "react/jsx-runtime": jsx,
    "@/lib/money": { decimalsFor: code => code === "BHD" ? 3 : 2 },
    "@/modules/households/queries": {
      soleLedger, getHouseholds: () => ledgers,
      getHousehold: id => ledgers.find(h => h.id === id),
      getHouseholdMembersWithProfiles: () => members,
    },
    "@/modules/ledger/queries": {
      getRecentTransactions: (_, __, scope) => ledgers.filter(h => scope.kind === "all" || scope.householdId === h.id),
    },
    "@/modules/budgeting/queries": { getEnvelopes: scope => [scope] },
    "@/modules/wallets/queries": { getWallets: () => [] },
    "@/components/transactions/activity-filters": { ActivityFilters: "filters" },
    "@/components/transactions/transaction-dialog": { TransactionDialogButton: "add" },
    "@/components/transactions/transaction-sheet-opener": { TransactionSheetOpener: "opener" },
  }
  imports["@/components/transactions/activity-screen"] = loadComponent("components/transactions/activity-screen", imports)
  for (const scoped of [false, true]) {
    const route = scoped ? "[householdId]/" : ""
    const page = loadComponent("app/(app)/" + route + "transactions/page", imports).default
    const screen = await page({ params: Promise.resolve(scoped ? { householdId: "a" } : {}) })
    const view = await screen.type(screen.props)
    const filters = find(view, "filters")
    assert.deepEqual(filters.transactions, scoped ? [ledgers[0]] : ledgers)
    assert.equal(find(view, "opener").transactions, filters.transactions)
    assert.equal(filters.members, scoped ? members : undefined)
    assert.equal(filters.households, scoped ? undefined : ledgers)
    assert.deepEqual(filters.envelopes, [scoped ? { kind: "household", householdId: "a" } : { kind: "all" }])
    assert.equal(find(view, "add").householdId, scoped ? "a" : "")
  }
})
