"use server"

import { revalidatePath } from "next/cache"

import { parseAmountToMinor } from "@/lib/money"
import { requireUser } from "@/lib/queries"

export async function registerReceipt(householdId: string, storagePaths: string[]) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("receipts")
    .insert({ user_id: user.id, household_id: householdId, storage_paths: storagePaths, status: "pending" })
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

type WalletSplitInput = { wallet_id?: unknown; amount?: unknown }
type ItemCategoryInput = { envelope_id?: unknown; amount_minor?: unknown }

function parseJsonArray<T>(raw: string): T[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

export async function approveReceipt(householdId: string, formData: FormData) {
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
  const totalMinor = parseAmountToMinor(amountInput, decimals)
  const occurredAtIso = occurredAt
    ? new Date(occurredAt).toISOString()
    : new Date().toISOString()

  const splits = parseJsonArray<WalletSplitInput>(
    String(formData.get("wallet_splits") ?? ""),
  )
    .map((s) => ({
      wallet_id:
        typeof s.wallet_id === "string" && s.wallet_id !== "none"
          ? s.wallet_id
          : null,
      amount_minor: parseAmountToMinor(String(s.amount ?? "0"), decimals),
    }))
    .filter((s) => s.wallet_id && s.amount_minor > 0)

  const totalAssigned = splits.reduce((sum, s) => sum + s.amount_minor, 0)
  if (splits.length > 0 && totalAssigned !== totalMinor) {
    throw new Error("Wallet amounts must add up to the total")
  }

  const categories = parseJsonArray<ItemCategoryInput>(
    String(formData.get("item_categories") ?? ""),
  )
    .map((c) => ({
      envelope_id: typeof c.envelope_id === "string" ? c.envelope_id : null,
      amount_minor: Math.round(Number(c.amount_minor) || 0),
    }))
    .filter((c) => c.envelope_id && c.amount_minor > 0)

  const base = {
    user_id: user.id,
    household_id: householdId,
    type: "expense" as const,
    merchant: merchant || null,
    occurred_at: occurredAtIso,
    source: "receipt" as const,
    receipt_id: receiptId,
  }

  const walletId = splits.length === 1 ? splits[0].wallet_id : null

  let rows: Array<
    typeof base & {
      envelope_id: string | null
      wallet_id: string | null
      amount_minor: number
    }
  >

  if (categories.length > 0) {
    const categorizedTotal = categories.reduce(
      (sum, c) => sum + c.amount_minor,
      0,
    )
    rows = categories.map((c) => ({
      ...base,
      envelope_id: c.envelope_id,
      wallet_id: walletId,
      amount_minor: c.amount_minor,
    }))
    // Any uncategorized remainder (incl. tax/rounding) falls back to the
    // receipt-level envelope so the totals reconcile.
    const remainder = totalMinor - categorizedTotal
    if (remainder > 0) {
      rows.push({
        ...base,
        envelope_id: envelopeId,
        wallet_id: walletId,
        amount_minor: remainder,
      })
    }
  } else if (splits.length > 0) {
    rows = splits.map((s) => ({
      ...base,
      envelope_id: envelopeId,
      wallet_id: s.wallet_id,
      amount_minor: s.amount_minor,
    }))
  } else {
    rows = [
      {
        ...base,
        envelope_id: envelopeId,
        wallet_id: null,
        amount_minor: totalMinor,
      },
    ]
  }

  // Merge rows that share the same envelope and wallet so that the
  // tax/rounding remainder folds into an existing category row instead of
  // creating a duplicate transaction (e.g. one receipt → two transactions
  // with different amounts that happen to sum to the total).
  if (rows.length > 1) {
    const merged = new Map<string, (typeof rows)[number]>()
    for (const row of rows) {
      const key = `${row.envelope_id ?? ""}|${row.wallet_id ?? ""}`
      const existing = merged.get(key)
      if (existing) {
        existing.amount_minor += row.amount_minor
      } else {
        merged.set(key, { ...row })
      }
    }
    rows = [...merged.values()]
  }

  const { error: txnError } = await supabase.from("transactions").insert(rows)
  if (txnError) throw new Error(txnError.message)

  await supabase
    .from("receipts")
    .update({ status: "approved", merchant: merchant || null })
    .eq("id", receiptId)

  revalidatePath("/receipts")
  revalidatePath("/dashboard")
  revalidatePath("/wallets")
  revalidatePath("/transactions")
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
