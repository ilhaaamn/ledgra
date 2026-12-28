"use client"

import { canUseWallet } from "@/lib/wallet-access"
import { useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { createDebt, updateDebt } from "@/app/(app)/debts/actions"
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
import { Textarea } from "@/components/ui/textarea"
import { decimalAmount } from "@/lib/money"
import type { Debt, Envelope, Wallet } from "@/lib/supabase/types"

const KIND_OPTIONS: { value: Debt["kind"]; label: string }[] = [
  { value: "installment", label: "Installment plan" },
  { value: "flexi", label: "Flexi payment" },
  { value: "personal", label: "Personal debt" },
]

const NONE_ID = "none"

const schema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters."),
    kind: z.enum(["installment", "flexi", "personal"]),
    creditor: z.string().min(1, "Creditor is required."),
    totalAmount: z.string().min(1, "Enter the total debt amount."),
    remainingAmount: z.string().min(1, "Enter the remaining amount."),
    interestRate: z.string(),
    paymentDay: z.string(),
    installmentCount: z.string(),
    installmentAmount: z.string(),
    minimumPayment: z.string(),
    note: z.string(),
    envelopeId: z.string(),
    walletId: z.string(),
  })
  .superRefine((v, ctx) => {
    const total = Number(v.totalAmount)
    if (Number.isNaN(total) || total <= 0)
      ctx.addIssue({
        code: "custom",
        path: ["totalAmount"],
        message: "Amount must be greater than zero.",
      })

    const remaining = Number(v.remainingAmount)
    if (Number.isNaN(remaining) || remaining < 0)
      ctx.addIssue({
        code: "custom",
        path: ["remainingAmount"],
        message: "Must be zero or positive.",
      })

    if (v.kind === "installment") {
      const count = Number(v.installmentCount)
      if (!v.installmentCount || Number.isNaN(count) || count < 1)
        ctx.addIssue({
          code: "custom",
          path: ["installmentCount"],
          message: "Enter at least 1 installment.",
        })

      const amt = Number(v.installmentAmount)
      if (!v.installmentAmount || Number.isNaN(amt) || amt <= 0)
        ctx.addIssue({
          code: "custom",
          path: ["installmentAmount"],
          message: "Installment amount must be greater than zero.",
        })
    }

    if (v.kind === "flexi") {
      const minPay = Number(v.minimumPayment)
      if (v.minimumPayment && (!Number.isNaN(minPay) && minPay <= 0))
        ctx.addIssue({
          code: "custom",
          path: ["minimumPayment"],
          message: "Must be greater than zero.",
        })
    }
  })

type Values = z.infer<typeof schema>

function defaultsFor(
  debt: Partial<Debt> | undefined,
  decimals: number,
): Values {
  return {
    name: debt?.name ?? "",
    kind: debt?.kind ?? "personal",
    creditor: debt?.creditor ?? "",
    totalAmount: debt
      ? decimalAmount(debt.total_amount_minor ?? 0, decimals)
      : "",
    remainingAmount: debt
      ? decimalAmount(debt.remaining_minor ?? 0, decimals)
      : "",
    interestRate: debt?.interest_rate ? String(debt.interest_rate) : "",
    paymentDay: debt?.payment_day ? String(debt.payment_day) : "",
    installmentCount: debt?.installment_count
      ? String(debt.installment_count)
      : "",
    installmentAmount: debt?.installment_amount_minor
      ? decimalAmount(debt.installment_amount_minor, decimals)
      : "",
    minimumPayment: debt?.minimum_payment_minor
      ? decimalAmount(debt.minimum_payment_minor, decimals)
      : "",
    note: debt?.note ?? "",
    envelopeId: debt?.envelope_id ?? NONE_ID,
    walletId: debt?.wallet_id ?? NONE_ID,
  }
}

export function DebtDialog({
  mode,
  debt,
  prefill,
  decimals,
  currencyCode,
  envelopes,
  wallets,
  householdId,
  trigger,
}: {
  mode: "create" | "edit"
  debt?: Debt
  prefill?: Partial<Debt>
  decimals: number
  currencyCode: string
  envelopes: Envelope[]
  wallets: Wallet[]
  householdId: string
  trigger: React.ReactNode
}) {
  const locked = Boolean(debt?.has_payments)
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const debtEnvelopes = envelopes.filter(
    (e) => e.household_id === householdId &&
      (e.main_category === "debt" || e.id === debt?.envelope_id),
  )
  const walletOptions = wallets.filter(
    w => canUseWallet(w, householdId, currencyCode) &&
      (w.kind === "credit_card" || w.id === debt?.wallet_id),
  )

  function initialValues(source?: Partial<Debt>) {
    const values = defaultsFor(source, decimals)
    if (!walletOptions.some(w => w.id === values.walletId)) values.walletId = NONE_ID
    if (!debtEnvelopes.some(e => e.id === values.envelopeId)) values.envelopeId = NONE_ID
    return values
  }

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initialValues(mode === "edit" ? debt : prefill),
  })

  const kind = useWatch({ control: form.control, name: "kind" })
  const isInstallment = kind === "installment"
  const isFlexi = kind === "flexi"
  const isPersonal = kind === "personal"
  const step = (10 ** -decimals).toFixed(decimals)

  function handleOpenChange(next: boolean) {
    if (next && mode === "edit" && debt) {
      form.reset(initialValues(debt))
    } else if (next && mode === "create" && prefill) {
      form.reset(initialValues(prefill))
    }
    setOpen(next)
  }

  function onSubmit(values: Values) {
    startTransition(async () => {
      const fd = new FormData()
      fd.set("currency_code", currencyCode)
      fd.set("name", values.name)
      fd.set("kind", values.kind)
      fd.set("creditor", values.creditor)
      fd.set("totalAmount", values.totalAmount || "0")
      fd.set("remainingAmount", values.remainingAmount || "0")
      fd.set("interestRate", values.interestRate)
      fd.set("paymentDay", values.paymentDay)
      fd.set("installmentCount", values.installmentCount)
      fd.set("installmentAmount", values.installmentAmount)
      fd.set("minimumPayment", values.minimumPayment)
      fd.set("note", values.note)
      fd.set("envelopeId", values.envelopeId === NONE_ID ? "" : values.envelopeId)
      fd.set("walletId", values.walletId === NONE_ID ? "" : values.walletId)

      try {
        if (mode === "create") {
          await createDebt(householdId, fd)
          toast.success("Debt created")
          form.reset(initialValues(prefill))
        } else if (debt) {
          await updateDebt(householdId, debt.id, fd)
          toast.success("Debt updated")
        }
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save debt")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="flex max-h-[min(90dvh,42rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle>
            {mode === "create" ? "New debt" : "Edit debt"}
          </DialogTitle>
          <DialogDescription>
            Track an installment plan, flexi payment, or personal debt in{" "}
            {currencyCode}.
            {locked && " Payment history locks the balance and plan. Reverse payments in Activity to correct them."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain px-4 pb-4"
          >

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. iPhone 15 Pro" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select disabled={locked}
                      onValueChange={(v) => {
                        field.onChange(v)
                        // Reset conditional fields when kind changes
                        if (v !== "installment") {
                          form.setValue("installmentCount", "")
                          form.setValue("installmentAmount", "")
                        }
                        if (v !== "flexi") {
                          form.setValue("minimumPayment", "")
                        }
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {KIND_OPTIONS.map((k) => (
                          <SelectItem key={k.value} value={k.value}>
                            {k.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {walletOptions.length > 0 ? (
              <FormField
                control={form.control}
                name="walletId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Credit card</FormLabel>
                    <Select
                      onValueChange={(v) => {
                        field.onChange(v)
                        if (v && v !== NONE_ID) {
                          const wallet = walletOptions.find((w) => w.id === v)
                          if (wallet) form.setValue("creditor", wallet.name)
                        }
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="No card linked" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE_ID}>No card linked</SelectItem>
                        {walletOptions.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Link a credit card to auto-fill the creditor and track
                      the debt against your card balance.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="creditor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Creditor</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        isInstallment
                          ? "e.g. NBK Bank"
                          : isFlexi
                            ? "e.g. KFH"
                            : "e.g. Mom, Ali"
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="totalAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Total amount ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input readOnly={locked}
                        type="number"
                        inputMode="decimal"
                        step={step}
                        min="0"
                        placeholder="0"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="remainingAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remaining ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input readOnly={locked}
                        type="number"
                        inputMode="decimal"
                        step={step}
                        min="0"
                        placeholder="0"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="interestRate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Interest rate (%)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="e.g. 5.5"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Annual rate, leave empty if 0%.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="paymentDay"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Payment day</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="28"
                        placeholder="e.g. 15"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Day of the month (1–28).</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {isInstallment ? (
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="installmentCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Installment count</FormLabel>
                      <FormControl>
                        <Input readOnly={locked}
                          type="number"
                          inputMode="numeric"
                          min="1"
                          placeholder="e.g. 12"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="installmentAmount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Per installment ({currencyCode})</FormLabel>
                      <FormControl>
                        <Input readOnly={locked}
                          type="number"
                          inputMode="decimal"
                          step={step}
                          min="0"
                          placeholder="0"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ) : null}

            {isFlexi ? (
              <FormField
                control={form.control}
                name="minimumPayment"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Minimum payment ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step={step}
                        min="0"
                        placeholder="0"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      Minimum monthly payment required by the creditor.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            {debtEnvelopes.length > 0 ? (
              <FormField
                control={form.control}
                name="envelopeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Budget envelope</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="No envelope" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE_ID}>No envelope</SelectItem>
                        {debtEnvelopes.map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Link a debt envelope to track payments against your
                      budget.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={
                        isPersonal
                          ? "e.g. Borrowed to help with moving costs"
                          : "Optional notes about this debt"
                      }
                      className="min-h-[5rem] resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="sticky bottom-0 -mx-4 mt-2 border-t bg-popover px-4 py-3">
              <Button type="submit" disabled={pending}>
                {pending
                  ? mode === "create"
                    ? "Creating…"
                    : "Saving…"
                  : mode === "create"
                    ? "Create debt"
                    : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
