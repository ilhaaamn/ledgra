"use client"

import { User } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

import { type HouseholdMemberWithProfile } from "@/modules/households/queries"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"

export function MemberFilter({
  members,
  selected,
}: {
  members: HouseholdMemberWithProfile[]
  selected: string | null
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const apply = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value === "all") {
        params.delete("member")
      } else {
        params.set("member", value)
      }
      router.push(`${pathname}?${params.toString()}`)
    },
    [pathname, router, searchParams],
  )

  return (
    <Select value={selected ?? "all"} onValueChange={apply}>
      <SelectTrigger className="gap-2">
        <User className="size-4" />
        <SelectValue placeholder="All members" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All members</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.user_id} value={m.user_id}>
            <div className="flex items-center gap-2">
              <Avatar size="sm">
                <AvatarFallback className="bg-muted text-xs">
                  {(m.display_name ?? "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="truncate">
                {m.display_name ?? "Unknown member"}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
