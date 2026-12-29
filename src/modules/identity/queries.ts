import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import type { Profile } from "@/lib/supabase/types"

export async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")
  return { supabase, user }
}

export async function getProfile(): Promise<Profile> {
  const { supabase, user } = await requireUser()
  const { data, error: dataError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle()
  if (dataError) throw new Error("Could not load data.")

  if (data) return data as Profile

  const { data: created, error: createdError } = await supabase
    .from("profiles")
    .insert({ id: user.id })
    .select("*")
    .single()
  if (createdError) throw new Error("Could not load data.")
  return created as Profile
}
