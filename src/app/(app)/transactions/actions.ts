"use server"

import { revalidatePath } from "next/cache"

import { parseAmountToMinor } from "@/lib/money"
import { getProfile, getReceiptById, requireUser } from "@/lib/queries"
import type { Debt, Receipt, TransactionType } from "@/lib/supabase/types"

export async function createTransaction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const profile = await getProfile()
  const decimals = profile.currency_decimals

  const type = String(formData.get("type") ?? "expense") as TransactionType
  const amountRaw = String(formData.get("amount") ?? "0")
  const amount_minor = parseAmountToMinor(amountRaw, decimals)

  const merchant = String(formData.get("merchant") ?? "").trim() || null
  const note = String(formData.get("note") ?? "").trim() || null

  const householdRaw = String(formData.get("household_id") ?? "").trim()
  const household_id = householdRaw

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
    household_id,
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
  if (household_id) {
    revalidatePath(`/${household_id}/dashboard`)
    revalidatePath(`/${household_id}/transactions`)
  }
}

export async function deleteTransaction(id: string) {
  const { supabase } = await requireUser()

  const { data: txn } = await supabase
    .from("transactions")
    .select("household_id, debt_id, amount_minor, type")
    .eq("id", id)
    .single()

  if (txn?.debt_id && txn.type === "expense") {
    const { data: debt } = await supabase
      .from("debts")
      .select("remaining_minor, total_amount_minor, kind, installments_paid")
      .eq("id", txn.debt_id)
      .single()

    if (debt) {
      const restoredRemaining = Math.min(
        debt.total_amount_minor,
        debt.remaining_minor + txn.amount_minor,
      )
      const updates: Partial<
        Pick<Debt, "remaining_minor" | "installments_paid">
      > = { remaining_minor: restoredRemaining }
      if (debt.kind === "installment" && debt.installments_paid > 0) {
        updates.installments_paid = debt.installments_paid - 1
      }
      await supabase.from("debts").update(updates).eq("id", txn.debt_id)
    }
  }

  const { error } = await supabase.from("transactions").delete().eq("id", id)
  if (error) throw new Error(error.message)

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  if (txn?.household_id) {
    revalidatePath(`/${txn.household_id}/dashboard`)
    revalidatePath(`/${txn.household_id}/transactions`)
    revalidatePath("/debts")
    revalidatePath(`/${txn.household_id}/debts`)
  }
}

export async function fetchReceipt(receiptId: string): Promise<Receipt | null> {
  return getReceiptById(receiptId)
}
