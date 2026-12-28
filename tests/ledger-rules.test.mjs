import { toMinor as receiptMinor } from "../supabase/functions/process-receipt/amount.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { calendarRange, localDay, postingInstant } from "../src/lib/dates.ts"
import { decimalAmount, formatMoney, groupByCurrency, parseAmountToMinor } from "../src/lib/money.ts"

test("fixed-point parsing never rounds or strips ambiguous input", () => {
  assert.equal(parseAmountToMinor("12.345", 3), 12345)
  assert.equal(parseAmountToMinor("12.34", 2), 1234)
  assert.equal(parseAmountToMinor("1.005", 3), 1005)
  const largest = Number.MAX_SAFE_INTEGER
  assert.equal(decimalAmount(largest, 3), "9007199254740.991")
  assert.equal(parseAmountToMinor(decimalAmount(-largest, 3), 3), -largest)
  assert.match(formatMoney(largest, "BHD"), /991/)
  for (const raw of ["12,34", "12.345", "1e3", "1.2.3", "USD 10", "", "90071992547409.92"]) {
    assert.throws(() => parseAmountToMinor(raw, 2))
  }
})

test("local dates cover DST transitions and midnight exactly once", () => {
  const zone = "America/New_York"
  for (const [day, hours] of [["2026-03-08", 23], ["2026-11-01", 25]]) {
    const { start, end } = calendarRange(day, day, zone)
    assert.equal(Date.parse(end) - Date.parse(start), hours * 3600000)
    assert.equal(localDay(zone, new Date(start)), day)
    assert.equal(localDay(zone, new Date(Date.parse(end) - 1)), day)
    assert.notEqual(localDay(zone, new Date(end)), day)
  }
  const boundary = postingInstant("2026-07-01", "Asia/Bahrain")
  assert.equal(boundary, "2026-06-30T21:00:00Z")
  assert.equal(calendarRange("2026-06-01", "2026-06-30", "Asia/Bahrain").end, boundary)
  assert.throws(() => postingInstant("2026-02-30", zone))
})

test("currency groups keep matching ledgers together and omit unresolved records", () => {
  const rows = ["BHD", "USD", null, "BHD"].map(currency_code => ({ currency_code }))
  assert.deepEqual(groupByCurrency(rows), [["BHD", [rows[0], rows[3]]], ["USD", [rows[1]]]])
})

test("receipt processing preserves precision and rejects incompatible amounts", () => {
  assert.equal(receiptMinor(12.345, 3), 12345)
  assert.equal(receiptMinor("12.34", 2), 1234)
  assert.equal(receiptMinor(null, 2), null)
  for (const value of ["12,34", 12.345, "1e3", "90071992547409.92"]) {
    assert.throws(() => receiptMinor(value, 2))
  }
})
