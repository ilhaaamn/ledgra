"use client"

import { usePathname } from "next/navigation"

import { HouseholdSwitcher } from "@/modules/households/ui/household-switcher"
import type { Household } from "@/lib/supabase/types"

export function HouseholdSwitcherWrapper({
  account, households,
}: {
  account: string
  households: Household[]
}) {
  const pathname = usePathname()

  const segments = pathname.split("/").filter(Boolean)
  const potentialHouseholdId = segments[0]

  const currentHouseholdId =
    households.some((h) => h.id === potentialHouseholdId)
      ? potentialHouseholdId
      : null

  const currentSubPath = currentHouseholdId ? segments.slice(1).join("/") : ""

  return (
    <HouseholdSwitcher
      account={account}
      households={households}
      currentHouseholdId={currentHouseholdId}
      currentSubPath={currentSubPath}
    />
  )
}
