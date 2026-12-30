import type { Household } from "@/lib/supabase/types"

export type Ledger = Household & { currency_code: string; reporting_timezone: string }

export function isLedger(h: Household | null): h is Ledger {
  return !!h?.currency_code && !!h.reporting_timezone
}

export type FinancialScope =
  | { kind: "all" }
  | { kind: "household"; householdId: string }

export function readScope(id: string | undefined): FinancialScope {
  return id === undefined ? { kind: "all" } : { kind: "household", householdId: id }
}

export function soleLedger(ledgers: Ledger[]) {
  return ledgers.length === 1 ? ledgers[0] : undefined
}
