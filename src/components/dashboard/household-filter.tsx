"use client"

import { householdLabel } from "@/modules/households/view-label"
import { Home } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

import type { Household } from "@/lib/supabase/types"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function HouseholdFilter({
  households,
  selected,
}: {
  households: Household[]
  selected: string | null
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const apply = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value === "all") {
        params.delete("household")
      } else {
        params.set("household", value)
      }
      router.push(`${pathname}?${params.toString()}`)
    },
    [pathname, router, searchParams],
  )

  return (
    <Select value={selected ?? "all"} onValueChange={apply}>
      <SelectTrigger className="gap-2">
        <Home className="size-4" />
        <SelectValue placeholder="All households" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All households</SelectItem>
        {households.map((h) => (
          <SelectItem key={h.id} value={h.id}>
            {householdLabel(h, households)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
