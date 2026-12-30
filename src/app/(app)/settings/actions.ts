"use server"

import { revalidatePath } from "next/cache"

import { CURRENCIES, decimalsFor } from "@/lib/money"
import { requireUser } from "@/modules/identity/queries"

export async function updateProfile(formData: FormData, account?: string) {
  const { supabase, user } = await requireUser()
  if (account !== undefined && user.id !== account) return { error: "Account changed. Reload first." }

  const displayName =
    String(formData.get("display_name") ?? "").trim() || null
  const defaultCurrency = String(formData.get("default_currency") ?? "BHD")
  const timezone = String(formData.get("timezone") ?? "UTC")

  if (!Object.hasOwn(CURRENCIES, defaultCurrency)) return { error: "Unsupported currency" }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone })
  } catch {
    return { error: "Unknown timezone" }
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      default_currency: defaultCurrency,
      currency_decimals: decimalsFor(defaultCurrency),
      timezone,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)

  if (error) return { error: error.message }

  revalidatePath("/settings")
  revalidatePath("/setup")
  revalidatePath("/dashboard")
}
