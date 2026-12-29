import type { Household, HouseholdMember, HouseholdWallet } from "@/lib/supabase/types"
import { requireUser } from "@/modules/identity/queries"

export async function getAllHouseholds(): Promise<Household[]> {
  const { supabase, user } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", user.id)
  if (dataError) throw new Error("Could not load data.")

  if (!data?.length) return []

  const householdIds = data.map((m) => m.household_id)
  const { data: households, error: householdsError } = await supabase
    .from("households")
    .select("*")
    .in("id", householdIds)
    .order("created_at", { ascending: true })
  if (householdsError) throw new Error("Could not load data.")

  if (households?.length !== householdIds.length) throw new Error("Could not load data.")
  return households as Household[]
}

export type Ledger = Household & { currency_code: string; reporting_timezone: string }

export function isLedger(h: Household | null): h is Ledger {
  return !!h?.currency_code && !!h.reporting_timezone
}

export async function getHouseholds() {
  return (await getAllHouseholds()).filter(isLedger)
}

export type FinancialScope =
  | { kind: "all" }
  | { kind: "household"; householdId: string }

export function readScope(id: string | undefined): FinancialScope {
  return id === undefined ? { kind: "all" } : { kind: "household", householdId: id }
}

export function soleLedger(ledgers: Ledger[]) {
  return ledgers.length === 1 ? ledgers[0] : undefined
}

export async function resolveScope(scope: FinancialScope): Promise<Ledger[]> {
  if (scope.kind === "all") return getHouseholds()
  if (scope.kind !== "household") throw new Error("Invalid financial scope.")
  return [await requireLedger(scope.householdId)]
}

export async function requireLedger(id: string) {
  const ledger = await getHousehold(id)
  if (!ledger) throw new Error("Household currency and timezone must be verified.")
  return ledger
}

export async function getHousehold(householdId: string): Promise<Ledger | null> {
  if (typeof householdId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(householdId)) return null
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .maybeSingle()
  if (dataError) throw new Error("Could not load data.")

  return isLedger(data) ? data : null
}

export async function getHouseholdMembers(householdId: string): Promise<HouseholdMember[]> {
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("household_members")
    .select("*")
    .eq("household_id", householdId)
  if (dataError) throw new Error("Could not load data.")

  return (data ?? []) as HouseholdMember[]
}

export type HouseholdMemberWithProfile = HouseholdMember & {
  display_name: string | null
  email: string | null
}

export async function getHouseholdMembersWithProfiles(
  householdId: string,
): Promise<HouseholdMemberWithProfile[]> {
  const { supabase } = await requireUser()
  const { data: members, error: membersError } = await supabase
    .from("household_members")
    .select("household_id, user_id, joined_at")
    .eq("household_id", householdId)
  if (membersError) throw new Error("Could not load data.")

  if (!members?.length) return []

  const userIds = members.map((m) => m.user_id)
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds)
  if (profilesError) throw new Error("Could not load data.")

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p.display_name]))

  return members.map((m) => ({
    ...m,
    display_name: profileMap.get(m.user_id) ?? null,
    email: null,
  }))
}

export async function getHouseholdWallets(householdId: string): Promise<HouseholdWallet[]> {
  const { supabase } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("household_wallets")
    .select("*")
    .eq("household_id", householdId)
  if (dataError) throw new Error("Could not load data.")

  return (data ?? []) as HouseholdWallet[]
}
