import type { readForm } from "./rules"
import { creditCardDueDate } from "@/lib/dates"
import type { Debt, Wallet } from "@/lib/supabase/types"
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
  return (await getWalletOverview()).wallets
}

// Transfer totals cover the whole journal. Include every visible ordinary
// posting as well, even when PostgREST caps responses below the requested size.
async function walletFlows(supabase: Client) {
  const flowByWallet = new Map<string, bigint>()
  const lastChargeByWallet = new Map<string, string>()
  let after: string | undefined
  for (;;) {
    let query = supabase.from("transactions")
      .select("id, wallet_id, amount_minor, type, occurred_at")
      .not("currency_code", "is", null).not("wallet_id", "is", null)
      .order("id").limit(1000)
    if (after) query = query.gt("id", after)
    const { data, error } = await query
    if (error) throw new Error("Could not load data.")
    if (!data.length) return { flowByWallet, lastChargeByWallet }
    for (const t of data) {
      if (!t.wallet_id) continue
      const signed = t.type === "income" ? t.amount_minor : -t.amount_minor
      flowByWallet.set(t.wallet_id, (flowByWallet.get(t.wallet_id) ?? BigInt(0)) + BigInt(signed))
      if (t.type === "expense") {
        const prev = lastChargeByWallet.get(t.wallet_id)
        if (!prev || t.occurred_at > prev) lastChargeByWallet.set(t.wallet_id, t.occurred_at)
      }
    }
    after = data[data.length - 1].id
  }
}

export async function getWalletOverview() {
  const { supabase } = await requireUser()
  const [
    { data: state, error: stateError }, { data: wallets, error: walletsError },
    { flowByWallet, lastChargeByWallet }, { data: debts, error: debtsError },
  ] = await Promise.all([
    supabase.rpc("wallet_transfer_state"),
    supabase
      .from("wallets")
      .select("*")
      .not("currency_code", "is", null)
      .is("archived_at", null)
      .order("created_at", { ascending: true }),
    walletFlows(supabase),
    supabase
      .from("debts")
      .select("wallet_id, remaining_minor")
      .not("currency_code", "is", null)
      .not("wallet_id", "is", null)
      .is("archived_at", null),
  ])
  if (stateError || !state || walletsError || debtsError) throw new Error("Could not load data.")

  const debtByWallet = new Map<string, number>()
  for (const d of (debts ?? []) as Pick<Debt, "wallet_id" | "remaining_minor">[]) {
    if (!d.wallet_id) continue
    debtByWallet.set(
      d.wallet_id,
      (debtByWallet.get(d.wallet_id) ?? 0) + d.remaining_minor,
    )
  }

  const balances = ((wallets ?? []) as Wallet[]).map((w) => {
    const flow = flowByWallet.get(w.id) ?? BigInt(0)

    if (w.kind === "credit_card") {
      const debtAmount = debtByWallet.get(w.id) ?? 0
      const outstanding_minor = Math.max(0, -Number(flow)) + debtAmount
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

    // Net comes back as digits so a database sum cannot silently round in JSON.
    const available = Number(BigInt(w.balance_minor) + flow + BigInt(state.net[w.id] ?? "0"))
    if (!Number.isSafeInteger(available)) throw new Error("Wallet balance exceeds supported precision.")
    return {
      ...w,
      outstanding_minor: 0,
      available_minor: available,
      due_date: null,
    }
  })
  return { wallets: balances, history: state.history, enabled: state.enabled }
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
