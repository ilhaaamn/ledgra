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
  const { supabase, user } = await requireUser()
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const decimals = decimalsFor(ledger.currency_code)

  const amount_minor = parseAmountToMinor(
    String(formData.get("amount") ?? "0"),
    decimals,
  )
  if (amount_minor <= 0)
    throw new Error("Payment amount must be greater than zero.")

  const walletRaw = String(formData.get("wallet_id") ?? "").trim()
  const wallet_id = walletRaw || null

  const occurredRaw = String(formData.get("occurred_at") ?? "").trim()
  const occurred_at = postingInstant(occurredRaw, ledger.reporting_timezone)

  const { data: debt, error: debtError } = await supabase
    .from("debts")
    .select("*")
    .eq("id", debtId)
    .eq("household_id", householdId)
    .single()
  if (debtError || !debt) throw new Error("Debt not found.")

  const { error: txnError } = await supabase.from("transactions").insert({
    user_id: user.id,
    household_id: householdId, currency_code: ledger.currency_code,
    type: "expense",
    amount_minor,
    merchant: debt.creditor || debt.name,
    note: `Debt payment: ${debt.name}`,
    envelope_id: debt.envelope_id,
    wallet_id: formData.has("wallet_id") ? wallet_id : debt.wallet_id,
    occurred_at,
    source: "manual",
    debt_id: debtId,
  })
  if (txnError) throw new Error(txnError.message)

  const newRemaining = Math.max(0, debt.remaining_minor - amount_minor)
  const updates: Partial<
    Pick<Debt, "remaining_minor" | "installments_paid">
  > = { remaining_minor: newRemaining }

  if (debt.kind === "installment") {
    updates.installments_paid = Math.min(
      debt.installment_count ?? 0,
      debt.installments_paid + 1,
    )
  }

  const { error: updateError } = await supabase
    .from("debts")
    .update(updates)
    .eq("id", debtId)
    .eq("household_id", householdId)
    .select("id").single()
  if (updateError) throw new Error(updateError.message)

  revalidatePath("/debts")
  revalidatePath(`/${householdId}/debts`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
  revalidatePath("/transactions")
  revalidatePath(`/${householdId}/transactions`)
  revalidatePath("/wallets")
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
