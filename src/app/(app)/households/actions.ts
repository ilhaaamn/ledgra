"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/modules/identity/queries"
import { createAdminClient } from "@/lib/supabase/server"

export async function createHousehold(name: string | null, request: string, account: string,
  preview?: { currency: string; zone: string },
) {
  const { supabase, user } = await requireUser()
  if (account !== user.id) return { error: "Account changed. Reload before continuing." }
  if (name !== null && name.trim().length < 2) return { error: "Enter at least two characters." }

  const { data, error } = await supabase.rpc("create_household_once", {
    p_request: request, p_name: name,
    p_currency: preview?.currency ?? null, p_zone: preview?.zone ?? null,
  })
  if (error || !data) return { error: "Creation unconfirmed. Check Households and retry the same request." }
  if (data === "stale") return { error: "Profile defaults changed. Review the currency and timezone before submitting again." }
  if (data === "missing") return { missing: true }
  if (data === "conflict") return { error: "Request already used. Check Households." }
  if (data === "unavailable") return { unavailable: true }

  revalidatePath("/", "layout")
  return { householdId: data }
}

export async function updateHousehold(
  householdId: string,
  name: string,
): Promise<{ error: string } | { success: true }> {
  const { supabase, user } = await requireUser()

  if (name.length < 2) return { error: "Name must be at least 2 characters." }

  const { data: household, error: fetchError } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .maybeSingle()

  if (fetchError || !household) return { error: "Household not found." }

  if (household.created_by !== user.id)
    return { error: "Only the creator can update this household." }

  const { error: updateError } = await supabase
    .from("households")
    .update({ name })
    .eq("id", householdId)

  if (updateError) return { error: updateError.message }

  revalidatePath("/households")
  revalidatePath(`/${householdId}/dashboard`)
  return { success: true }
}

export async function deleteHousehold(
  householdId: string,
): Promise<{ error: string } | { success: true }> {
  const { supabase, user } = await requireUser()

  const { data: household, error: fetchError } = await supabase
    .from("households")
    .select("*")
    .eq("id", householdId)
    .maybeSingle()

  if (fetchError || !household) return { error: "Household not found." }

  if (household.created_by !== user.id)
    return { error: "Only the creator can delete this household." }

  // Delete the parent while creator membership still exists. Foreign keys
  // remove links and memberships together with the authorized household.
  const { error: deleteError } = await supabase
    .from("households")
    .delete()
    .eq("id", householdId)
    .select("id").single()

  if (deleteError) return { error: deleteError.message }

  revalidatePath("/households")
  revalidatePath("/", "layout")
  return { success: true }
}

export async function joinHousehold(
  inviteCode: string,
  setupAccount?: string,
): Promise<{ error: string } | { success: true; householdId?: string }> {
  const { supabase, user } = await requireUser()

  if (setupAccount !== undefined && setupAccount !== user.id) return { error: "Account changed. Reload first." }
  const admin = createAdminClient()

  const { data: household, error: fetchError } = await admin
    .from("households")
    .select("*")
    .eq("invite_code", inviteCode)
    .maybeSingle()

  if (fetchError || !household) return { error: "Invalid invite code." }

  const { data: existing, error: checkError } = await supabase
    .from("household_members")
    .select("user_id")
    .eq("household_id", household.id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (checkError) return { error: "Cannot verify membership. Retry later." }
  if (existing && setupAccount) return { success: true, householdId: household.id }
  if (existing) return { error: "You are already a member of this household." }

  const { error: memberError } = await admin
    .from("household_members")
    .insert({ household_id: household.id, user_id: user.id })

  if (memberError) return { error: memberError.message }

  revalidatePath("/households")
  revalidatePath("/", "layout")
  return setupAccount ? { success: true, householdId: household.id } : { success: true }
}

export async function leaveHousehold(
  householdId: string,
): Promise<{ error: string } | { success: true }> {
  const { supabase, user } = await requireUser()

  const { data: members, error: membersError } = await supabase
    .from("household_members")
    .select("user_id")
    .eq("household_id", householdId)

  if (membersError) return { error: membersError.message }

  const isMember = members?.some((m) => m.user_id === user.id)
  if (!isMember) return { error: "You are not a member of this household." }

  if (members.length === 1)
    return {
      error: "You are the only member. Delete the household instead.",
    }

  const { error: leaveError } = await supabase
    .from("household_members")
    .delete()
    .eq("household_id", householdId)
    .eq("user_id", user.id)

  if (leaveError) return { error: leaveError.message }

  revalidatePath("/households")
  revalidatePath("/", "layout")
  return { success: true }
}

export async function linkWallet(
  householdId: string,
  walletId: string,
): Promise<{ error: string } | { success: true }> {
  const { supabase, user } = await requireUser()

  const { data: membership } = await supabase
    .from("household_members")
    .select("user_id")
    .eq("household_id", householdId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) return { error: "You are not a member of this household." }

  const { data: wallet } = await supabase
    .from("wallets")
    .select("id")
    .eq("id", walletId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!wallet) return { error: "Wallet not found." }

  const { error: linkError } = await supabase
    .from("household_wallets")
    .insert({ household_id: householdId, wallet_id: walletId })

  if (linkError) return { error: linkError.message }

  revalidatePath("/households")
  revalidatePath("/", "layout")
  return { success: true }
}

export async function unlinkWallet(
  householdId: string,
  walletId: string,
): Promise<{ error: string } | { success: true }> {
  const { supabase, user } = await requireUser()

  const { data: membership } = await supabase
    .from("household_members")
    .select("user_id")
    .eq("household_id", householdId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) return { error: "You are not a member of this household." }

  const { error: unlinkError } = await supabase
    .from("household_wallets")
    .delete()
    .eq("household_id", householdId)
    .eq("wallet_id", walletId)
    .select("wallet_id").single()

  if (unlinkError) return { error: "Only the wallet owner can remove this link." }

  revalidatePath("/households")
  revalidatePath("/", "layout")
  return { success: true }
}
