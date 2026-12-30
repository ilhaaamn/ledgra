"use client"

import { useRef, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { recordDebtPayment } from "@/app/(app)/debts/actions"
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
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { localDay } from "@/lib/dates"
import { formatMoney, decimalAmount } from "@/lib/money"
import type { Debt, Wallet } from "@/lib/supabase/types"

const NONE_ID = "none"

const schema = z.object({
  amount: z.string().min(1, "Enter a payment amount."),
  walletId: z.string(),
  occurredAt: z.string(),
})

type Values = z.infer<typeof schema>

function defaultAmountFor(debt: Debt, decimals: number): string {
  if (debt.kind === "installment" && debt.installment_amount_minor)
    return decimalAmount(Math.min(debt.remaining_minor, debt.installment_amount_minor), decimals)
  if (debt.kind === "flexi" && debt.minimum_payment_minor)
    return decimalAmount(Math.min(debt.remaining_minor, debt.minimum_payment_minor), decimals)
  return ""
}

export function RecordPaymentDialog({
  debt,
  code,
  decimals,
  zone,
  householdId,
  wallets,
  trigger,
}: {
  debt: Debt
  code: string
  decimals: number
  zone: string
  householdId: string
  wallets: Wallet[]
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const step = (10 ** -decimals).toFixed(decimals)

  const saving = useRef(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const requestKey = `ledgra:payment:${householdId}:${debt.id}`
  const defaultAmount = defaultAmountFor(debt, decimals)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: defaultAmount,
      walletId: wallets.find(w => w.id === debt.wallet_id)?.id ?? NONE_ID,
      occurredAt: localDay(zone),
    },
  })

  function handleOpenChange(next: boolean) {
    if (saving.current) return
    if (next) {
      setUnconfirmed(Boolean(sessionStorage.getItem(requestKey)))
      form.reset({
        amount: defaultAmountFor(debt, decimals),
        walletId: wallets.find(w => w.id === debt.wallet_id)?.id ?? NONE_ID,
        occurredAt: localDay(zone),
      })
    }
    setOpen(next)
  }

  function onSubmit(values: Values) {
    if (saving.current) return
    saving.current = true
    startTransition(async () => {
      const fd = new FormData()
      fd.set("currency_code", code)
      fd.set("amount", values.amount)
      fd.set("wallet_id", values.walletId === NONE_ID ? "" : values.walletId)
      fd.set("occurred_at", values.occurredAt)

      try {
        // Keep the same request across lost responses and same-tab reloads.
        const previous = sessionStorage.getItem(requestKey)
        const id = previous ?? crypto.randomUUID()
        sessionStorage.setItem(requestKey, id)
        fd.set("request_id", id)
        const result = await recordDebtPayment(householdId, debt.id, fd)
        if (!result.ok) {
          // An invalid retry says nothing about an earlier lost response.
          if (!previous && !result.unknown) sessionStorage.removeItem(requestKey)
          else setUnconfirmed(true)
          toast.error(result.error)
          return
        }
        sessionStorage.removeItem(requestKey)
        toast.success("Payment recorded")
        setOpen(false)
      } catch {
        setUnconfirmed(true)
        toast.error("Payment unconfirmed. Check Activity before retrying.")
      } finally {
        saving.current = false
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            Pay down &ldquo;{debt.name}&rdquo;. An expense transaction will be
            created automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted/50 flex items-center justify-between rounded-lg px-3 py-2">
          <span className="text-muted-foreground text-sm">
            Remaining balance
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {formatMoney(debt.remaining_minor, code, decimals)}
          </span>
        </div>

        <Form {...form}>
          <form
            onSubmit={(event) => form.handleSubmit(onSubmit)(event)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment amount ({code})</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="decimal"
                      step={step}
                      min="0"
                      {...field}
                    />
                  </FormControl>
                  {debt.kind === "installment" &&
                  debt.installment_amount_minor ? (
                    <FormDescription>
                      Installment amount:{" "}
                      {formatMoney(
                        debt.installment_amount_minor,
                        code,
                        decimals,
                      )}
                    </FormDescription>
                  ) : null}
                  {debt.kind === "flexi" && debt.minimum_payment_minor ? (
                    <FormDescription>
                      Minimum payment:{" "}
                      {formatMoney(debt.minimum_payment_minor, code, decimals)}
                    </FormDescription>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            {wallets.length > 0 ? (
              <FormField
                control={form.control}
                name="walletId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pay from</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE_ID}>No wallet</SelectItem>
                        {wallets.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="occurredAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {unconfirmed && (
              <div role="status" className="space-y-2 text-sm">
                <p>Check Activity first. Retry with the original details to confirm the earlier payment.</p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    sessionStorage.removeItem(requestKey)
                    setUnconfirmed(false)
                  }}
                >
                  I checked Activity. Start a new payment
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Recording…" : unconfirmed ? "Retry payment" : "Record payment"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
