import { redirect } from "next/navigation"

import {
  creditCardDueDate,
  dayRange,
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

export async function getHouseholds(): Promise<Household[]> {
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

export async function getHousehold(householdId: string): Promise<Household | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .maybeSingle()

  return data as Household | null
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
  const { supabase, user } = await requireUser()
  const { start, end } = range ? dayRange(range) : monthRange()

  let envelopeQuery = supabase
    .from("envelopes")
    .select("*")
    .is("archived_at", null)
    .order("created_at", { ascending: true })

  let txnQuery = supabase
    .from("transactions")
    .select("envelope_id, amount_minor, type")
    .gte("occurred_at", start)
    .lt("occurred_at", end)
    .eq("type", "expense")

  if (householdId) {
    envelopeQuery = envelopeQuery.eq("household_id", householdId)
    txnQuery = txnQuery.eq("household_id", householdId)
  } else {
    const { data: memberData } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", user.id)

    const householdIds = (memberData ?? []).map((m) => m.household_id)
    if (householdIds.length) {
      envelopeQuery = envelopeQuery.in("household_id", householdIds)
      txnQuery = txnQuery.in("household_id", householdIds)
    }
  }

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

export async function getWallets(): Promise<Wallet[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("wallets")
    .select("*")
    .is("archived_at", null)
    .order("created_at", { ascending: true })
  return (data ?? []) as Wallet[]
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
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("wallet_id, amount_minor, type, occurred_at"),
    supabase
      .from("debts")
      .select("wallet_id, remaining_minor")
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
  range?: DateRange,
  householdId?: string,
  userId?: string,
) {
  const { supabase, user } = await requireUser()
  const { start, end } = range ? dayRange(range) : monthRange()

  let query = supabase
    .from("transactions")
    .select("amount_minor, type")
    .gte("occurred_at", start)
    .lt("occurred_at", end)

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
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("transactions")
    .select("*")
    .order("occurred_at", { ascending: false })
    .limit(limit)

  if (range) {
    const { start, end } = dayRange(range)
    query = query.gte("occurred_at", start).lt("occurred_at", end)
  }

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

  if (userId) {
    query = query.eq("user_id", userId)
  }

  const { data } = await query
  return (data ?? []) as Transaction[]
}

export async function getReceiptById(id: string): Promise<Receipt | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("receipts")
    .select("*")
    .eq("id", id)
    .maybeSingle()
  return data as Receipt | null
}

export async function getPendingReceipts(householdId?: string): Promise<Receipt[]> {
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("receipts")
    .select("*")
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
  range?: DateRange,
  householdId?: string,
  userId?: string,
): Promise<TrendPoint[]> {
  const now = new Date()
  const effective: DateRange = range ?? {
    from: new Date(now.getFullYear(), now.getMonth() - 5, 1),
    to: now,
  }
  const { start, end } = dayRange(effective)
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("transactions")
    .select("amount_minor, type, occurred_at")
    .gte("occurred_at", start)
    .lt("occurred_at", end)
    .order("occurred_at", { ascending: true })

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
  const cursor = new Date(start)
  const limit = new Date(end)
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
    const bucket = buckets.get(bucketKey(new Date(t.occurred_at)))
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
  return (data ?? []) as Debt[]
}

export async function getDebtById(id: string): Promise<Debt | null> {
  const { supabase } = await requireUser()
  const { data } = await supabase.from("debts").select("*").eq("id", id).maybeSingle()
  return data as Debt | null
}
