"use server"

import { insertWallet, getWalletCurrency, updateWalletRow, deleteWalletRow } from "@/modules/wallets/queries"
import { revalidatePath } from "next/cache"

import { requireLedger } from "@/modules/households/queries"
import { decimalsFor } from "@/lib/money"
import { getProfile, requireUser } from "@/modules/identity/queries"
import { readForm } from "@/modules/wallets/rules"

export async function createWallet(formData: FormData, setup?: { account: string; id: string; household: string }) {
  const { supabase, user } = await requireUser()
  const { default_currency: code } = await getProfile()
  if (formData.get("currency_code") !== code) throw new Error("Refresh wallet currency")
  if (setup) {
    if (setup.account !== user.id || !setup.id) throw new Error("Reload setup")
    const ledger = await requireLedger(setup.household)
    if (ledger.currency_code !== code) throw new Error("Incompatible currency")
    const { data, error } = await supabase.from("wallets").select("user_id, currency_code, archived_at")
      .eq("id", setup.id).maybeSingle()
    if (error || (data && (data.user_id !== user.id || !data.currency_code || data.archived_at))) {
      throw new Error("Unable to verify wallet")
    }
    // A lost reply may predate a change of profile and destination.
    // Acknowledge the owned wallet without applying it to a different ledger.
    if (data) return data.currency_code === code ? "existing" : "other-currency"
  }
  const values = readForm(formData, decimalsFor(code))

  const { error } = await insertWallet(supabase, user.id, code, values, setup?.id)
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}

export async function updateWallet(id: string, formData: FormData) {
  const { supabase } = await requireUser()
  const { data: wallet } = await getWalletCurrency(supabase, id)
  if (!wallet?.currency_code || formData.get("currency_code") !== wallet.currency_code)
    throw new Error("Check wallet currency")
  const values = readForm(formData, decimalsFor(wallet.currency_code))

  const { error } = await updateWalletRow(supabase, id, values)
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}

export async function deleteWallet(id: string) {
  const { supabase } = await requireUser()

  // The foreign keys detach references only after an authorized deletion.
  const { error } = await deleteWalletRow(supabase, id)
  if (error) throw new Error(error.message)

  revalidatePath("/wallets")
  revalidatePath("/dashboard")
}
