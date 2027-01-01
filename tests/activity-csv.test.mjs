import assert from "node:assert/strict"
import test from "node:test"
import { csvRow } from "../src/modules/ledger/csv.ts"

test("CSV quotes every field, preserves embedded lines and ends records with CRLF", () => {
  assert.equal(csvRow(['أهلا, "shop"', "two\r\nlines", "12.340", ""]),
    '"أهلا, ""shop""","two\r\nlines","12.340",""\r\n')
})

test("CSV neutralizes spreadsheet formulas even behind spaces or invisible marks", () => {
  for (const text of ["=SUM(A1)", "+1", "-2", "@cmd", "  =1", "\ttext", "\rline", "\nline",
    "\uFEFF+1", "\u200B@x", "＝1", "＋2", "－1", "＠x"]) {
    assert.equal(csvRow([text]), `"'${text}"\r\n`)
  }
})
