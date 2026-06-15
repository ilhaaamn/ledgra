"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { deleteEnvelope } from "@/app/(app)/envelopes/actions"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Envelope } from "@/lib/supabase/types"

const NONE_REASSIGN = "none"

export function DeleteEnvelopeDialog({
  envelope,
  envelopes,
  hasTransactions,
  trigger,
}: {
  envelope: Envelope
  envelopes: Envelope[]
  hasTransactions: boolean
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [reassignToId, setReassignToId] = useState<string>(NONE_REASSIGN)
  const [pending, startTransition] = useTransition()

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteEnvelope(
          envelope.id,
          reassignToId === NONE_REASSIGN ? null : reassignToId,
        )
        toast.success("Envelope deleted")
        setOpen(false)
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Could not delete envelope",
        )
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete “{envelope.name}”?</DialogTitle>
          <DialogDescription>
            {hasTransactions
              ? "This envelope has linked transactions. Move them to another envelope or leave them uncategorized."
              : "This envelope will be removed permanently. Any linked transactions will be left uncategorized."}
          </DialogDescription>
        </DialogHeader>

        {hasTransactions ? (
          <div className="grid gap-2">
            <Select value={reassignToId} onValueChange={setReassignToId}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_REASSIGN}>
                  Leave uncategorized
                </SelectItem>
                {envelopes.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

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
