"use client"

import { householdLabel } from "@/modules/households/view-label"
import { canUseWallet } from "@/lib/wallet-access"
import { useRef, useState, useTransition } from "react"
import { localDay } from "@/lib/dates"
import { decimalsFor } from "@/lib/money"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Plus } from "lucide-react"
import { z } from "zod"
import { toast } from "sonner"

import { createTransaction } from "@/app/(app)/transactions/actions"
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
import { Textarea } from "@/components/ui/textarea"
import type { Envelope, Household, Wallet } from "@/lib/supabase/types"

const NONE_ENVELOPE = "none"
const NONE_WALLET = "none"

const schema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z
    .string()
    .min(1, "Amount is required")
    .refine((v) => {
      const n = Number(v)
      return !Number.isNaN(n) && n > 0
    }, "Enter an amount greater than zero"),
  merchant: z.string(),
  household_id: z.string().min(1, "Select a household"),
  envelope_id: z.string(),
  wallet_id: z.string(),
  occurred_at: z.string().min(1, "Pick a date"),
  note: z.string(),
})

type Values = z.infer<typeof schema>

export function TransactionDialog({
  householdId,
  households,
  envelopes,
  wallets,
  setup,
  currencyCode: initialCode,
  trigger,
}: {
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  setup?: { account: string; onExpenseSaved: () => void }
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const saving = useRef(false)
  const [pending, startTransition] = useTransition()

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: "expense",
      amount: "",
      merchant: "",
      household_id: householdId,
      envelope_id: NONE_ENVELOPE,
      wallet_id: NONE_WALLET,
      occurred_at: localDay(households.find(h => h.id === householdId)?.reporting_timezone ?? "UTC"),
      note: "",
    },
  })

  const selectedId = useWatch({ control: form.control, name: "household_id" })
  const destination = households.find(h => h.id === selectedId)
  const currencyCode = destination?.currency_code ?? initialCode
  const decimals = decimalsFor(currencyCode)
  const step = (10 ** -decimals).toFixed(decimals)

  function onSubmit(values: Values) {
    if (saving.current || !households.some(h => h.id === values.household_id)) return
    saving.current = true
    startTransition(async () => {
      const fd = new FormData()
      if (setup) fd.set("setup_account", setup.account)
      fd.set("currency_code", currencyCode)
      fd.set("type", values.type)
      fd.set("amount", values.amount)
      fd.set("merchant", values.merchant)
      fd.set("household_id", values.household_id)
      fd.set(
        "envelope_id",
        values.envelope_id === NONE_ENVELOPE ? "" : values.envelope_id,
      )
      fd.set(
        "wallet_id",
        values.wallet_id === NONE_WALLET ? "" : values.wallet_id,
      )
      fd.set("occurred_at", values.occurred_at)
      fd.set("note", values.note)
      try {
        const result = await createTransaction(fd)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success("Transaction added")
        form.reset()
        setOpen(false)
        if (values.type === "expense") setup?.onExpenseSaved()
      } catch {
        toast.error("Save unconfirmed. Check Activity before retrying.")
      } finally {
        saving.current = false
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={next => {
      if (!next) form.reset()
      setOpen(next)
    }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add transaction</DialogTitle>
          <DialogDescription>
            {destination ? `Save to ${householdLabel(destination, households)} in ${currencyCode}. Choose a wallet for the balance and an envelope for the budget.` : "You’re viewing all finances. Choose a household to save this transaction."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={(event) => form.handleSubmit(onSubmit)(event)}
            className="grid gap-4 overflow-y-auto"
          >
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="expense">Expense</SelectItem>
                        {!setup && <SelectItem value="income">Income</SelectItem>}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount{currencyCode && ` (${currencyCode})`}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        disabled={!selectedId}
                        step={step}
                        placeholder="0.00"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="merchant"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Merchant</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Whole Foods" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="household_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Household</FormLabel>
                  <Select onValueChange={id => {
                    field.onChange(id)
                    form.setValue("wallet_id", NONE_WALLET)
                    form.setValue("envelope_id", NONE_ENVELOPE)
                    if (!form.getFieldState("occurred_at").isDirty) {
                      form.setValue("occurred_at", localDay(households.find(h => h.id === id)?.reporting_timezone ?? "UTC"))
                    }
                  }} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select a household" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {households.map((h) => (
                        <SelectItem key={h.id} value={h.id}>
                          {householdLabel(h, households)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="envelope_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Envelope</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE_ENVELOPE}>
                          Uncategorized
                        </SelectItem>
                        {envelopes.filter(e => e.household_id === selectedId).map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="occurred_at"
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
            </div>

            <FormField
              control={form.control}
              name="wallet_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Wallet</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NONE_WALLET}>No wallet</SelectItem>
                      {wallets.filter(w => canUseWallet(w, selectedId, currencyCode)).map((w) => (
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

            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Optional details…"
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="submit" disabled={pending || !selectedId}>
                {pending ? "Saving…" : "Save transaction"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

export function TransactionDialogButton({
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
}: {
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
}) {
  return (
    <TransactionDialog
      householdId={householdId}
      households={households}
      envelopes={envelopes}
      wallets={wallets}
      decimals={decimals}
      currencyCode={currencyCode}
      trigger={
        <Button size="sm">
          <Plus /> Add transaction
        </Button>
      }
    />
  )
}
