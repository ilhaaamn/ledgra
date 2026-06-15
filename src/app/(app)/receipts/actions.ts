"use server"

import { revalidatePath } from "next/cache"

import { parseAmountToMinor } from "@/lib/money"
import { requireUser } from "@/lib/queries"

export async function registerReceipt(storagePath: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("receipts")
    .insert({ user_id: user.id, storage_path: storagePath, status: "pending" })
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

export async function approveReceipt(formData: FormData) {
  const { supabase, user } = await requireUser()
  const receiptId = String(formData.get("receipt_id"))
  const merchant = String(formData.get("merchant") ?? "")
  const envelopeIdRaw = String(formData.get("envelope_id") ?? "")
  const envelopeId =
    envelopeIdRaw === "" || envelopeIdRaw === "none" ? null : envelopeIdRaw
  const amountInput = String(formData.get("amount") ?? "0")
  const occurredAt = String(formData.get("occurred_at") ?? "")

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency_decimals")
    .eq("id", user.id)
    .maybeSingle()
  const decimals = profile?.currency_decimals ?? 3
  const amountMinor = parseAmountToMinor(amountInput, decimals)

  const { error: txnError } = await supabase.from("transactions").insert({
    user_id: user.id,
    envelope_id: envelopeId,
    type: "expense",
    amount_minor: amountMinor,
    merchant: merchant || null,
    occurred_at: occurredAt ? new Date(occurredAt).toISOString() : new Date().toISOString(),
    source: "receipt",
    receipt_id: receiptId,
  })
  if (txnError) throw new Error(txnError.message)

  await supabase
    .from("receipts")
    .update({ status: "approved", merchant: merchant || null })
    .eq("id", receiptId)

  revalidatePath("/receipts")
  revalidatePath("/dashboard")
}

export async function discardReceipt(formData: FormData) {
  const { supabase } = await requireUser()
  const receiptId = String(formData.get("receipt_id"))
  const { data: receipt } = await supabase
    .from("receipts")
    .select("storage_path")
    .eq("id", receiptId)
    .single()

  if (receipt?.storage_path) {
    await supabase.storage.from("receipts").remove([receipt.storage_path])
  }
  await supabase.from("receipts").delete().eq("id", receiptId)
  revalidatePath("/receipts")
}
