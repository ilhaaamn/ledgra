"use server"

import { postingInstant } from "@/lib/dates"
import { revalidatePath } from "next/cache"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { requireLedger, requireUser } from "@/lib/queries"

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

type WalletSplitInput = { wallet_id?: unknown; amount?: unknown }
type ItemCategoryInput = { envelope_id?: unknown; amount_minor?: unknown }

function parseJsonArray<T>(raw: string): T[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed as T[]
    throw new Error("Expected array")
  } catch {
    throw new Error("Invalid receipt allocations")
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

  const ledger = await requireLedger(householdId)
  const { data: receipt } = await supabase.from("receipts").select("currency_code, status, raw_ai")
    .eq("id", receiptId).eq("household_id", householdId).single()
  const detected = (receipt?.raw_ai as { currency?: string } | null)?.currency
  if (!receipt || receipt.status !== "done" || receipt.currency_code !== ledger.currency_code ||
      (detected && detected.trim().toUpperCase() !== ledger.currency_code) ||
      (formData.has("currency_code") && formData.get("currency_code") !== ledger.currency_code))
    throw new Error("Check receipt status and currency.")
  const decimals = decimalsFor(ledger.currency_code)
  const totalMinor = parseAmountToMinor(amountInput, decimals)
  if (totalMinor <= 0) throw new Error("Invalid receipt amount")
  const occurredAtIso = postingInstant(occurredAt, ledger.reporting_timezone)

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
  if (splits.some(s => !s.wallet_id || s.amount_minor <= 0)) throw new Error("Invalid split")

  const totalAssigned = splits.reduce((sum, s) => sum + s.amount_minor, 0)
  if (splits.length > 0 && totalAssigned !== totalMinor) {
    throw new Error("Wallet amounts must add up to the total")
  }

  const categories = parseJsonArray<ItemCategoryInput>(
    String(formData.get("item_categories") ?? ""),
  )
    .map((c) => ({
      envelope_id: typeof c.envelope_id === "string" ? c.envelope_id : null,
      amount_minor: typeof c.amount_minor === "number" ? c.amount_minor : NaN,
    }))
    .filter((c) => {
      if (!Number.isSafeInteger(c.amount_minor) || c.amount_minor < 0) throw new Error("Invalid item amount")
      return c.envelope_id && c.amount_minor > 0
    })

  const base = {
    user_id: user.id,
    household_id: householdId, currency_code: ledger.currency_code,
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
    if (categorizedTotal > totalMinor)
      throw new Error("Check receipt allocations")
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

  // Apply wallet splits in form order without dropping category allocations.
  if (categories.length && splits.length > 1) {
    let index = 0
    let available = splits[index].amount_minor
    rows = rows.flatMap(row => {
      const parts = []
      let remaining = row.amount_minor
      while (remaining > 0) {
        if (!available) available = splits[++index].amount_minor
        const amount = Math.min(available, remaining)
        parts.push({ ...row, wallet_id: splits[index].wallet_id, amount_minor: amount })
        available -= amount
        remaining -= amount
      }
      return parts
    })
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
