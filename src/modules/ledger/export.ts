import { localDay } from "@/lib/dates"
import { decimalAmount, decimalsFor } from "@/lib/money"
import type { Transaction } from "@/lib/supabase/types"
import { getHouseholds, getHouseholdMembersWithProfiles } from "@/modules/households/queries"
import type { FinancialScope } from "@/modules/households/scope"
import { activityReader, activityReferences } from "./activity"
import { csvRow } from "./csv"

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
const invalid = () => new Response("Invalid Activity filters.", { status: 400, headers })

export async function exportActivity(request: Request, scope: FinancialScope) {
  // Scope comes only from the route. Never continue a caller-provided page.
  const params: Record<string, string> = Object.create(null)
  const fields = new URL(request.url).searchParams
  if (request.body) {
    if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return invalid()
    for (const [key, value] of new URLSearchParams(await request.text())) fields.append(key, value)
  }
  for (const [key, value] of fields) {
    if (["at", "after", "receipt_id", "transaction_id"].includes(key)) continue
    if (Object.hasOwn(params, key) || !value) return invalid()
    params[key] = value
  }

  const ledgers = (await getHouseholds()).filter(h => scope.kind === "all" || scope.householdId === h.id)
  if (scope.kind === "household" && !ledgers.length) {
    return new Response("Activity unavailable.", { status: 404, headers })
  }
  const read = await activityReader(scope)
  const first = await read(params)
  if (!first || Object.keys(params).some(key => !Object.hasOwn(first.filters, key))) return invalid()

  const included = ledgers.filter(h => !first.filters.household || first.filters.household === h.id)
  const [references, groups] = await Promise.all([
    activityReferences(scope),
    Promise.all(included.map(h => getHouseholdMembersWithProfiles(h.id))),
  ])
  const households = new Map(included.map(h => [h.id, h]))
  const members = new Map(groups.flat().map(m => [m.user_id, m.display_name]))
  const envelopes = new Map(references.envelopes.map(e => [e.id, e.name]))
  const wallets = new Map(references.wallets.map(w => [w.id, w.name]))

  function row(t: Transaction) {
    const ledger = households.get(t.household_id)
    if (!ledger || !t.currency_code || ledger.currency_code !== t.currency_code || !Number.isSafeInteger(t.amount_minor)) {
      throw new Error("Could not verify transaction.")
    }
    return csvRow([
      t.id, localDay(ledger.reporting_timezone, new Date(t.occurred_at)), t.occurred_at,
      ledger.reporting_timezone, ledger.name, members.get(t.user_id) || "Member " + t.user_id.slice(0, 8),
      t.type, t.currency_code, decimalAmount(t.amount_minor, decimalsFor(t.currency_code)), String(t.amount_minor),
      t.merchant ?? "", t.note ?? "",
      t.envelope_id ? envelopes.get(t.envelope_id) ?? "Unavailable" : "Uncategorized",
      t.wallet_id ? wallets.get(t.wallet_id) ?? "Unavailable" : "",
    ])
  }

  const encoder = new TextEncoder()
  let next = first.next
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode("\uFEFF" + csvRow([
        "Transaction ID", "Date", "Occurred at", "Time zone", "Household", "Member",
        "Type", "Currency", "Amount", "Amount (minor units)", "Merchant", "Note", "Envelope", "Wallet",
      ]) + first.transactions.map(row).join("")))
    },
    async pull(controller) {
      if (!next) return controller.close()
      const page = await read(Object.fromEntries(new URLSearchParams(next)))
      if (!page) throw new Error("Invalid continuation.")
      next = page.next
      controller.enqueue(encoder.encode(page.transactions.map(row).join("")))
    },
  })
  return new Response(body, { headers: {
    ...headers,
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="ledgra-activity.csv"',
  } })
}
