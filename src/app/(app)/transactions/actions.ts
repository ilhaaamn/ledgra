"use server"

import { revalidatePath } from "next/cache"

import { postManualTransaction, reverseDebtPayment } from "@/modules/ledger"
import { getReceiptById } from "@/modules/receipts/queries"
import { requireUser } from "@/modules/identity/queries"
import type { Receipt } from "@/lib/supabase/types"

export async function createTransaction(formData: FormData) {
  const result = await postManualTransaction(formData)
  if (!result.ok) return result

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath(`/${result.householdId}/dashboard`)
  revalidatePath(`/${result.householdId}/transactions`)
  return { ok: true } as const
}

export async function deleteTransaction(id: string, debtId?: string | null) {
  const { supabase } = await requireUser()
  let householdId: string
  if (debtId) {
    const { data, error } = await reverseDebtPayment(supabase, {
      p_transaction: id, p_debt: debtId,
    })
    if (error || !data) {
      return { ok: false, error: error?.code === "P1502"
        ? "This payment needs reconciliation before reversal."
        : "Reversal not confirmed. Check Activity and wallet access before retrying." } as const
    }
    householdId = data
    revalidatePath("/debts")
    revalidatePath(`/${householdId}/debts`)
  } else {
    const { data, error } = await supabase.from("transactions").delete()
      .eq("id", id).is("debt_id", null).select("household_id").single()
    if (error || !data) return { ok: false, error: "Could not confirm deletion. Check Activity." } as const
    householdId = data.household_id
  }

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath(`/${householdId}/dashboard`)
  revalidatePath(`/${householdId}/transactions`)
  return { ok: true } as const
}

export async function fetchReceipt(receiptId: string): Promise<Receipt | null> {
  return getReceiptById(receiptId)
}
