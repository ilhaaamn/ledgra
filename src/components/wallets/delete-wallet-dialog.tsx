"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { deleteWallet } from "@/app/(app)/wallets/actions"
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
import type { Wallet } from "@/lib/supabase/types"

export function DeleteWalletDialog({
  wallet,
  trigger,
}: {
  wallet: Wallet
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteWallet(wallet.id)
        toast.success("Wallet deleted")
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not delete wallet")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete “{wallet.name}”?</DialogTitle>
          <DialogDescription>
            This wallet will be removed permanently. Linked transactions will be
            kept but unassigned from any wallet.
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
