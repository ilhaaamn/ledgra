import { dayRange, localDay, parseDateRange, monthRange, type DateRange } from "@/lib/dates"
import type { Transaction } from "@/lib/supabase/types"
import { requireLedger } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"

export async function getMonthlyTotals(
  range: DateRange | undefined,
  householdId: string,
  userId?: string,
) {
  const { supabase } = await requireUser()
  const { reporting_timezone: zone } = await requireLedger(householdId)
  const { start, end } = range ? dayRange(range, zone) : monthRange(new Date(), zone)

  let query = supabase
    .from("transactions")
    .select("amount_minor, type")
    .not("currency_code", "is", null)
    .gte("occurred_at", start)
    .lt("occurred_at", end)

  query = query.eq("household_id", householdId)

  if (userId) {
    query = query.eq("user_id", userId)
  }

  const { data, error: dataError } = await query
  if (dataError) throw new Error("Could not load data.")

  let income = 0
  let expense = 0
  for (const t of (data ?? []) as Pick<Transaction, "amount_minor" | "type">[]) {
    if (t.type === "income") income += t.amount_minor
    else expense += t.amount_minor
  }
  return { income, expense, net: income - expense }
}

export type TrendPoint = { label: string; income: number; expense: number }

const DAY_MS = 24 * 60 * 60 * 1000
const DAILY_BUCKET_MAX_DAYS = 62

export async function getTrend(
  range: DateRange | undefined,
  householdId: string,
  userId?: string,
): Promise<TrendPoint[]> {
  const { reporting_timezone: zone } = await requireLedger(householdId)
  const now = parseDateRange(undefined, undefined, zone).to
  const effective: DateRange = range ?? {
    from: new Date(now.getFullYear(), now.getMonth() - 5, 1),
    to: now,
  }
  const { start, end } = dayRange(effective, zone)
  const { supabase } = await requireUser()

  let query = supabase
    .from("transactions")
    .select("amount_minor, type, occurred_at")
    .not("currency_code", "is", null)
    .gte("occurred_at", start)
    .lt("occurred_at", end)
    .order("occurred_at", { ascending: true })

  query = query.eq("household_id", householdId)

  if (userId) {
    query = query.eq("user_id", userId)
  }

  const { data, error: dataError } = await query
  if (dataError) throw new Error("Could not load data.")

  const spanDays = Math.round(
    (new Date(end).getTime() - new Date(start).getTime()) / DAY_MS,
  )
  const byDay = spanDays <= DAILY_BUCKET_MAX_DAYS

  const bucketKey = (d: Date) =>
    byDay
      ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : d.toLocaleDateString(undefined, { month: "short", year: "2-digit" })

  const buckets = new Map<string, { income: number; expense: number }>()
  const cursor = new Date(effective.from)
  const limit = new Date(effective.to)
  limit.setDate(limit.getDate() + 1)
  if (byDay) {
    while (cursor < limit) {
      buckets.set(bucketKey(cursor), { income: 0, expense: 0 })
      cursor.setDate(cursor.getDate() + 1)
    }
  } else {
    cursor.setDate(1)
    while (cursor < limit) {
      buckets.set(bucketKey(cursor), { income: 0, expense: 0 })
      cursor.setMonth(cursor.getMonth() + 1)
    }
  }

  for (const t of (data ?? []) as Pick<
    Transaction,
    "amount_minor" | "type" | "occurred_at"
  >[]) {
    const bucket = buckets.get(bucketKey(parseDateRange(localDay(zone, new Date(t.occurred_at))).from))
    if (!bucket) continue
    if (t.type === "income") bucket.income += t.amount_minor
    else bucket.expense += t.amount_minor
  }

  return Array.from(buckets.entries()).map(([label, v]) => ({
    label,
    income: v.income,
    expense: v.expense,
  }))
}
