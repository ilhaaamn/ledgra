"use client"

import { useRef, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Check, Pencil, Loader2, ArrowRight } from "lucide-react"
import { z } from "zod"
import { toast } from "sonner"

import { createTransaction } from "@/app/(app)/transactions/actions"
import { localDay } from "@/lib/dates"
import { formatMoney, parseAmountToMinor } from "@/lib/money"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Separator } from "@/components/ui/separator"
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

interface TransactionData {
  type: "income" | "expense"
  amount: string | number
  currency?: string
  merchant?: string
  note?: string
  envelopeId?: string
  walletId?: string
  occurredAt?: string
}

interface TransactionConfirmationCardProps {
  data: TransactionData
  toolCallId: string
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  addToolResult: (args: {
    tool: string
    toolCallId: string
    output: unknown
    state?: "output-available"
  }) => void
}

function entryDay(value: string | undefined, household?: Household) {
  if (value?.length === 10) return value
  return localDay(household?.reporting_timezone ?? "UTC", value ? new Date(value) : new Date())
}

export function TransactionConfirmationCard({
  data,
  toolCallId,
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  addToolResult,
}: TransactionConfirmationCardProps) {
  const saving = useRef(false)
  const [isPending, startTransition] = useTransition()
  const [savedAmount, setSavedAmount] = useState<string | number | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const envelopeName = data.envelopeId
    ? envelopes.find((e) => e.id === data.envelopeId)?.name
    : undefined

  const walletName = data.walletId
    ? wallets.find((w) => w.id === data.walletId)?.name
    : undefined

  function displayAmount() {
    try {
      return formatMoney(parseAmountToMinor(String(savedAmount ?? data.amount), decimals), currencyCode, decimals)
    } catch {
      return "Check amount"
    }
  }
  const formattedAmount = displayAmount()

  const transactionDate = entryDay(data.occurredAt, households.find(h => h.id === householdId))

  function handleConfirm(customData?: TransactionData & { householdId?: string }) {
    if (saving.current) return
    saving.current = true
    startTransition(async () => {
      const entry = customData ?? data
      const fd = new FormData()
      fd.set("currency_code", data.currency ?? currencyCode)
      fd.set("type", entry.type)
      fd.set("amount", String(entry.amount))
      fd.set("merchant", entry.merchant ?? "")
      fd.set("household_id", householdId)
      fd.set("envelope_id", entry.envelopeId ?? "")
      fd.set("wallet_id", entry.walletId ?? "")
      fd.set("occurred_at", entry.occurredAt ?? "")
      fd.set("note", entry.note ?? "")

      try {
        const result = await createTransaction(fd)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        setEditOpen(false)
        setSavedAmount(entry.amount)
        toast.success("Transaction saved")
        try {
          await addToolResult({
            tool: "createTransaction",
            toolCallId,
            output: { success: true },
            state: "output-available",
          })
        } catch {
          toast.error("Transaction saved, but chat could not be updated.")
        }
      } catch {
        toast.error("Save unconfirmed. Check Activity before retrying.")
      } finally {
        saving.current = false
      }
    })
  }

  if (savedAmount !== null) {
    return (
      <Card className="border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950">
        <CardContent className="pt-4">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
            <Check className="size-4" />
            <span className="text-sm font-medium">
              Transaction saved: {formattedAmount}
            </span>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="max-w-xs">
        <CardContent className="pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground capitalize">
              {data.type}
            </span>
            <span className="text-lg font-semibold">{formattedAmount}</span>
          </div>
          <Separator />
          <div className="space-y-1 text-sm">
            {data.merchant && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Merchant</span>
                <span>{data.merchant}</span>
              </div>
            )}
            {envelopeName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Envelope</span>
                <span>{envelopeName}</span>
              </div>
            )}
            {walletName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Wallet</span>
                <span>{walletName}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{transactionDate}</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => setEditOpen(true)}
            disabled={isPending}
          >
            <Pencil className="size-3 mr-1" />
            Edit
          </Button>
          <Button
            size="sm"
            className="flex-1"
            onClick={() => handleConfirm()}
            disabled={isPending}
          >
            {isPending ? (
              <Loader2 className="size-3 mr-1 animate-spin" />
            ) : (
              <ArrowRight className="size-3 mr-1" />
            )}
            Confirm
          </Button>
        </CardFooter>
      </Card>

      <EditTransactionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        data={data}
        householdId={householdId}
        households={households}
        envelopes={envelopes}
        wallets={wallets}
        decimals={decimals}
        currencyCode={currencyCode}
        pending={isPending}
        onSave={handleConfirm}
      />
    </>
  )
}

function EditTransactionDialog({
  open,
  onOpenChange,
  data,
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  pending,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: TransactionData
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  pending: boolean
  onSave: (data: TransactionData & { householdId: string }) => void
}) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: data.type,
      amount: String(data.amount),
      merchant: data.merchant ?? "",
      household_id: householdId,
      envelope_id: data.envelopeId ?? NONE_ENVELOPE,
      wallet_id: data.walletId ?? NONE_WALLET,
      occurred_at: entryDay(data.occurredAt, households.find(h => h.id === householdId)),
      note: data.note ?? "",
    },
  })

  const step = (10 ** -decimals).toFixed(decimals)

  function onSubmit(values: Values) {
    try {
      if (parseAmountToMinor(values.amount, decimals) <= 0) throw new Error()
    } catch {
      form.setError("amount", { message: "Check amount and decimal places." })
      return
    }
    onSave({
      type: values.type,
      amount: values.amount,
      merchant: values.merchant || undefined,
      note: values.note || undefined,
      householdId: values.household_id,
      envelopeId:
        values.envelope_id === NONE_ENVELOPE
          ? undefined
          : values.envelope_id,
      walletId:
        values.wallet_id === NONE_WALLET ? undefined : values.wallet_id,
      occurredAt: values.occurred_at || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit transaction</DialogTitle>
          <DialogDescription>
            Modify the transaction details before saving.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid gap-4 overflow-y-auto"
          >
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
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
                        <SelectItem value="expense">Expense</SelectItem>
                        <SelectItem value="income">Income</SelectItem>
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
                    <FormLabel>Amount ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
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
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {households.map((h) => (
                        <SelectItem key={h.id} value={h.id}>
                          {h.name}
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
                        <SelectItem value={NONE_ENVELOPE}>
                          Uncategorized
                        </SelectItem>
                        {envelopes.map((e) => (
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
                      <SelectItem value={NONE_WALLET}>No wallet</SelectItem>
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
              <Button type="submit" disabled={pending}>Save changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
