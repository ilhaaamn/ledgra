"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { cn } from "@/lib/utils"

import { EmojiPicker } from "@/components/ui/emoji-picker"
import { createEnvelope, updateEnvelope } from "@/app/(app)/envelopes/actions"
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
import { Switch } from "@/components/ui/switch"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { decimalAmount } from "@/lib/money"
import type { Envelope, Household } from "@/lib/supabase/types"

const NONE_COLOR = "none"

const MAIN_CATEGORIES = [
  { value: "income", label: "Income" },
  { value: "spending", label: "Spending" },
  { value: "bills", label: "Bills" },
  { value: "savings", label: "Savings" },
  { value: "debt", label: "Debt" },
  { value: "investments", label: "Investments" },
] as const

const COLOR_OPTIONS = [
  { value: "chart-1", label: "Sage", var: "var(--chart-1)" },
  { value: "chart-2", label: "Ocean", var: "var(--chart-2)" },
  { value: "chart-3", label: "Amber", var: "var(--chart-3)" },
  { value: "chart-4", label: "Ember", var: "var(--chart-4)" },
  { value: "chart-5", label: "Iris", var: "var(--chart-5)" },
] as const

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  householdId: z.string().min(1, "Select a household."),
  mainCategory: z.enum([
    "income",
    "spending",
    "bills",
    "savings",
    "debt",
    "investments",
  ]),
  monthlyLimit: z
    .string()
    .min(1, "Enter a monthly limit.")
    .refine((v) => {
      const n = Number(v)
      return !Number.isNaN(n) && n > 0
    }, "Monthly limit must be greater than zero."),
  rollover: z.boolean(),
  color: z.string(),
  emoticon: z.string(),
})

type Values = z.infer<typeof schema>

export function EnvelopeDialog({
  householdId,
  households,
  mode,
  envelope,
  decimals,
  currencyCode,
  trigger,
}: {
  householdId: string
  households: Household[]
  mode: "create" | "edit"
  envelope?: Envelope
  decimals: number
  currencyCode: string
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: envelope?.name ?? "",
      householdId: envelope?.household_id ?? householdId,
      mainCategory: envelope?.main_category ?? "spending",
      monthlyLimit: envelope
        ? decimalAmount(envelope.monthly_limit_minor, decimals)
        : "",
      rollover: envelope?.rollover ?? false,
      color: envelope?.color ?? NONE_COLOR,
      emoticon: envelope?.emoticon ?? "",
    },
  })

  const step = (10 ** -decimals).toFixed(decimals)

  function handleOpenChange(next: boolean) {
    if (next && mode === "edit" && envelope) {
      form.reset({
        name: envelope.name,
        householdId: envelope.household_id,
        mainCategory: envelope.main_category,
        monthlyLimit: decimalAmount(envelope.monthly_limit_minor, decimals),
        rollover: envelope.rollover,
        color: envelope.color ?? NONE_COLOR,
        emoticon: envelope.emoticon ?? "",
      })
    }
    setOpen(next)
  }

  function onSubmit(values: Values) {
    startTransition(async () => {
      const fd = new FormData()
      fd.set("name", values.name)
      fd.set("currency_code", currencyCode)
      fd.set("householdId", values.householdId)
      fd.set("mainCategory", values.mainCategory)
      fd.set("monthlyLimit", String(values.monthlyLimit))
      fd.set("rollover", String(values.rollover))
      fd.set("color", values.color)
      fd.set("emoticon", values.emoticon)
      try {
        if (mode === "create") {
          await createEnvelope(values.householdId, fd)
          toast.success("Envelope created")
          form.reset()
        } else if (envelope) {
          await updateEnvelope(values.householdId, envelope.id, fd)
          toast.success("Envelope updated")
        }
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save envelope")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="flex max-h-[min(90dvh,42rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle>
            {mode === "create" ? "New envelope" : "Edit envelope"}
          </DialogTitle>
          <DialogDescription>
            Set a monthly spending limit for a category, in {currencyCode}.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain px-4 pb-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Groceries" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="householdId"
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
                      {households.filter(h => h.currency_code === currencyCode).map((h) => (
                        <SelectItem key={h.id} value={h.id}>
                          {h.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Which household this envelope belongs to.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mainCategory"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Main category</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {MAIN_CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    The budgeting bucket this envelope belongs to.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="monthlyLimit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monthly limit ({currencyCode})</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-describedby={undefined}
                        {...field}
                      />
                    </FormControl>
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
                        <SelectItem value={NONE_COLOR}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-block size-2.5 rounded-full border border-border bg-transparent"
                              aria-hidden
                            />
                            No color
                          </span>
                        </SelectItem>
                        {COLOR_OPTIONS.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="inline-block size-2.5 rounded-full ring-1 ring-inset ring-black/5 dark:ring-white/10"
                                style={{ backgroundColor: c.var }}
                                aria-hidden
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

            <FormField
              control={form.control}
              name="emoticon"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Emoticon</FormLabel>
                  <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start font-normal",
                            !field.value && "text-muted-foreground",
                          )}
                        >
                          {field.value || "Choose emoji…"}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-[min(22rem,calc(100vw-2rem))] p-0"
                      align="start"
                      collisionPadding={8}
                    >
                      <EmojiPicker
                        onEmojiSelect={(emoji) => {
                          field.onChange(emoji)
                          setEmojiPickerOpen(false)
                        }}
                      />
                      {field.value ? (
                        <div className="border-t bg-popover p-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full"
                            onClick={() => {
                              field.onChange("")
                              setEmojiPickerOpen(false)
                            }}
                          >
                            Remove emoticon
                          </Button>
                        </div>
                      ) : null}
                    </PopoverContent>
                  </Popover>
                  <FormDescription>
                    An optional emoji to represent this envelope.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="rollover"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Rollover</FormLabel>
                    <FormDescription>
                      Rollover means carrying unused budget into the next month. This preference is saved, but automatic carryover is not available yet.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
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
                    ? "Create envelope"
                    : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
