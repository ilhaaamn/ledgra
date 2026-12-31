"use client"

import { householdLabel } from "@/modules/households/view-label"
import { CheckIcon, ChevronsUpDown, PlusCircleIcon, UserIcon, UserPlusIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { submitHousehold } from "./submit-household"
import { joinHousehold } from "@/app/(app)/households/actions"
import { cn } from "@/lib/utils"
import type { Household } from "@/lib/supabase/types"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"

const PALETTE = [
  "bg-brand text-brand-foreground",
  "bg-chart-2 text-ink",
  "bg-chart-3 text-ink",
  "bg-chart-4 text-ink",
  "bg-chart-5 text-ink",
]

function householdColor(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0
  }
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

function householdInitial(name: string) {
  return name.charAt(0).toUpperCase()
}

function CreateHouseholdDialog({
  account,
  open,
  onOpenChange,
}: {
  account: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState("")
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim()) return
    startTransition(async () => {
      const result = await submitHousehold(account, name.trim())
      if (result && "error" in result) {
        toast.error(result.error)
      } else if (result && "householdId" in result) {
        onOpenChange(false)
        setName("")
        router.push(`/${result.householdId}/dashboard`)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Household</DialogTitle>
          <DialogDescription>
            Create a new household to share finances with family or roommates.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <Input
            placeholder="Household name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || isPending}>
              {isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function JoinHouseholdDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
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
        onOpenChange(false)
        setCode("")
        toast.success("Joined household")
        router.refresh()
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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

export function HouseholdSwitcher({
  account,
  households,
  currentHouseholdId,
  currentSubPath = "",
}: {
  account: string
  households: Household[]
  currentHouseholdId: string | null | undefined
  currentSubPath?: string
}) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [joinDialogOpen, setJoinDialogOpen] = useState(false)

  const current = households.find((h) => h.id === currentHouseholdId)
  const isPersonal = currentHouseholdId === null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="min-w-0 w-full justify-start gap-2 px-2 md:gap-3 md:px-3.5 text-muted-foreground hover:text-foreground"
          >
            {isPersonal ? (
              <Avatar size="sm">
                <AvatarFallback className="bg-lilac text-ink">
                  <UserIcon className="size-3.5" />
                </AvatarFallback>
              </Avatar>
            ) : current ? (
              <Avatar size="sm">
                <AvatarFallback className={householdColor(current.id)}>
                  {householdInitial(current.name)}
                </AvatarFallback>
              </Avatar>
            ) : (
              <Avatar size="sm">
                <AvatarFallback>
                  <ChevronsUpDown className="size-3.5" />
                </AvatarFallback>
              </Avatar>
            )}
            <span className="truncate text-sm font-semibold">
              {isPersonal ? "All finances" : current ? householdLabel(current, households) : "Select household"}
            </span>
            <ChevronsUpDown className="ml-auto size-3.5 shrink-0 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Overview</DropdownMenuLabel>
          <DropdownMenuItem
            className={cn("gap-3", isPersonal && "font-semibold")}
            onSelect={() => router.push("/dashboard")}
          >
            <Avatar size="sm">
              <AvatarFallback className="bg-lilac text-ink">
                <UserIcon className="size-3.5" />
              </AvatarFallback>
            </Avatar>
            <span className="flex-1">All finances</span>
            {isPersonal && <CheckIcon className="size-4 text-primary" />}
          </DropdownMenuItem>

          {households.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Households</DropdownMenuLabel>
              {households.map((household) => {
                const isActive = household.id === currentHouseholdId
                return (
                  <DropdownMenuItem
                    key={household.id}
                    className={cn("gap-3", isActive && "font-semibold")}
                    onSelect={() =>
                      router.push(`/${household.id}${currentSubPath ? `/${currentSubPath}` : "/dashboard"}`)
                    }
                  >
                    <Avatar size="sm">
                      <AvatarFallback className={householdColor(household.id)}>
                        {householdInitial(household.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex-1 truncate">{householdLabel(household, households)}</span>
                    {isActive && <CheckIcon className="size-4 text-primary" />}
                  </DropdownMenuItem>
                )
              })}
            </>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="gap-3 text-muted-foreground"
            onSelect={() => setDialogOpen(true)}
          >
            <PlusCircleIcon className="size-4" />
            Create Household
          </DropdownMenuItem>
          <DropdownMenuItem
            className="gap-3 text-muted-foreground"
            onSelect={() => setJoinDialogOpen(true)}
          >
            <UserPlusIcon className="size-4" />
            Join Household
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateHouseholdDialog account={account} open={dialogOpen} onOpenChange={setDialogOpen} />
      <JoinHouseholdDialog open={joinDialogOpen} onOpenChange={setJoinDialogOpen} />
    </>
  )
}