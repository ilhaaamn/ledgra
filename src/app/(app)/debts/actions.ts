"use server"

import { insertDebt, updateDebtRow, archiveDebtRow, deleteDebtRow } from "@/modules/debts/queries"
import { postingRules, postDebtPayment } from "@/modules/ledger"
import { revalidatePath } from "next/cache"

import { decimalsFor } from "@/lib/money"
import { requireLedger } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"
import { readForm } from "@/modules/debts/rules"

export async function createDebt(householdId: string, formData: FormData) {
  const { supabase, user } = await requireUser()
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const values = readForm(formData, decimalsFor(ledger.currency_code))

  const { error } = await insertDebt(supabase, user.id, householdId, ledger.currency_code, values)
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function updateDebt(
  householdId: string,
  id: string,
  formData: FormData,
) {
  const { supabase } = await requireUser()
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const values = readForm(formData, decimalsFor(ledger.currency_code))

  const { error } = await updateDebtRow(supabase, householdId, id, values)
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function recordDebtPayment(
  householdId: string,
  debtId: string,
  formData: FormData,
) {
  const { supabase } = await requireUser()
  const ledger = await requireLedger(householdId)
  const request = String(formData.get("request_id") ?? "")
  const date = String(formData.get("occurred_at") ?? "")
  if (!request || !date || formData.get("currency_code") !== ledger.currency_code) {
    return { ok: false, error: "Refresh the debt and check the date and currency." } as const
  }

  let amount: number
  let instant: string
  try {
    const rules = postingRules(ledger)
    amount = rules.amount(String(formData.get("amount") ?? ""))
    if (amount <= 0) throw new Error()
    instant = rules.instant(date)
  } catch {
    return { ok: false, error: "Check the payment date, amount and decimal places." } as const
  }

  const { data, error, status } = await postDebtPayment(supabase, {
    p_household: householdId,
    p_debt: debtId,
    p_request: request,
    p_amount: amount,
    p_currency: ledger.currency_code,
    p_wallet: String(formData.get("wallet_id") ?? "").trim() || null,
    p_occurred_at: instant,
  })
  if (error || !data) {
    const unknown = !status || status === 408 || status >= 500
    const messages: Record<string, string> = {
      P1501: "Check the remaining balance. Payments cannot exceed it.",
      P1502: "Review this debt’s installment history before paying.",
      P1503: "This request already recorded a different payment. Check Activity.",
      P1504: "This payment was already reversed. Check Activity.",
    }
    return {
      ok: false, unknown,
      error: unknown ? "Payment unconfirmed. Check Activity before retrying."
        : messages[error?.code ?? ""] ?? "Payment rejected. Check the debt and wallet access.",
    } as const
  }

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
  revalidatePath("/transactions")
  revalidatePath(`/${householdId}/transactions`)
  revalidatePath("/wallets")
  return { ok: true, id: data } as const
}

export async function archiveDebt(householdId: string, id: string) {
  const { supabase } = await requireUser()

  const { error } = await archiveDebtRow(supabase, householdId, id)
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function deleteDebt(householdId: string, id: string) {
  const { supabase } = await requireUser()

  const { error } = await deleteDebtRow(supabase, householdId, id)
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}
