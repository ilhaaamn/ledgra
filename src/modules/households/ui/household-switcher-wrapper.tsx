"use client"

import { useViewHousehold } from "@/modules/households/ui/use-view-household"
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
  const currentHouseholdId = useViewHousehold(households)
  const currentSubPath = currentHouseholdId && segments[0] === currentHouseholdId
    ? segments.slice(1).join("/")
    : currentHouseholdId && pathname !== "/setup" ? segments[0] : ""

  return (
    <HouseholdSwitcher
      account={account}
      households={households}
      currentHouseholdId={currentHouseholdId}
      currentSubPath={currentSubPath}
    />
  )
}
