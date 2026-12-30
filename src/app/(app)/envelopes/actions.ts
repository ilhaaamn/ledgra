"use server"

import { revalidatePath } from "next/cache"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { requireLedger } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"
import type { EnvelopeMainCategory } from "@/lib/supabase/types"

const ALLOWED_COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]
const MAIN_CATEGORIES: EnvelopeMainCategory[] = [
  "income",
  "spending",
  "bills",
  "savings",
  "debt",
  "investments",
]

function parseMainCategory(value: string): EnvelopeMainCategory {
  return MAIN_CATEGORIES.includes(value as EnvelopeMainCategory)
    ? (value as EnvelopeMainCategory)
    : "spending"
}

export async function createEnvelope(householdId: string, formData: FormData, account?: string) {
  const { supabase, user } = await requireUser()
  if (account !== undefined && account !== user.id) throw new Error("Reload setup")
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const decimals = decimalsFor(ledger.currency_code)

  const name = String(formData.get("name") ?? "").trim()
  const monthlyLimitRaw = String(formData.get("monthlyLimit") ?? "0")
  const rollover = formData.get("rollover") === "true"
  const colorRaw = String(formData.get("color") ?? "").trim()
  const color = ALLOWED_COLORS.includes(colorRaw) ? colorRaw : null
  const emoticonRaw = String(formData.get("emoticon") ?? "").trim()
  const emoticon = emoticonRaw.length > 0 ? emoticonRaw : null
  const main_category = parseMainCategory(
    String(formData.get("mainCategory") ?? "spending"),
  )

  if (name.length < 2)
    throw new Error("Name must be at least 2 characters.")

  const monthly_limit_minor = parseAmountToMinor(monthlyLimitRaw, decimals)
  if (monthly_limit_minor <= 0)
    throw new Error("Monthly limit must be greater than zero.")

  const { error } = await supabase.from("envelopes").insert({
    user_id: user.id,
    household_id: householdId, currency_code: ledger.currency_code,
    name,
    main_category,
    monthly_limit_minor,
    rollover,
    color,
    emoticon,
  })
  if (error) throw new Error(error.message)

  revalidatePath("/envelopes")
  revalidatePath(`/${householdId}/envelopes`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function updateEnvelope(householdId: string, id: string, formData: FormData) {
  const { supabase } = await requireUser()
  const ledger = await requireLedger(householdId)
  if (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code)
    throw new Error("Incompatible currency")
  const decimals = decimalsFor(ledger.currency_code)

  const name = String(formData.get("name") ?? "").trim()
  const monthlyLimitRaw = String(formData.get("monthlyLimit") ?? "0")
  const rollover = formData.get("rollover") === "true"
  const colorRaw = String(formData.get("color") ?? "").trim()
  const color = ALLOWED_COLORS.includes(colorRaw) ? colorRaw : null
  const emoticonRaw = String(formData.get("emoticon") ?? "").trim()
  const emoticon = emoticonRaw.length > 0 ? emoticonRaw : null
  const main_category = parseMainCategory(
    String(formData.get("mainCategory") ?? "spending"),
  )

  if (name.length < 2)
    throw new Error("Name must be at least 2 characters.")

  const monthly_limit_minor = parseAmountToMinor(monthlyLimitRaw, decimals)
  if (monthly_limit_minor <= 0)
    throw new Error("Monthly limit must be greater than zero.")

  const { error } = await supabase
    .from("envelopes")
    .update({
      name,
      main_category,
      monthly_limit_minor,
      rollover,
      color,
      emoticon,
      household_id: householdId, currency_code: ledger.currency_code,
    })
    .eq("id", id)
    .eq("household_id", householdId)
  if (error) throw new Error(error.message)

  revalidatePath("/envelopes")
  revalidatePath(`/${householdId}/envelopes`)
  revalidatePath("/dashboard")
  revalidatePath(`/${householdId}/dashboard`)
}

export async function deleteEnvelope(id: string, reassignToId: string | null) {
  const { supabase } = await requireUser()

  const target = reassignToId ?? null
  const { error: txError } = await supabase
    .from("transactions")
    .update({ envelope_id: target })
    .eq("envelope_id", id)
  if (txError) throw new Error(txError.message)

  const { error } = await supabase.from("envelopes").delete().eq("id", id)
  if (error) throw new Error(error.message)

  revalidatePath("/envelopes")
  revalidatePath("/dashboard")
}
