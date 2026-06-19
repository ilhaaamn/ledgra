"use server"

import { revalidatePath } from "next/cache"

import { parseAmountToMinor } from "@/lib/money"
import { getProfile, getReceiptById, requireUser } from "@/lib/queries"
import type { Receipt, TransactionType } from "@/lib/supabase/types"

export async function createTransaction(householdId: string, formData: FormData) {
  const { supabase, user } = await requireUser()
  const profile = await getProfile()
  const decimals = profile.currency_decimals

  const type = String(formData.get("type") ?? "expense") as TransactionType
  const amountRaw = String(formData.get("amount") ?? "0")
  const amount_minor = parseAmountToMinor(amountRaw, decimals)

  const merchant = String(formData.get("merchant") ?? "").trim() || null
  const note = String(formData.get("note") ?? "").trim() || null

  const envelopeRaw = String(formData.get("envelope_id") ?? "").trim()
  const envelope_id = envelopeRaw || null

  const walletRaw = String(formData.get("wallet_id") ?? "").trim()
  const wallet_id = walletRaw || null

  const occurredRaw = String(formData.get("occurred_at") ?? "").trim()
  const occurred_at = occurredRaw
    ? new Date(occurredRaw).toISOString()
    : new Date().toISOString()

  await supabase.from("transactions").insert({
    user_id: user.id,
    household_id: householdId,
    type,
    amount_minor,
    merchant,
    note,
    envelope_id,
    wallet_id,
    occurred_at,
    source: "manual",
  })

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath(`/${householdId}/dashboard`)
  revalidatePath(`/${householdId}/transactions`)
}

export async function deleteTransaction(id: string) {
  const { supabase } = await requireUser()

  const { data: txn } = await supabase
    .from("transactions")
    .select("household_id")
    .eq("id", id)
    .single()

  const { error } = await supabase.from("transactions").delete().eq("id", id)
  if (error) throw new Error(error.message)

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  if (txn?.household_id) {
    revalidatePath(`/${txn.household_id}/dashboard`)
    revalidatePath(`/${txn.household_id}/transactions`)
  }
}

export async function fetchReceipt(receiptId: string): Promise<Receipt | null> {
  return getReceiptById(receiptId)
}
