"use server"

import { revalidatePath } from "next/cache"
import { requireUser } from "@/modules/identity/queries"
import { decimalsFor, parseAmountToMinor } from "@/lib/money"

export async function postTransfer(account: string, request: string, from: string, to: string, code: string, amount: string) {
  const { supabase, user } = await requireUser()
  if (user.id !== account) return { error: "Account changed. Reload Wallets." }
  let minor: number
  try {
    minor = parseAmountToMinor(amount, decimalsFor(code))
  } catch {
    return { error: "Enter a valid amount within the currency precision." }
  }
  if (minor <= 0 || from === to) return { error: "Choose distinct wallets and a positive amount." }
  const { data, error } = await supabase.rpc("post_wallet_transfer", {
    p_request: request, p_source: from, p_destination: to, p_currency: code, p_amount: minor,
  })
  if (error || !data) return { error: "Transfer unconfirmed. Check history before changing the details or retry the same transfer." }
  revalidatePath("/wallets")
  revalidatePath("/[householdId]/wallets", "page")
  return { status: data }
}

export async function reverseTransfer(account: string, request: string) {
  const { supabase, user } = await requireUser()
  if (user.id !== account) return false
  const { data, error } = await supabase.rpc("reverse_wallet_transfer", { p_request: request })
  if (error || data !== "reversed") return false
  revalidatePath("/wallets")
  revalidatePath("/[householdId]/wallets", "page")
  return true
}
