"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Copy, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { HouseholdMember } from "@/lib/supabase/types"

export function HouseholdMembers({
  members,
  inviteCode,
  isCreator,
}: {
  householdId: string
  members: HouseholdMember[]
  inviteCode: string
  isCreator: boolean
}) {
  const [copied, setCopied] = useState(false)

  async function copyInviteCode() {
    try {
      await navigator.clipboard.writeText(inviteCode)
      setCopied(true)
      toast.success("Invite code copied")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Could not copy invite code")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <ul className="grid gap-2">
          {members.map((member) => (
            <li
              key={member.user_id}
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <span className="font-mono text-muted-foreground">
                {member.user_id.slice(0, 8)}…
              </span>
              <span className="text-muted-foreground">
                Joined {new Date(member.joined_at).toLocaleDateString()}
              </span>
            </li>
          ))}
        </ul>

        {isCreator && (
          <div className="rounded-lg border bg-muted/50 p-3">
            <p className="text-sm font-medium">Invite Code</p>
            <p className="text-muted-foreground text-xs">
              Share this code with others to join your household.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 rounded-md bg-background px-3 py-2 font-mono text-sm ring-1 ring-foreground/10">
                {inviteCode}
              </code>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={copyInviteCode}
              >
                {copied ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}