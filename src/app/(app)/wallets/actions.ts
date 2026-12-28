"use server"

import { revalidatePath } from "next/cache"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { getProfile, requireUser } from "@/lib/queries"
import type { WalletKind } from "@/lib/supabase/types"

const ALLOWED_COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]
const ALLOWED_KINDS: WalletKind[] = ["cash", "bank", "credit_card"]

function parseDay(raw: string): number | null {
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n) || n < 1 || n > 28) return null
  return n
}

function readForm(formData: FormData, decimals: number) {
  const name = String(formData.get("name") ?? "").trim()
  const kindRaw = String(formData.get("kind") ?? "cash") as WalletKind
  const kind = ALLOWED_KINDS.includes(kindRaw) ? kindRaw : "cash"
  const colorRaw = String(formData.get("color") ?? "").trim()
  const color = ALLOWED_COLORS.includes(colorRaw) ? colorRaw : null

  if (name.length < 2) throw new Error("Name must be at least 2 characters.")

  if (kind === "credit_card") {
    const credit_limit_minor = parseAmountToMinor(
      String(formData.get("creditLimit") ?? "0"),
      decimals,
    )
    if (credit_limit_minor <= 0)
      throw new Error("Credit limit must be greater than zero.")

    const statement_day = parseDay(String(formData.get("statementDay") ?? ""))
    const due_day = parseDay(String(formData.get("dueDay") ?? ""))
    if (!statement_day || !due_day)
      throw new Error("Statement day and due day must be between 1 and 28.")

    return {
      name,
      kind,
      color,
      balance_minor: 0,
      credit_limit_minor,
      statement_day,
      due_day,
    }
  }

  const balance_minor = parseAmountToMinor(
    String(formData.get("balance") ?? "0"),
    decimals,
  )

  return {
    name,
    kind,
    color,
    balance_minor,
    credit_limit_minor: 0,
    statement_day: null,
    due_day: null,
  }
}

export async function createWallet(formData: FormData) {
  const { supabase, user } = await requireUser()
  const { default_currency: code } = await getProfile()
  if (formData.get("currency_code") !== code) throw new Error("Refresh wallet currency")
  const values = readForm(formData, decimalsFor(code))

  const { error } = await supabase
    .from("wallets")
    .insert({ user_id: user.id, currency_code: code, ...values })
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}

export async function updateWallet(id: string, formData: FormData) {
  const { supabase } = await requireUser()
  const { data: wallet } = await supabase.from("wallets").select("currency_code").eq("id", id).single()
  if (!wallet?.currency_code || formData.get("currency_code") !== wallet.currency_code)
    throw new Error("Check wallet currency")
  const values = readForm(formData, decimalsFor(wallet.currency_code))

  const { error } = await supabase.from("wallets").update(values).eq("id", id)
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}

export async function deleteWallet(id: string) {
  const { supabase } = await requireUser()

  const { error: txError } = await supabase
    .from("transactions")
    .update({ wallet_id: null })
    .eq("wallet_id", id)
  if (txError) throw new Error(txError.message)

  const { error } = await supabase.from("wallets").delete().eq("id", id)
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}
