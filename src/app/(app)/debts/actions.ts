"use server"

import { postingInstant } from "@/lib/dates"
import { revalidatePath } from "next/cache"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { requireLedger, requireUser } from "@/lib/queries"
import type { Debt, DebtKind } from "@/lib/supabase/types"

const ALLOWED_KINDS: DebtKind[] = ["installment", "flexi", "personal"]

function parseDay(raw: string): number | null {
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n) || n < 1 || n > 28) return null
  return n
}

function readForm(formData: FormData, decimals: number) {
  const name = String(formData.get("name") ?? "").trim()
  const kindRaw = String(formData.get("kind") ?? "personal") as DebtKind
  const kind = ALLOWED_KINDS.includes(kindRaw) ? kindRaw : "personal"
  const creditor = String(formData.get("creditor") ?? "").trim()
  const total_amount_minor = parseAmountToMinor(
    String(formData.get("totalAmount") ?? "0"),
    decimals,
  )
  const remaining_minor = parseAmountToMinor(
    String(formData.get("remainingAmount") ?? "0"),
    decimals,
  )
  const interestRateRaw = String(formData.get("interestRate") ?? "").trim()
  const interest_rate = interestRateRaw
    ? Number.parseFloat(interestRateRaw)
    : null
  const payment_day = parseDay(String(formData.get("paymentDay") ?? ""))
  const envelopeIdRaw = String(formData.get("envelopeId") ?? "").trim()
  const envelope_id = envelopeIdRaw.length > 0 ? envelopeIdRaw : null
  const walletIdRaw = String(formData.get("walletId") ?? "").trim()
  const wallet_id = walletIdRaw.length > 0 ? walletIdRaw : null
  const note = String(formData.get("note") ?? "").trim() || null

  if (name.length < 2) throw new Error("Name must be at least 2 characters.")
  if (total_amount_minor <= 0)
    throw new Error("Total amount must be greater than zero.")
  if (remaining_minor > total_amount_minor) throw new Error("Balance exceeds the debt total.")
  if (remaining_minor < 0)
    throw new Error("Remaining amount cannot be negative.")
  if (creditor.length < 1) throw new Error("Creditor is required.")

  const base = {
    name,
    kind,
    creditor,
    total_amount_minor,
    remaining_minor,
    interest_rate,
    payment_day,
    envelope_id,
    wallet_id,
    note,
    minimum_payment_minor: null as number | null,
    installment_count: null as number | null,
    installments_paid: 0 as number,
    installment_amount_minor: null as number | null,
  }

  if (kind === "installment") {
    const countRaw = Number.parseInt(
      String(formData.get("installmentCount") ?? "0"),
      10,
    )
    if (Number.isNaN(countRaw) || countRaw < 1)
      throw new Error("Installment count must be at least 1.")

    const amountMinor = parseAmountToMinor(
      String(formData.get("installmentAmount") ?? "0"),
      decimals,
    )
    if (amountMinor <= 0)
      throw new Error("Installment amount must be greater than zero.")

    return {
      ...base,
      installment_count: countRaw,
      installments_paid: 0,
      installment_amount_minor: amountMinor,
    }
  }

  if (kind === "flexi") {
    const minPayMinor = parseAmountToMinor(
      String(formData.get("minimumPayment") || "0"),
      decimals,
    )

    return {
      ...base,
      minimum_payment_minor: minPayMinor > 0 ? minPayMinor : null,
    }
  }

  return base
}

export async function createDebt(householdId: string, formData: FormData) {
  const { supabase, user } = await requireUser()
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const values = readForm(formData, decimalsFor(ledger.currency_code))

  const { error } = await supabase
    .from("debts")
    .insert({ user_id: user.id, household_id: householdId, currency_code: ledger.currency_code, ...values })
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

  const { installments_paid: _skipped, ...updateValues } = values

  const { error } = await supabase
    .from("debts")
    .update(updateValues)
    .eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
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
    amount = parseAmountToMinor(String(formData.get("amount") ?? ""), decimalsFor(ledger.currency_code))
    if (amount <= 0) throw new Error()
    instant = postingInstant(date, ledger.reporting_timezone)
  } catch {
    return { ok: false, error: "Check the payment date, amount and decimal places." } as const
  }

  const { data, error, status } = await supabase.rpc("record_debt_payment", {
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

  const { error } = await supabase
    .from("debts")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function deleteDebt(householdId: string, id: string) {
  const { supabase } = await requireUser()

  const { error } = await supabase.from("debts").delete().eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
  if (error) throw new Error(error.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}
