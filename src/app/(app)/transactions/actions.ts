"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { postingInstant } from "@/lib/dates"
import { getHousehold, getReceiptById, requireUser } from "@/lib/queries"
import type { Receipt } from "@/lib/supabase/types"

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

export async function deleteTransaction(id: string, debtId?: string | null) {
  const { supabase } = await requireUser()
  let householdId: string
  if (debtId) {
    const { data, error } = await supabase.rpc("reverse_debt_payment", {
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
