import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import * as React from "react"
import * as jsx from "react/jsx-runtime"
import ts from "typescript"
import { loadLibrary } from "../../../../tests/load-library.mjs"

// Exercise the page-to-screen boundary without a Next request or a database.
function loadComponent(path, imports) {
  const source = readFileSync(new URL("../../../" + path + ".tsx", import.meta.url), "utf8")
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

test("Activity routes pass scope and off-page transaction links to the shared screen", async () => {
  const ledgers = [{ id: "a", currency_code: "BHD" }, { id: "b", currency_code: "USD" }]
  const members = [{ user_id: "user", display_name: "Member" }]
  const imports = {
    "next/form": "form", "next/link": "a", "@/components/ui/button": { Button: "button" }, "@/components/ui/input": { Input: "input" },
    react: React, "react/jsx-runtime": jsx,
    "@/lib/money": { decimalsFor: code => code === "BHD" ? 3 : 2 },
    "@/modules/households/scope": loadLibrary("../modules/households/scope"),
    "@/modules/households/queries": {
      getHouseholds: () => ledgers,
      getHousehold: id => ledgers.find(h => h.id === id),
      getHouseholdMembersWithProfiles: () => members,
    },
    "@/modules/ledger/activity": {
      activityReferences: () => ({
        envelopes: [{ id: "e", name: "Previous (archived)" }],
        wallets: [{ id: "w", name: "Closed (archived)" }],
      }),
      searchActivity: (scope, filters) => ({
        transactions: ledgers.filter(h => scope.kind === "all" || scope.householdId === h.id),
        filters, linked: { id: filters.transaction_id },
      }),
    },
    "@/modules/budgeting/queries": { getEnvelopes: scope => [scope] },
    "@/modules/wallets/queries": { getWallets: () => [] },
    "@/modules/ledger/ui/activity-filters": { ActivityFilters: "filters" },
    "@/modules/ledger/ui/transaction-dialog": { TransactionDialogButton: "add" },
    "@/modules/ledger/ui/transaction-sheet-opener": { TransactionSheetOpener: "opener" },
  }
  imports["@/modules/ledger/ui/activity-screen"] = loadComponent("modules/ledger/ui/activity-screen", imports)
  for (const scoped of [false, true]) {
    const route = scoped ? "[householdId]/" : ""
    const page = loadComponent("app/(app)/" + route + "transactions/page", imports).default
    const screen = await page({ searchParams: Promise.resolve({ transaction_id: "oldest" }), params: Promise.resolve(scoped ? { householdId: "a" } : {}) })
    const view = await screen.type(screen.props)
    const filters = find(view, "filters")
    assert.deepEqual(filters.transactions, scoped ? [ledgers[0]] : ledgers)
    assert.equal(find(view, "opener").transaction.id, "oldest")
    for (const props of [filters, find(view, "opener")]) {
      assert.equal(props.envelopeMap.get("e"), "Previous (archived)")
      assert.equal(props.walletMap.get("w"), "Closed (archived)")
    }
    for (const props of [filters, find(view, "opener"), find(view, "add")]) {
      assert.deepEqual(props.wallets, [])
      assert.deepEqual(props.envelopes, [scoped ? { kind: "household", householdId: "a" } : { kind: "all" }])
    }
    assert.equal(filters.memberMap.get("user"), "Member")
    assert.equal(filters.households, scoped ? undefined : ledgers)
    assert.equal(find(view, "add").householdId, scoped ? "a" : "")
  }
})
