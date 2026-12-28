import type { Wallet } from "@/lib/supabase/types"

// Only call with a current member household. SQL rechecks at write time.
export function canUseWallet(wallet: Wallet, householdId: string, currency: string | null) {
  return Boolean(householdId && currency && !wallet.archived_at &&
    wallet.currency_code === currency &&
    (wallet.ownedByViewer || wallet.sharedHouseholdIds?.includes(householdId)))
}
