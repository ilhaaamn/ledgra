"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { deleteTransaction } from "@/app/(app)/transactions/actions"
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
import type { Transaction } from "@/lib/supabase/types"

export function DeleteTransactionDialog({
  transaction,
  trigger,
}: {
  transaction: Transaction
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const label = transaction.merchant ?? transaction.note ?? "Transaction"

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteTransaction(transaction.id)
        toast.success("Transaction deleted")
        setOpen(false)
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Could not delete transaction",
        )
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete “{label}”?</DialogTitle>
          <DialogDescription>
            This transaction will be removed permanently. This action cannot be
            undone.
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
