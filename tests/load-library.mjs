import { z } from "zod"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"

// Execute Ledgra's real readers, replacing only Next's request/session wiring.
export function loadLibrary(name, imports = {}) {
  const source = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function("require", "exports", outputText)(key => {
    assert.ok(Object.hasOwn(imports, key), `Unexpected import: ${key}`)
    return imports[key]
  }, exports)
  return exports
}

export function loadReaders(imports) {
  const modules = {}
  const readers = {}
  for (const domain of ["identity", "households", "ledger", "wallets", "budgeting", "debts", "receipts", "reporting"]) {
    const path = `modules/${domain}/queries`
    const queries = loadLibrary("../" + path, { ...imports, ...modules })
    modules["@/" + path] = queries
    Object.assign(readers, queries)
  }
  return { modules, readers }
}

export function loadLedger(imports) {
  return loadLibrary("../modules/ledger/index", {
    ...imports,
    "./queries": imports["@/modules/ledger/queries"] ?? loadLibrary("../modules/ledger/queries", imports),
    "./rules": loadLibrary("../modules/ledger/rules", { zod: { z }, ...imports }),
  })
}

export function loadPostingAction(domain, imports) {
  return loadLibrary(`../app/(app)/${domain}/actions`, {
    ...imports, "@/modules/ledger": loadLedger(imports),
  })
}
