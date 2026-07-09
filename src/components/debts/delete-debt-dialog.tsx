"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { deleteDebt } from "@/app/(app)/debts/actions"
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
import type { Debt } from "@/lib/supabase/types"

export function DeleteDebtDialog({
  debt,
  householdId,
  trigger,
}: {
  debt: Debt
  householdId: string
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteDebt(householdId, debt.id)
        toast.success("Debt deleted")
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not delete debt")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete “{debt.name}”?</DialogTitle>
          <DialogDescription>
            This debt record will be removed permanently. Payment transactions
            linked to this debt will be kept but unlinked.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={pending}
          >
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
