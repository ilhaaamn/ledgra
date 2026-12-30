import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import type { Debt } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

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
