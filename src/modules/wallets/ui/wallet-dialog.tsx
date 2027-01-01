"use client"

import { useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { createWallet, updateWallet } from "@/app/(app)/wallets/actions"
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
import { decimalAmount } from "@/lib/money"
import type { Wallet, WalletKind } from "@/lib/supabase/types"

const NONE_COLOR = "none"

const KIND_OPTIONS: { value: WalletKind; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank account" },
  { value: "credit_card", label: "Credit card" },
]

const COLOR_OPTIONS = [
  { value: "chart-1", label: "Sage", var: "var(--chart-1)" },
  { value: "chart-2", label: "Ocean", var: "var(--chart-2)" },
  { value: "chart-3", label: "Amber", var: "var(--chart-3)" },
  { value: "chart-4", label: "Ember", var: "var(--chart-4)" },
  { value: "chart-5", label: "Iris", var: "var(--chart-5)" },
] as const

const schema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters."),
    kind: z.enum(["cash", "bank", "credit_card"]),
    color: z.string(),
    balance: z.string(),
    creditLimit: z.string(),
    statementDay: z.string(),
    dueDay: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "credit_card") {
      const limit = Number(v.creditLimit)
      if (!v.creditLimit || Number.isNaN(limit) || limit <= 0)
        ctx.addIssue({
          code: "custom",
          path: ["creditLimit"],
          message: "Credit limit must be greater than zero.",
        })
      const sd = Number(v.statementDay)
      if (!v.statementDay || Number.isNaN(sd) || sd < 1 || sd > 28)
        ctx.addIssue({
          code: "custom",
          path: ["statementDay"],
          message: "Enter a day between 1 and 28.",
        })
      const dd = Number(v.dueDay)
      if (!v.dueDay || Number.isNaN(dd) || dd < 1 || dd > 28)
        ctx.addIssue({
          code: "custom",
          path: ["dueDay"],
          message: "Enter a day between 1 and 28.",
        })
    }
  })

type Values = z.infer<typeof schema>

function defaultsFor(wallet: Wallet | undefined, decimals: number): Values {
  return {
    name: wallet?.name ?? "",
    kind: wallet?.kind ?? "cash",
    color: wallet?.color ?? NONE_COLOR,
    balance: wallet ? decimalAmount(wallet.balance_minor, decimals) : "",
    creditLimit: wallet
      ? decimalAmount(wallet.credit_limit_minor, decimals)
      : "",
    statementDay: wallet?.statement_day ? String(wallet.statement_day) : "",
    dueDay: wallet?.due_day ? String(wallet.due_day) : "",
  }
}

export function WalletDialog({
  mode,
  wallet,
  decimals,
  currencyCode,
  trigger,
}: {
  mode: "create" | "edit"
  wallet?: Wallet
  decimals: number
  currencyCode: string
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(wallet, decimals),
  })

  const kind = useWatch({ control: form.control, name: "kind" })
  const isCredit = kind === "credit_card"
  const step = (10 ** -decimals).toFixed(decimals)

  function handleOpenChange(next: boolean) {
    if (next && mode === "edit" && wallet) {
      form.reset(defaultsFor(wallet, decimals))
    }
    setOpen(next)
  }

  function onSubmit(values: Values) {
    startTransition(async () => {
      const fd = new FormData()
      fd.set("currency_code", currencyCode)
      fd.set("name", values.name)
      fd.set("kind", values.kind)
      fd.set("color", values.color)
      fd.set("balance", values.balance || "0")
      fd.set("creditLimit", values.creditLimit || "0")
      fd.set("statementDay", values.statementDay)
      fd.set("dueDay", values.dueDay)
      try {
        if (mode === "create") {
          await createWallet(fd)
          toast.success("Wallet created")
          form.reset(defaultsFor(undefined, decimals))
        } else if (wallet) {
          await updateWallet(wallet.id, fd)
          toast.success("Wallet updated")
        }
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save wallet")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New wallet" : "Edit wallet"}
          </DialogTitle>
          <DialogDescription>
            Track a cash, bank, or credit card source in {currencyCode}.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid max-h-[70vh] gap-4 overflow-y-auto"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Cash, KFH Bank" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="kind"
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

              <FormField
                control={form.control}
                name="color"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Color</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE_COLOR}>No color</SelectItem>
                        {COLOR_OPTIONS.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="inline-block size-2.5 rounded-full"
                                style={{ backgroundColor: c.var }}
                              />
                              {c.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {isCredit ? (
              <>
                <FormField
                  control={form.control}
                  name="creditLimit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Credit limit ({currencyCode})</FormLabel>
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
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="statementDay"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Statement day</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            max="28"
                            placeholder="e.g. 25"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="dueDay"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Due day</FormLabel>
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
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormDescription>
                  Payment due dates are derived from the statement and due day of
                  each charge&apos;s billing cycle.
                </FormDescription>
              </>
            ) : (
              <FormField
                control={form.control}
                name="balance"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Opening balance ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step={step}
                        placeholder="0"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      Linked transactions and transfers adjust the balance
                      automatically.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending
                  ? mode === "create"
                    ? "Creating…"
                    : "Saving…"
                  : mode === "create"
                    ? "Create wallet"
                    : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
