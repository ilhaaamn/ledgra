import type { Database } from "@/lib/supabase/types"
import type { requireUser } from "@/lib/queries"
import type { preparePosting } from "./rules"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]
type Posting = Extract<ReturnType<typeof preparePosting>, { ok: true }>["row"]

export function insertPosting(supabase: Client, row: Posting) {
  return supabase.from("transactions").insert(row)
}

type Functions = Database["public"]["Functions"]

export function postDebtPayment(supabase: Client, args: Functions["record_debt_payment"]["Args"]) {
  return supabase.rpc("record_debt_payment", args)
}

export function postReceipt(supabase: Client, args: Functions["approve_receipt"]["Args"]) {
  return supabase.rpc("approve_receipt", args)
}

export function reverseDebtPayment(supabase: Client, args: Functions["reverse_debt_payment"]["Args"]) {
  return supabase.rpc("reverse_debt_payment", args)
}
