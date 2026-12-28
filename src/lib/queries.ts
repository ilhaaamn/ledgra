import { redirect } from "next/navigation"

import {
  creditCardDueDate,
  dayRange,
  localDay,
  parseDateRange,
  monthRange,
  type DateRange,
} from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import type {
  Debt,
  Envelope,
  Household,
  HouseholdMember,
  HouseholdWallet,
  Profile,
  Receipt,
  Transaction,
  Wallet,
} from "@/lib/supabase/types"

export async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")
  return { supabase, user }
}

export async function getProfile(): Promise<Profile> {
  const { supabase, user } = await requireUser()
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle()

  if (data) return data as Profile

  const { data: created } = await supabase
    .from("profiles")
    .insert({ id: user.id })
    .select("*")
    .single()
  return created as Profile
}

export async function getAllHouseholds(): Promise<Household[]> {
  const { supabase, user } = await requireUser()
  const { data } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)

  if (!data?.length) return []

  const householdIds = data.map((m) => m.household_id)
  const { data: households } = await supabase
    .from("households")
    .select("*")
    .in("id", householdIds)
    .order("created_at", { ascending: true })

  return (households ?? []) as Household[]
}

export type Ledger = Household & { currency_code: string; reporting_timezone: string }

export function isLedger(h: Household | null): h is Ledger {
  return !!h?.currency_code && !!h.reporting_timezone
}

export async function getHouseholds() {
  return (await getAllHouseholds()).filter(isLedger)
}

export async function requireLedger(id: string) {
  const ledger = await getHousehold(id)
  if (!ledger) throw new Error("Household currency and timezone must be verified.")
  return ledger
}

export async function getHousehold(householdId: string): Promise<Ledger | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .maybeSingle()

  return isLedger(data) ? data : null
}

export async function getHouseholdMembers(householdId: string): Promise<HouseholdMember[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("household_members")
    .select("*")
    .eq("household_id", householdId)

  return (data ?? []) as HouseholdMember[]
}

export type HouseholdMemberWithProfile = HouseholdMember & {
  display_name: string | null
  email: string | null
}

export async function getHouseholdMembersWithProfiles(
  householdId: string,
): Promise<HouseholdMemberWithProfile[]> {
  const { supabase } = await requireUser()
  const { data: members } = await supabase
    .from("household_members")
    .select("household_id, user_id, joined_at")
    .eq("household_id", householdId)

  if (!members?.length) return []

  const userIds = members.map((m) => m.user_id)
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds)

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p.display_name]))

  return members.map((m) => ({
    ...m,
    display_name: profileMap.get(m.user_id) ?? null,
    email: null,
  }))
}

export async function getHouseholdWallets(householdId: string): Promise<HouseholdWallet[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("household_wallets")
    .select("*")
    .eq("household_id", householdId)

  return (data ?? []) as HouseholdWallet[]
}

export type EnvelopeSpend = Envelope & { spent_minor: number }

export async function getEnvelopes(householdId?: string): Promise<Envelope[]> {
  const { supabase, user } = await requireUser()

  if (householdId) {
    const { data } = await supabase
      .from("envelopes")
      .select("*")
      .not("currency_code", "is", null)
      .eq("household_id", householdId)
      .is("archived_at", null)
      .order("created_at", { ascending: true })
    return (data ?? []) as Envelope[]
  }

  const { data: memberData } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)

  if (!memberData?.length) return []

  const householdIds = memberData.map((m) => m.household_id)
  const { data } = await supabase
    .from("envelopes")
    .select("*")
    .not("currency_code", "is", null)
    .in("household_id", householdIds)
    .is("archived_at", null)
    .order("created_at", { ascending: true })

  return (data ?? []) as Envelope[]
}

export async function getEnvelopesWithSpend(
  range?: DateRange,
  householdId?: string,
  userId?: string,
): Promise<EnvelopeSpend[]> {
  if (!householdId) {
    const households = await getHouseholds()
    return (await Promise.all(households.map(h =>
      getEnvelopesWithSpend(range, h.id, userId)))).flat()
  }
  const { reporting_timezone: zone } = await requireLedger(householdId)
  const { supabase } = await requireUser()
  const { start, end } = range ? dayRange(range, zone) : monthRange(new Date(), zone)
  const envelopeQuery = supabase.from("envelopes").select("*")
    .eq("household_id", householdId).is("archived_at", null)
    .not("currency_code", "is", null).order("created_at", { ascending: true })
  let txnQuery = supabase.from("transactions").select("envelope_id, amount_minor, type")
    .eq("household_id", householdId).eq("type", "expense")
    .not("currency_code", "is", null).gte("occurred_at", start).lt("occurred_at", end)

  if (userId) {
    txnQuery = txnQuery.eq("user_id", userId)
  }

  const [{ data: envelopes }, { data: txns }] = await Promise.all([
    envelopeQuery,
    txnQuery,
  ])

  const spentByEnvelope = new Map<string, number>()
  for (const t of (txns ?? []) as Pick<
    Transaction,
    "envelope_id" | "amount_minor" | "type"
  >[]) {
    if (!t.envelope_id) continue
    spentByEnvelope.set(
      t.envelope_id,
      (spentByEnvelope.get(t.envelope_id) ?? 0) + t.amount_minor,
    )
  }

  return ((envelopes ?? []) as Envelope[]).map((e) => ({
    ...e,
    spent_minor: spentByEnvelope.get(e.id) ?? 0,
  }))
}

export async function getAllWallets(): Promise<Wallet[]> {
  const { supabase, user } = await requireUser()
  const [{ data }, { data: links }] = await Promise.all([
    supabase.from("wallets").select("*").is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase.from("household_wallets").select("household_id, wallet_id"),
  ])
  return (data ?? []).map(wallet => ({
    ...wallet,
    ownedByViewer: wallet.user_id === user.id,
    sharedHouseholdIds: (links ?? []).filter(link => link.wallet_id === wallet.id)
      .map(link => link.household_id),
  }))
}

export async function getWallets() {
  return (await getAllWallets()).filter(w => w.currency_code)
}

export type WalletBalance = Wallet & {
  available_minor: number
  outstanding_minor: number
  due_date: string | null
}

export async function getWalletsWithBalance(): Promise<WalletBalance[]> {
  const { supabase } = await requireUser()
  const [{ data: wallets }, { data: txns }, { data: debts }] = await Promise.all([
    supabase
      .from("wallets")
      .select("*")
      .not("currency_code", "is", null)
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("wallet_id, amount_minor, type, occurred_at")
      .not("currency_code", "is", null),
    supabase
      .from("debts")
      .select("wallet_id, remaining_minor")
      .not("currency_code", "is", null)
      .not("wallet_id", "is", null)
      .is("archived_at", null),
  ])

  const flowByWallet = new Map<string, number>()
  const lastChargeByWallet = new Map<string, string>()
  for (const t of (txns ?? []) as Pick<
    Transaction,
    "wallet_id" | "amount_minor" | "type" | "occurred_at"
  >[]) {
    if (!t.wallet_id) continue
    const signed = t.type === "income" ? t.amount_minor : -t.amount_minor
    flowByWallet.set(t.wallet_id, (flowByWallet.get(t.wallet_id) ?? 0) + signed)
    if (t.type === "expense") {
      const prev = lastChargeByWallet.get(t.wallet_id)
      if (!prev || t.occurred_at > prev)
        lastChargeByWallet.set(t.wallet_id, t.occurred_at)
    }
  }

  const debtByWallet = new Map<string, number>()
  for (const d of (debts ?? []) as Pick<Debt, "wallet_id" | "remaining_minor">[]) {
    if (!d.wallet_id) continue
    debtByWallet.set(
      d.wallet_id,
      (debtByWallet.get(d.wallet_id) ?? 0) + d.remaining_minor,
    )
  }

  return ((wallets ?? []) as Wallet[]).map((w) => {
    const flow = flowByWallet.get(w.id) ?? 0

    if (w.kind === "credit_card") {
      const debtAmount = debtByWallet.get(w.id) ?? 0
      const outstanding_minor = Math.max(0, -flow) + debtAmount
      const available_minor = Math.max(0, w.credit_limit_minor - outstanding_minor)
      let due_date: string | null = null
      if (outstanding_minor > 0 && w.statement_day && w.due_day) {
        const lastCharge = lastChargeByWallet.get(w.id)
        due_date = creditCardDueDate(
          w.statement_day,
          w.due_day,
          lastCharge ? new Date(lastCharge) : new Date(),
        ).toISOString()
      }
      return { ...w, outstanding_minor, available_minor, due_date }
    }

    return {
      ...w,
      outstanding_minor: 0,
      available_minor: w.balance_minor + flow,
      due_date: null,
    }
  })
}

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

  const { data } = await query

  let income = 0
  let expense = 0
  for (const t of (data ?? []) as Pick<Transaction, "amount_minor" | "type">[]) {
    if (t.type === "income") income += t.amount_minor
    else expense += t.amount_minor
  }
  return { income, expense, net: income - expense }
}

export async function getRecentTransactions(
  limit = 50,
  range?: DateRange,
  householdId?: string,
  userId?: string,
): Promise<Transaction[]> {
  const { supabase } = await requireUser()
  const ledgers = householdId ? [await requireLedger(householdId)] : await getHouseholds()
  if (!ledgers.length) return []
  if (range && !householdId) {
    const rows = await Promise.all(ledgers.map(h => getRecentTransactions(limit, range, h.id, userId)))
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

  const { data } = await query
  return (data ?? []).map(t => ({
    ...t, reporting_timezone: ledgers.find(h => h.id === t.household_id)?.reporting_timezone,
  }))
}

export async function getReceiptById(id: string): Promise<Receipt | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("receipts")
    .select("*")
    .not("currency_code", "is", null)
    .eq("id", id)
    .maybeSingle()
  return data as Receipt | null
}

export async function getPendingReceipts(householdId?: string): Promise<Receipt[]> {
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("receipts")
    .select("*")
    .not("currency_code", "is", null)
    .order("created_at", { ascending: false })

  if (householdId) {
    query = query.eq("household_id", householdId)
  } else {
    const { data: memberData } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", user.id)

    const householdIds = (memberData ?? []).map((m) => m.household_id)
    if (householdIds.length) {
      query = query.in("household_id", householdIds)
    }
  }

  const { data } = await query
  return (data ?? []) as Receipt[]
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

  const { data } = await query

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

export async function getDebts(householdId?: string): Promise<Debt[]> {
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("debts")
    .select("*")
    .not("currency_code", "is", null)
    .is("archived_at", null)
    .order("created_at", { ascending: true })

  if (householdId) {
    query = query.eq("household_id", householdId)
  } else {
    const { data: memberData } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", user.id)

    const householdIds = (memberData ?? []).map((m) => m.household_id)
    if (householdIds.length) {
      query = query.in("household_id", householdIds)
    }
  }

  const { data } = await query
  const debts = (data ?? []) as Debt[]
  const existing = debts.filter(d => d.payment_base_minor == null)
  if (!existing.length) return debts.map(d => ({ ...d, has_payments: true }))
  const { data: links, error } = await supabase.from("transactions")
    .select("debt_id").in("debt_id", existing.map(d => d.id))
  if (error) throw new Error("Could not verify payment history.")
  const ids = new Set(links.map(t => t.debt_id))
  return debts.map(d => ({
    ...d, has_payments: d.payment_base_minor != null || ids.has(d.id),
  }))
}

export async function getDebtById(id: string): Promise<Debt | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase.from("debts").select("*").eq("id", id).maybeSingle()
  return data as Debt | null
}
