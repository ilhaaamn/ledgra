"use server"

import { createHash } from "node:crypto"
import { revalidatePath } from "next/cache"
import { requireUser } from "@/modules/identity/queries"
import { requireLedger } from "@/modules/households/queries"
import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { categoryKey, type Draft } from "./starter"

// UUIDv8, scoped to the destination and category across all starter templates.
function starterId(household: string, key: string) {
  const bytes = createHash("sha256").update(JSON.stringify(["starter-v1", household, key])).digest()
  bytes[6] = (bytes[6] & 15) | 128
  bytes[8] = (bytes[8] & 63) | 128
  return bytes.toString("hex", 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
}

export async function applyStarter(account: string, household: string, currency: string, rows: Draft[]) {
  const { user, supabase } = await requireUser()
  const ledger = await requireLedger(household)
  if (user.id !== account || ledger.currency_code !== currency || !Array.isArray(rows)
    || !rows.length || rows.length > 4) throw new Error("Reload your budget")
  const seen = new Set<string>()
  const proposed = rows.map(row => {
    const name = row.name.trim()
    const key = categoryKey(name)
    const monthly_limit_minor = parseAmountToMinor(row.limit, decimalsFor(currency))
    if (key.length < 2 || name.length > 80 || seen.has(key) || monthly_limit_minor <= 0)
      throw new Error("Check names and limits")
    seen.add(key)
    return { id: starterId(ledger.id, key), name, monthly_limit_minor, user_id: user.id,
      household_id: ledger.id, currency_code: currency, main_category: "spending" as const, rollover: false }
  }).sort((a, b) => a.id.localeCompare(b.id))

  async function missing() {
    const { data, count, error } = await supabase.from("envelopes")
      .select("id,name,archived_at,currency_code", { count: "exact" }).eq("household_id", ledger.id)
    if (error || !data || count !== data.length) throw new Error("Incomplete budget")
    return proposed.filter(row => {
      const key = categoryKey(row.name)
      const matches = data.filter(e => e.id === row.id || categoryKey(e.name) === key)
      if (matches.some(e => e.archived_at || e.currency_code !== currency || categoryKey(e.name) !== key))
        throw new Error("Archived or renamed category")
      return !matches.length
    })
  }

  const batch = await missing()
  if (batch.length) {
    // One insert-only statement. A concurrent overlapping batch may win.
    const { error } = await supabase.from("envelopes").insert(batch)
    if (error && (await missing()).length) throw new Error("Review the latest categories")
    revalidatePath("/envelopes")
    revalidatePath("/setup")
    if (!error) return batch.length
  }
  return 0
}
