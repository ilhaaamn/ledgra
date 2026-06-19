"use client"

import { useState, useTransition } from "react"
import { UserPlus } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { joinHousehold } from "@/app/(app)/households/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export function JoinHouseholdButton() {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState("")
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!code.trim()) return
    startTransition(async () => {
      const result = await joinHousehold(code.trim())
      if (result && "error" in result) {
        toast.error(result.error)
      } else {
        setOpen(false)
        setCode("")
        toast.success("Joined household")
        router.refresh()
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <UserPlus className="mr-2 size-4" />
          Join Household
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Join Household</DialogTitle>
          <DialogDescription>
            Enter an invite code to join an existing household.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <Input
            placeholder="Invite code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
          />
          <DialogFooter>
            <Button type="submit" disabled={!code.trim() || isPending}>
              {isPending ? "Joining..." : "Join"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
