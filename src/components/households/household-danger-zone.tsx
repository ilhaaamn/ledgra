"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { LogOut, Trash2 } from "lucide-react"

import { deleteHousehold, leaveHousehold } from "@/app/(app)/households/actions"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export function HouseholdDangerZone({
  householdId,
  isCreator,
}: {
  householdId: string
  isCreator: boolean
}) {
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [leavePending, startLeaveTransition] = useTransition()
  const [deletePending, startDeleteTransition] = useTransition()

  function handleLeave() {
    startLeaveTransition(async () => {
      const result = await leaveHousehold(householdId)
      if (result && "error" in result) {
        toast.error(result.error)
      } else {
        toast.success("Left household")
        setLeaveOpen(false)
      }
    })
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const result = await deleteHousehold(householdId)
      if (result && "error" in result) {
        toast.error(result.error)
      } else {
        toast.success("Household deleted")
        setDeleteOpen(false)
      }
    })
  }

  return (
    <Card className="ring-destructive/20">
      <CardHeader>
        <CardTitle className="text-destructive">Danger Zone</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive" className="w-full justify-start gap-2">
              <LogOut className="size-4" />
              Leave Household
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Leave household?</DialogTitle>
              <DialogDescription>
                You will be removed from this household. You&apos;ll need a new
                invite code to rejoin.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLeaveOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleLeave}
                disabled={leavePending}
              >
                {leavePending ? "Leaving…" : "Leave"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {isCreator && (
          <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" className="w-full justify-start gap-2">
                <Trash2 className="size-4" />
                Delete Household
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete household?</DialogTitle>
                <DialogDescription>
                  This will permanently delete the household, remove all members,
                  and unlink all wallets. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDeleteOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={deletePending}
                >
                  {deletePending ? "Deleting…" : "Delete"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardContent>
    </Card>
  )
}