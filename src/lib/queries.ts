import { redirect } from "next/navigation"

import {
  creditCardDueDate,
  dayRange,
  monthRange,
  type DateRange,
} from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import type {
  Envelope,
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

export async function getEnvelopes(): Promise<Envelope[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("envelopes")
    .select("*")
    .is("archived_at", null)
    .order("created_at", { ascending: true })
  return (data ?? []) as Envelope[]
}

export type EnvelopeSpend = Envelope & { spent_minor: number }

export async function getEnvelopesWithSpend(
  range?: DateRange,
): Promise<EnvelopeSpend[]> {
  const { supabase } = await requireUser()
  const { start, end } = range ? dayRange(range) : monthRange()
  const [{ data: envelopes }, { data: txns }] = await Promise.all([
    supabase
      .from("envelopes")
      .select("*")
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("envelope_id, amount_minor, type")
      .gte("occurred_at", start)
      .lt("occurred_at", end)
      .eq("type", "expense"),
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
  const [{ data: wallets }, { data: txns }] = await Promise.all([
    supabase
      .from("wallets")
      .select("*")
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("wallet_id, amount_minor, type, occurred_at"),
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

  return ((wallets ?? []) as Wallet[]).map((w) => {
    const flow = flowByWallet.get(w.id) ?? 0

    if (w.kind === "credit_card") {
      const outstanding_minor = Math.max(0, -flow)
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

export async function getMonthlyTotals(range?: DateRange) {
  const { supabase } = await requireUser()
  const { start, end } = range ? dayRange(range) : monthRange()
  const { data } = await supabase
    .from("transactions")
    .select("amount_minor, type")
    .gte("occurred_at", start)
    .lt("occurred_at", end)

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
): Promise<Transaction[]> {
  const { supabase } = await requireUser()
  let query = supabase
    .from("transactions")
    .select("*")
    .order("occurred_at", { ascending: false })
    .limit(limit)
  if (range) {
    const { start, end } = dayRange(range)
    query = query.gte("occurred_at", start).lt("occurred_at", end)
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

export async function getPendingReceipts(): Promise<Receipt[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("receipts")
    .select("*")
    .order("created_at", { ascending: false })
  return (data ?? []) as Receipt[]
}

export type TrendPoint = { label: string; income: number; expense: number }

const DAY_MS = 24 * 60 * 60 * 1000
const DAILY_BUCKET_MAX_DAYS = 62

export async function getTrend(range?: DateRange): Promise<TrendPoint[]> {
  const now = new Date()
  const effective: DateRange = range ?? {
    from: new Date(now.getFullYear(), now.getMonth() - 5, 1),
    to: now,
  }
  const { start, end } = dayRange(effective)
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("transactions")
    .select("amount_minor, type, occurred_at")
    .gte("occurred_at", start)
    .lt("occurred_at", end)
    .order("occurred_at", { ascending: true })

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
