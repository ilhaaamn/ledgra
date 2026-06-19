"use client"

import { usePathname } from "next/navigation"

import { HouseholdSwitcher } from "@/components/household-switcher"
import type { Household } from "@/lib/supabase/types"

export function HouseholdSwitcherWrapper({
  households,
}: {
  households: Household[]
}) {
  const pathname = usePathname()

  const segments = pathname.split("/").filter(Boolean)
  const potentialHouseholdId = segments[0]

  const currentHouseholdId =
    households.some((h) => h.id === potentialHouseholdId)
      ? potentialHouseholdId
      : null

  return (
    <HouseholdSwitcher
      households={households}
      currentHouseholdId={currentHouseholdId}
    />
  )
}
