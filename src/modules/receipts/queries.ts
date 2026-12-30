import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import type { Receipt } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]

export async function getReceiptById(id: string): Promise<Receipt | null> {
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("receipts")
    .select("*")
    .not("currency_code", "is", null)
    .eq("id", id)
    .maybeSingle()
  if (dataError) throw new Error("Could not load data.")
  return data as Receipt | null
}

export async function getPendingReceipts(scope: FinancialScope): Promise<Receipt[]> {
  const ids = (await resolveScope(scope)).map(h => h.id)
  if (!ids.length) return []
  const { supabase } = await requireUser()

  const { data, error: dataError } = await supabase
    .from("receipts")
    .select("*")
    .not("currency_code", "is", null)
    .order("created_at", { ascending: false })
    .in("household_id", ids)
  if (dataError) throw new Error("Could not load data.")
  return (data ?? []) as Receipt[]
}

export function insertReceipt(supabase: Client, userId: string, householdId: string, currency: string, storagePaths: string[]) {
  return supabase
    .from("receipts")
    .insert({ user_id: userId, household_id: householdId, currency_code: currency, storage_paths: storagePaths, status: "pending" })
    .select("id")
    .single()
}

export function getReceiptForApproval(supabase: Client, receiptId: string, householdId: string) {
  return supabase.from("receipts").select("currency_code, status, raw_ai")
    .eq("id", receiptId).eq("household_id", householdId).single()
}

export function getReceiptPaths(supabase: Client, receiptId: string) {
  return supabase
    .from("receipts")
    .select("storage_paths")
    .eq("id", receiptId)
    .single()
}

export function deleteReceiptRow(supabase: Client, receiptId: string) {
  return supabase.from("receipts").delete().eq("id", receiptId)
}
