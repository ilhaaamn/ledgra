import type { readForm } from "./rules"
import { creditCardDueDate } from "@/lib/dates"
import type { Debt, Transaction, Wallet } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]
type Values = ReturnType<typeof readForm>

export async function getAllWallets(): Promise<Wallet[]> {
  const { supabase, user } = await requireUser()
  const [{ data, error: dataError }, { data: links, error: linksError }] = await Promise.all([
    supabase.from("wallets").select("*").is("archived_at", null)
      .order("created_at", { ascending: true }),
    supabase.from("household_wallets").select("household_id, wallet_id"),
  ])
  if (dataError || linksError) throw new Error("Could not load data.")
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
  const [{ data: wallets, error: walletsError }, { data: txns, error: txnsError }, { data: debts, error: debtsError }] = await Promise.all([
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
  if (walletsError || txnsError || debtsError) throw new Error("Could not load data.")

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

export function insertWallet(supabase: Client, userId: string, code: string, values: Values, id?: string) {
  return supabase
    .from("wallets")
    .insert({ ...(id ? { id } : {}), user_id: userId, currency_code: code, ...values })
}

export function getWalletCurrency(supabase: Client, id: string) {
  return supabase.from("wallets").select("currency_code").eq("id", id).single()
}

export function updateWalletRow(supabase: Client, id: string, values: Values) {
  return supabase.from("wallets").update(values).eq("id", id).select("id").single()
}

export function deleteWalletRow(supabase: Client, id: string) {
  return supabase.from("wallets").delete().eq("id", id).select("id").single()
}
