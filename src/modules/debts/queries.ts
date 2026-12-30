import type { readForm } from "./rules"
import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import type { Debt } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]
type Values = ReturnType<typeof readForm>

export async function getDebts(scope: FinancialScope): Promise<Debt[]> {
  const householdIds = (await resolveScope(scope)).map(h => h.id)
  if (!householdIds.length) return []
  const { supabase } = await requireUser()

  const { data, error: dataError } = await supabase
    .from("debts")
    .select("*")
    .not("currency_code", "is", null)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
    .in("household_id", householdIds)
  if (dataError) throw new Error("Could not load data.")
  const debts = (data ?? []) as Debt[]
  const existing = debts.filter(d => d.payment_base_minor == null)
  if (!existing.length) return debts.map(d => ({ ...d, has_payments: true }))
  const { data: links, error } = await supabase.from("transactions")
    .select("debt_id").in("debt_id", existing.map(d => d.id))
  if (error) throw new Error("Could not verify payment history.")
  const ids = new Set(links.map(t => t.debt_id))
  return debts.map(d => ({
    ...d, has_payments: d.payment_base_minor != null || ids.has(d.id),
  }))
}

export async function getDebtById(id: string): Promise<Debt | null> {
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase.from("debts").select("*").eq("id", id).maybeSingle()
  if (dataError) throw new Error("Could not load data.")
  return data as Debt | null
}

export function insertDebt(supabase: Client, userId: string, householdId: string, currency: string, values: Values) {
  return supabase
    .from("debts")
    .insert({ user_id: userId, household_id: householdId, currency_code: currency, ...values })
}

export function updateDebtRow(supabase: Client, householdId: string, id: string, values: Values) {
  return supabase
    .from("debts")
    .update(values)
    .eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
}

export function archiveDebtRow(supabase: Client, householdId: string, id: string) {
  return supabase
    .from("debts")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
}

export function deleteDebtRow(supabase: Client, householdId: string, id: string) {
  return supabase.from("debts").delete().eq("id", id)
    .eq("household_id", householdId)
    .select("id").single()
}
