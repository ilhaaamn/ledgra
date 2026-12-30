import { dayRange, monthRange, type DateRange } from "@/lib/dates"
import type { Envelope, Transaction } from "@/lib/supabase/types"
import { resolveScope } from "@/modules/households/queries"
import { type FinancialScope } from "@/modules/households/scope"
import { requireUser } from "@/modules/identity/queries"

export type EnvelopeSpend = Envelope & { spent_minor: number }

export async function getEnvelopes(scope: FinancialScope): Promise<Envelope[]> {
  const householdIds = (await resolveScope(scope)).map(h => h.id)
  if (!householdIds.length) return []
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("envelopes")
    .select("*")
    .not("currency_code", "is", null)
    .in("household_id", householdIds)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
  if (dataError) throw new Error("Could not load data.")

  return (data ?? []) as Envelope[]
}

export async function getEnvelopesWithSpend(
  range: DateRange | undefined,
  scope: FinancialScope,
  userId?: string,
): Promise<EnvelopeSpend[]> {
  if (scope.kind === "all") {
    const households = await resolveScope(scope)
    return (await Promise.all(households.map(h =>
      getEnvelopesWithSpend(range, { kind: "household", householdId: h.id }, userId)))).flat()
  }
  const [{ id: householdId, reporting_timezone: zone }] = await resolveScope(scope)
  const { supabase } = await requireUser()
  const { start, end } = range ? dayRange(range, zone) : monthRange(new Date(), zone)
  const envelopeQuery = supabase.from("envelopes").select("*")
    .eq("household_id", householdId).is("archived_at", null)
    .not("currency_code", "is", null).order("created_at", { ascending: true })
  let txnQuery = supabase.from("transactions").select("envelope_id, amount_minor, type")
    .eq("household_id", householdId).eq("type", "expense")
    .not("currency_code", "is", null).gte("occurred_at", start).lt("occurred_at", end)

  if (userId) {
    txnQuery = txnQuery.eq("user_id", userId)
  }

  const [{ data: envelopes, error: envelopesError }, { data: txns, error: txnsError }] = await Promise.all([
    envelopeQuery,
    txnQuery,
  ])
  if (envelopesError || txnsError) throw new Error("Could not load data.")

  const spentByEnvelope = new Map<string, number>()
  for (const t of (txns ?? []) as Pick<
    Transaction,
    "envelope_id" | "amount_minor" | "type"
  >[]) {
    if (!t.envelope_id) continue
    spentByEnvelope.set(
      t.envelope_id,
      (spentByEnvelope.get(t.envelope_id) ?? 0) + t.amount_minor,
    )
  }

  return ((envelopes ?? []) as Envelope[]).map((e) => ({
    ...e,
    spent_minor: spentByEnvelope.get(e.id) ?? 0,
  }))
}
