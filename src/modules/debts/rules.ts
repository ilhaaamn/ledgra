import { parseDay } from "@/lib/dates"
import { parseAmountToMinor } from "@/lib/money"
import type { DebtKind } from "@/lib/supabase/types"

const ALLOWED_KINDS: DebtKind[] = ["installment", "flexi", "personal"]

export function readForm(formData: FormData, decimals: number) {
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
