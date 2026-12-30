import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import type { Receipt } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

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
