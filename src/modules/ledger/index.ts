import { getHousehold } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"
import { insertPosting } from "./queries"
import { manualTransaction, preparePosting } from "./rules"

export async function postManualTransaction(formData: FormData) {
  const { supabase, user } = await requireUser()
  if (formData.has("setup_account") && formData.get("setup_account") !== user.id) {
    return { ok: false, error: "Account changed. Reload setup first." } as const
  }
  const input = manualTransaction.safeParse(Object.fromEntries(formData))
  if (!input.success) {
    return { ok: false, error: "Check the transaction details and try again." } as const
  }

  const household = await getHousehold(input.data.household_id)
  const posting = preparePosting(input.data, household, user.id, new Date().toISOString())
  if (!posting.ok) return posting

  const { error, status } = await insertPosting(supabase, posting.row)
  if (error && (status === 0 || status === 408 || status >= 500)) {
    return { ok: false, error: "Save unconfirmed. Check Activity before retrying." } as const
  }
  if (error) {
    return { ok: false, error: "Could not save transaction. Check the details and try again." } as const
  }

  return { ok: true, householdId: posting.row.household_id } as const
}

export { postingRules } from "./rules"
export { postDebtPayment, postReceipt, reverseDebtPayment } from "./queries"
