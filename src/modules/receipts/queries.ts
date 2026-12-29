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

export async function getPendingReceipts(householdId?: string): Promise<Receipt[]> {
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("receipts")
    .select("*")
    .not("currency_code", "is", null)
    .order("created_at", { ascending: false })

  if (householdId) {
    query = query.eq("household_id", householdId)
  } else {
    const { data: memberData, error: memberDataError } = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", user.id)
    if (memberDataError) throw new Error("Could not load data.")

    const householdIds = (memberData ?? []).map((m) => m.household_id)
    if (householdIds.length) {
      query = query.in("household_id", householdIds)
    }
  }

  const { data, error: dataError } = await query
  if (dataError) throw new Error("Could not load data.")
  return (data ?? []) as Receipt[]
}
