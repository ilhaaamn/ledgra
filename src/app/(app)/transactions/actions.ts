"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { postingInstant } from "@/lib/dates"
import { canUseWallet } from "@/lib/wallet-access"
import { getHousehold, getReceiptById, getWallets, requireUser } from "@/lib/queries"
import type { Debt, Receipt } from "@/lib/supabase/types"

const optionalId = z.union([z.uuid(), z.literal("")]).optional()
const manualTransaction = z.object({
  type: z.enum(["income", "expense"]),
  amount: z.string().trim().regex(/^(?:\d+\.?\d*|\.\d+)$/),
  household_id: z.uuid(),
  currency_code: z.string().optional(),
  envelope_id: optionalId,
  wallet_id: optionalId,
  merchant: z.string().trim().optional(),
  note: z.string().trim().optional(),
  occurred_at: z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.literal("")]).optional(),
})

export async function createTransaction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const input = manualTransaction.safeParse(Object.fromEntries(formData))
  if (!input.success) {
    return { ok: false, error: "Check the transaction details and try again." } as const
  }

  const { amount, household_id, occurred_at, ...fields } = input.data
  const household = await getHousehold(household_id)
  if (!household || (fields.currency_code && fields.currency_code !== household.currency_code)) {
    return { ok: false, error: "Check the household and currency before saving." } as const
  }
  const decimals = decimalsFor(household.currency_code)
  let amount_minor: number
  let instant: string
  try {
    amount_minor = parseAmountToMinor(amount, decimals)
    if (amount_minor <= 0) throw new Error("Nonpositive amount")
    instant = postingInstant(occurred_at ?? "", household.reporting_timezone)
  } catch {
    return { ok: false, error: `Check the date and enter a positive amount with up to ${decimals} decimal places.` } as const
  }

  const { error, status } = await supabase.from("transactions").insert({
    user_id: user.id,
    household_id,
    type: fields.type,
    amount_minor,
    merchant: fields.merchant || null,
    note: fields.note || null,
    envelope_id: fields.envelope_id || null,
    wallet_id: fields.wallet_id || null,
    occurred_at: instant,
    currency_code: household.currency_code,
    source: "manual",
  })
  if (error && (status === 0 || status === 408 || status >= 500)) {
    return { ok: false, error: "Save unconfirmed. Check Activity before retrying." } as const
  }
  if (error) {
    return { ok: false, error: "Could not save transaction. Check the details and try again." } as const
  }

  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath(`/${household_id}/dashboard`)
  revalidatePath(`/${household_id}/transactions`)
  return { ok: true } as const
}

export async function deleteTransaction(id: string) {
  const { supabase } = await requireUser()

  const { data: txn } = await supabase
    .from("transactions")
    .select("household_id, debt_id, amount_minor, type, wallet_id, currency_code")
    .eq("id", id)
    .single()

  if (!txn) throw new Error("Transaction unavailable.")
  if (txn.wallet_id && !(await getWallets()).some(w =>
    w.id === txn.wallet_id && canUseWallet(w, txn.household_id, txn.currency_code)
  )) throw new Error("Wallet unavailable.")

  if (txn.debt_id && txn.type === "expense") {
    const { data: debt } = await supabase
      .from("debts")
      .select("remaining_minor, total_amount_minor, kind, installments_paid")
      .eq("id", txn.debt_id)
      .eq("household_id", txn.household_id)
      .single()

    if (!debt) throw new Error("Debt unavailable.")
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
    const { error } = await supabase.from("debts").update(updates)
      .eq("id", txn.debt_id).eq("household_id", txn.household_id).select("id").single()
    if (error) throw new Error("Unable to update that debt.")
  }

  const { error } = await supabase.from("transactions").delete().eq("id", id).select("id").single()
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
