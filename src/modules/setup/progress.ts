import { z } from "zod"

export const steps = ["Preferences", "Household", "Wallet", "Envelopes", "Expense", "Dashboard"] as const
const schema = z.object({
  step: z.enum(steps),
  status: z.enum(["active", "dismissed", "complete"]),
  household: z.uuid().nullable(),
  skipped: z.array(z.enum(["Wallet", "Envelopes", "Expense"])).max(3),
}).strict()

export type Progress = z.infer<typeof schema>
export const initial: Progress = { step: "Preferences", status: "active", household: null, skipped: [] }
export const progressKey = (userId: string) => "ledgra:setup:v1:" + userId

export function restore(raw: string | null): Progress {
  if (!raw) return initial
  try {
    return schema.parse(JSON.parse(raw))
  } catch {
    return initial
  }
}

export function reconcile(progress: Progress, eligible: string[]): Progress {
  if (progress.household && !eligible.includes(progress.household) ||
      !progress.household && ["Wallet", "Envelopes", "Expense"].includes(progress.step)) {
    return { ...initial, step: "Household" }
  }
  return progress
}
