import { redirect } from "next/navigation"

import { creditCardDueDate, monthRange } from "@/lib/dates"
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
  date = new Date(),
): Promise<EnvelopeSpend[]> {
  const { supabase } = await requireUser()
  const { start, end } = monthRange(date)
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

export async function getMonthlyTotals(date = new Date()) {
  const { supabase } = await requireUser()
  const { start, end } = monthRange(date)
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

export async function getRecentTransactions(limit = 50): Promise<Transaction[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("transactions")
    .select("*")
    .order("occurred_at", { ascending: false })
    .limit(limit)
  return (data ?? []) as Transaction[]
}

export async function getPendingReceipts(): Promise<Receipt[]> {
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from("receipts")
    .select("*")
    .order("created_at", { ascending: false })
  return (data ?? []) as Receipt[]
}

export async function getMonthlyTrend(months = 6, date = new Date()) {
  const { supabase } = await requireUser()
  const start = new Date(date.getFullYear(), date.getMonth() - (months - 1), 1)
  const { data } = await supabase
    .from("transactions")
    .select("amount_minor, type, occurred_at")
    .gte("occurred_at", start.toISOString())
    .order("occurred_at", { ascending: true })

  const buckets = new Map<string, { income: number; expense: number }>()
  for (let i = 0; i < months; i++) {
    const d = new Date(date.getFullYear(), date.getMonth() - (months - 1) + i, 1)
    const key = d.toLocaleDateString(undefined, { month: "short" })
    buckets.set(key, { income: 0, expense: 0 })
  }

  for (const t of (data ?? []) as Pick<
    Transaction,
    "amount_minor" | "type" | "occurred_at"
  >[]) {
    const key = new Date(t.occurred_at).toLocaleDateString(undefined, {
      month: "short",
    })
    const bucket = buckets.get(key)
    if (!bucket) continue
    if (t.type === "income") bucket.income += t.amount_minor
    else bucket.expense += t.amount_minor
  }

  return Array.from(buckets.entries()).map(([month, v]) => ({
    month,
    income: v.income,
    expense: v.expense,
  }))
}
