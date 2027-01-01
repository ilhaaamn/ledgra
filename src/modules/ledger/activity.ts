import type { Transaction } from "@/lib/supabase/types"
import { z } from "zod"
import { calendarRange } from "@/lib/dates"
import { decimalsFor } from "@/lib/money"
import { resolveScope } from "@/modules/households/queries"
import type { FinancialScope, Ledger } from "@/modules/households/scope"
import { requireUser } from "@/modules/identity/queries"

export type ActivityParams = Record<string, string | string[] | undefined>
const amount = z.string().regex(/^\d{1,12}(\.\d{1,3})?$/)
const uuid = z.guid()
const schema = z.object({
  q: z.string().max(160), household: uuid, member: uuid, envelope: uuid, wallet: uuid,
  type: z.enum(["income", "expense"]),
  from: z.iso.date(), to: z.iso.date(), min: amount, max: amount,
  at: z.iso.datetime({ offset: true }), after: uuid,
  receipt_id: uuid, transaction_id: uuid,
}).partial().refine(f => !!f.at === !!f.after &&
  !(f.from && f.to && f.from > f.to) &&
  !(f.min && f.max && Number(f.min) > Number(f.max)))

type Filters = z.infer<typeof schema>
const pageSize = 50

// Inclusive major-unit bounds. Round inward when another currency has fewer digits.
function bound(value: string, decimals: number, lower: boolean) {
  const [whole, fraction = ""] = value.split(".")
  const minor = Number(whole + fraction.padEnd(decimals, "0").slice(0, decimals))
  return minor + Number(lower && /[1-9]/.test(fraction.slice(decimals)))
}

function ledgerClause(h: Ledger, f: Filters) {
  const parts = [`household_id.eq.${h.id}`]
  const decimals = decimalsFor(h.currency_code)
  if (f.min) parts.push(`amount_minor.gte.${bound(f.min, decimals, true)}`)
  if (f.max) parts.push(`amount_minor.lte.${bound(f.max, decimals, false)}`)
  if (f.from) parts.push(`occurred_at.gte.${calendarRange(f.from, f.from, h.reporting_timezone).start}`)
  if (f.to) parts.push(`occurred_at.lt.${calendarRange(f.to, f.to, h.reporting_timezone).end}`)
  return `and(${parts.join(",")})`
}

// History only. RLS must allow both the reference and a transaction in scope.
// Keep the active lists used for posting and conversion separate.
export async function activityReferences(scope: FinancialScope) {
  const { supabase } = await requireUser()
  const ids = (await resolveScope(scope)).map(h => h.id)
  async function options(table: "envelopes" | "wallets") {
    const items: { id: string; name: string }[] = []
    if (!ids.length) return items
    // Advance until empty even if PostgREST caps the response below our limit.
    for (;;) {
      let query = supabase.from(table).select("id,name,archived_at,transactions!inner()")
        .in("transactions.household_id", ids).not("transactions.currency_code", "is", null)
        .order("id").limit(500)
      const last = items.at(-1)
      if (last) query = query.gt("id", last.id)
      const { data, error } = await query
      if (error) throw new Error("Could not load transaction filters.")
      if (!data.length) return items.sort((a, b) => a.name.localeCompare(b.name))
      for (const { id, name, archived_at } of data) {
        items.push({ id, name: archived_at ? name + " (archived)" : name })
      }
    }
  }

  const [envelopes, wallets] = await Promise.all([options("envelopes"), options("wallets")])
  return { envelopes, wallets }
}

export async function searchActivity(scope: FinancialScope, params: ActivityParams) {
  const read = await activityReader(scope)
  return read(params)
}

// Resolve request cookies and the allowed ledgers before a download starts.
// Later pages reuse that upper bound and still run under the viewer's RLS.
export async function activityReader(scope: FinancialScope) {
  const { supabase } = await requireUser()
  const allowed = await resolveScope(scope)
  return (params: ActivityParams) => readPage(supabase, allowed, params)
}

async function readPage(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  allowed: Ledger[],
  params: ActivityParams,
) {
  const parsed = schema.safeParse(Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== "" && value !== undefined)
  ))
  if (!parsed.success) return null
  const f = parsed.data
  const ledgers = allowed.filter(h => !f.household || f.household === h.id)
  const ids = ledgers.map(h => h.id)
  const zones = new Map(ledgers.map(h => [h.id, h.reporting_timezone]))
  // An empty embed lets PostgREST test the related name without materializing
  // a capped list of matching envelope IDs or interpolating it into the URL.
  const base = () => supabase.from("transactions").select("*,matched:envelopes()")
    .not("currency_code", "is", null).in("household_id", ids)
    .order("occurred_at", { ascending: false }).order("id", { ascending: false })

  async function read(query: ReturnType<typeof base>) {
    if (!ids.length) return []
    const { data, error } = await query.overrideTypes<Transaction[], { merge: false }>()
    if (error) throw new Error("Could not load transaction history.")
    return data.map(t => ({ ...t, reporting_timezone: zones.get(t.household_id) }))
  }

  let query = base()
  if (f.member) query = query.eq("user_id", f.member)
  if (f.wallet) query = query.eq("wallet_id", f.wallet)
  if (f.envelope) query = query.eq("envelope_id", f.envelope)
  if (f.type) query = query.eq("type", f.type)
  if (f.from || f.to || f.min || f.max) query = query.or(ledgers.map(h => ledgerClause(h, f)).join(","))
  if (f.q?.trim() && ids.length) {
    // PostgreSQL's ***= treats the remainder as literal text. Quote for PostgREST too.
    const literal = "***=" + f.q.trim()
    const pattern = JSON.stringify(literal)
    query = query.filter("matched.name", "imatch", literal)
      .or(`merchant.imatch.${pattern},note.imatch.${pattern},matched.not.is.null`)
  }
  // Keep the database timestamp intact, including microseconds.
  if (f.at && f.after) query = query.or(`occurred_at.lt.${f.at},and(occurred_at.eq.${f.at},id.lt.${f.after})`)
  const detail = f.transaction_id ? base().eq("id", f.transaction_id)
    : f.receipt_id ? base().eq("receipt_id", f.receipt_id) : null
  const [rows, linked] = await Promise.all([read(query.limit(pageSize + 1)), detail ? read(detail.limit(1)) : []])
  const transactions = rows.slice(0, pageSize)
  const last = transactions.at(-1)
  const filters = new URLSearchParams()
  for (const [key, value] of Object.entries(f)) {
    if (value && !["at", "after", "receipt_id", "transaction_id"].includes(key)) filters.set(key, value)
  }
  const first = filters.toString()
  if (last && rows.length > pageSize) {
    filters.set("at", last.occurred_at)
    filters.set("after", last.id)
  }
  return { transactions, linked: linked[0], filters: f, first, next: rows.length > pageSize ? filters.toString() : null }
}
