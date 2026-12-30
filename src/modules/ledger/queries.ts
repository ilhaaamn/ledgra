import { createClient } from "@/lib/supabase/server"
import { calendarRange, dayRange, type DateRange } from "@/lib/dates"
import type { Database, Transaction } from "@/lib/supabase/types"
import type { preparePosting } from "./rules"
import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import { requireUser } from "@/modules/identity/queries"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]
type Posting = Extract<ReturnType<typeof preparePosting>, { ok: true }>["row"]

export function insertPosting(supabase: Client, row: Posting) {
  return supabase.from("transactions").insert(row)
}

type Functions = Database["public"]["Functions"]

export function postDebtPayment(supabase: Client, args: Functions["record_debt_payment"]["Args"]) {
  return supabase.rpc("record_debt_payment", args)
}

export function postReceipt(supabase: Client, args: Functions["approve_receipt"]["Args"]) {
  return supabase.rpc("approve_receipt", args)
}

export function reverseDebtPayment(supabase: Client, args: Functions["reverse_debt_payment"]["Args"]) {
  return supabase.rpc("reverse_debt_payment", args)
}

export async function getRecentTransactions(
  limit: number,
  range: DateRange | undefined,
  scope: FinancialScope,
  userId?: string,
): Promise<Transaction[]> {
  const { supabase } = await requireUser()
  const ledgers = await resolveScope(scope)
  if (!ledgers.length) return []
  if (range && scope.kind === "all") {
    const rows = await Promise.all(ledgers.map(h => getRecentTransactions(limit, range, { kind: "household", householdId: h.id }, userId)))
    return rows.flat().sort((a,b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at)).slice(0, limit)
  }
  let query = supabase.from("transactions").select("*")
    .not("currency_code", "is", null).in("household_id", ledgers.map(h => h.id))
    .order("occurred_at", { ascending: false }).limit(limit)
  if (range) {
    const { start, end } = dayRange(range, ledgers[0].reporting_timezone)
    query = query.gte("occurred_at", start).lt("occurred_at", end)
  }
  if (userId) {
    query = query.eq("user_id", userId)
  }

  const { data, error: dataError } = await query
  if (dataError) throw new Error("Could not load data.")
  return (data ?? []).map(t => ({
    ...t, reporting_timezone: ledgers.find(h => h.id === t.household_id)?.reporting_timezone,
  }))
}

export async function getSpendingTransactions({
  householdId, currencyCode, zone, dateRange, envelopeId, limit,
}: {
  householdId: string
  currencyCode: string
  zone: string
  dateRange?: { from: string; to: string }
  envelopeId?: string
  limit?: number
}) {
  const supabase = await createClient()

  let query = supabase
    .from("transactions")
    .select("id, type, amount_minor, merchant, note, occurred_at, envelope_id")
    .eq("household_id", householdId)
    .eq("currency_code", currencyCode)
    .order("occurred_at", { ascending: false })
    .limit(limit || 50)

  if (dateRange) {
    const { start, end } = calendarRange(dateRange.from, dateRange.to, zone)
    query = query.gte("occurred_at", start).lt("occurred_at", end)
  }

  if (envelopeId) {
    query = query.eq("envelope_id", envelopeId)
  }

  return query
}
