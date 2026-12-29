import type { requireUser } from "@/lib/queries"
import type { preparePosting } from "./rules"

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"]
type Posting = Extract<ReturnType<typeof preparePosting>, { ok: true }>["row"]

export function insertPosting(supabase: Client, row: Posting) {
  return supabase.from("transactions").insert(row)
}
