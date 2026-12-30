"use server"

import { prepareReceipt } from "@/modules/receipts/rules"
import { postReceipt } from "@/modules/ledger"
import { revalidatePath } from "next/cache"

import { requireLedger } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"

export async function registerReceipt(householdId: string, storagePaths: string[]) {
  const { supabase, user } = await requireUser()
  const ledger = await requireLedger(householdId)
  const { data, error } = await supabase
    .from("receipts")
    .insert({ user_id: user.id, household_id: householdId, currency_code: ledger.currency_code, storage_paths: storagePaths, status: "pending" })
    .select("id")
    .single()
  if (error) throw new Error(error.message)

  await triggerProcessing(data.id)
  revalidatePath("/receipts")
  return data.id as string
}

async function triggerProcessing(receiptId: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return
  try {
    await fetch(`${url}/functions/v1/process-receipt`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ receipt_id: receiptId }),
    })
  } catch {
    // Storage webhook is the fallback trigger if direct invocation is unavailable.
  }
}

export async function approveReceipt(householdId: string, formData: FormData) {
  const { supabase } = await requireUser()
  const receiptId = String(formData.get("receipt_id"))
  const merchant = String(formData.get("merchant") ?? "")
  const ledger = await requireLedger(householdId)
  const { data: receipt } = await supabase.from("receipts").select("currency_code, status, raw_ai")
    .eq("id", receiptId).eq("household_id", householdId).single()
  const { totalMinor, occurredAtIso, rows } = prepareReceipt(ledger, receipt, formData)

  const { data, error } = await postReceipt(supabase, {
    p_household: householdId,
    p_receipt: receiptId,
    p_currency: ledger.currency_code,
    p_total: totalMinor,
    p_merchant: merchant || null,
    p_occurred_at: occurredAtIso,
    p_rows: rows,
  })
  if (error || !data?.length) {
    return { error: "Approval unconfirmed. Check Receipts and Activity before retrying." }
  }

  revalidatePath("/receipts")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath("/transactions")
  return { error: null }
}

export async function discardReceipt(formData: FormData) {
  const { supabase } = await requireUser()
  const receiptId = String(formData.get("receipt_id"))
  const { data: receipt } = await supabase
    .from("receipts")
    .select("storage_paths")
    .eq("id", receiptId)
    .single()

  if (receipt?.storage_paths?.length) {
    await supabase.storage.from("receipts").remove(receipt.storage_paths)
  }
  await supabase.from("receipts").delete().eq("id", receiptId)
  revalidatePath("/receipts")
}
