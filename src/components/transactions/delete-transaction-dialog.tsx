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

  const payment = Boolean(transaction.debt_id)
  const label = transaction.merchant ?? transaction.note ?? "Transaction"

  function handleDelete() {
    startTransition(async () => {
      try {
        const result = await deleteTransaction(transaction.id, transaction.debt_id)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(payment ? "Payment reversed" : "Transaction deleted")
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
          <DialogTitle>{payment ? "Reverse payment" : "Delete"} “{label}”?</DialogTitle>
          <DialogDescription>
            {payment
              ? "Remove this expense and restore the debt balance and installment progress."
              : "This transaction will be removed permanently. This action cannot be undone."}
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
            {pending ? "Working…" : payment ? "Reverse payment" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
