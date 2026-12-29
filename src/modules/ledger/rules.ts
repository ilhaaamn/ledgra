import { z } from "zod"

import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import { postingInstant } from "@/lib/dates"

const optionalId = z.union([z.uuid(), z.literal("")]).optional()
export const manualTransaction = z.object({
  type: z.enum(["income", "expense"]),
  amount: z.string().trim().regex(/^(?:\d+\.?\d*|\.\d+)$/),
  household_id: z.uuid(),
  currency_code: z.string().optional(),
  envelope_id: optionalId,
  wallet_id: optionalId,
  merchant: z.string().trim().optional(),
  note: z.string().trim().optional(),
  occurred_at: z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.literal("")]).optional(),
})

export function preparePosting(
  input: z.infer<typeof manualTransaction>,
  household: { currency_code: string; reporting_timezone: string } | null,
  userId: string,
  now: string,
) {
  const { amount, household_id, occurred_at, ...fields } = input
  if (!household || (fields.currency_code && fields.currency_code !== household.currency_code)) {
    return { ok: false, error: "Check the household and currency before saving." } as const
  }
  const decimals = decimalsFor(household.currency_code)
  let amount_minor: number
  let instant: string
  try {
    amount_minor = parseAmountToMinor(amount, decimals)
    if (amount_minor <= 0) throw new Error("Nonpositive amount")
    instant = occurred_at ? postingInstant(occurred_at, household.reporting_timezone) : now
  } catch {
    return { ok: false, error: `Check the date and enter a positive amount with up to ${decimals} decimal places.` } as const
  }

  const row = {
    user_id: userId,
    household_id,
    type: fields.type,
    amount_minor,
    merchant: fields.merchant || null,
    note: fields.note || null,
    envelope_id: fields.envelope_id || null,
    wallet_id: fields.wallet_id || null,
    occurred_at: instant,
    currency_code: household.currency_code,
    source: "manual" as const,
  }
  return { ok: true, row } as const
}
