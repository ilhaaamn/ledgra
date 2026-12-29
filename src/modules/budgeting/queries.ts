import { dayRange, monthRange, type DateRange } from "@/lib/dates"
import type { Envelope, Transaction } from "@/lib/supabase/types"
import { getHouseholds, requireLedger } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"

export type EnvelopeSpend = Envelope & { spent_minor: number }

export async function getEnvelopes(householdId?: string): Promise<Envelope[]> {
  const { supabase, user } = await requireUser()

  if (householdId) {
    const { data, error: dataError } = await supabase
      .from("envelopes")
      .select("*")
      .not("currency_code", "is", null)
      .eq("household_id", householdId)
      .is("archived_at", null)
      .order("created_at", { ascending: true })
    if (dataError) throw new Error("Could not load data.")
    return (data ?? []) as Envelope[]
  }

  const { data: memberData, error: memberDataError } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)
  if (memberDataError) throw new Error("Could not load data.")

  if (!memberData?.length) return []

  const householdIds = memberData.map((m) => m.household_id)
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
  range?: DateRange,
  householdId?: string,
  userId?: string,
): Promise<EnvelopeSpend[]> {
  if (!householdId) {
    const households = await getHouseholds()
    return (await Promise.all(households.map(h =>
      getEnvelopesWithSpend(range, h.id, userId)))).flat()
  }
  const { reporting_timezone: zone } = await requireLedger(householdId)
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
