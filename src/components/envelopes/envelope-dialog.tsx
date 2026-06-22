"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { cn } from "@/lib/utils"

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
import { fromMinor } from "@/lib/money"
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

const EMOJI_GROUPS = [
  {
    label: "Money",
    emojis: ["💰", "💵", "💳", "🏦", "💸", "🪙", "📊", "💎"],
  },
  {
    label: "Food",
    emojis: ["🛒", "🍕", "🍔", "🍣", "🥗", "☕", "🍺", "🥑", "🍩", "🍜"],
  },
  {
    label: "Transport",
    emojis: ["🚗", "⛽", "🚌", "🚕", "✈️", "🚲", "🛵", "🚂"],
  },
  {
    label: "Home",
    emojis: ["🏠", "💡", "🛋️", "🔧", "🏥", "💊", "🧹", "🛏️"],
  },
  {
    label: "Fun",
    emojis: ["🎮", "🎬", "🎵", "📚", "🎸", "🏋️", "⚽", "🎨", "🎭"],
  },
  {
    label: "Shopping",
    emojis: ["👕", "👟", "👜", "💄", "🎁", "🕶️", "⌚", "💍"],
  },
  {
    label: "Tech",
    emojis: ["💻", "📱", "🎧", "📷", "🖥️", "⌨️", "📦", "🔌"],
  },
  {
    label: "Pets & Kids",
    emojis: ["🐶", "🐱", "👶", "🍼", "🧸", "🐠", "🦜", "🎒"],
  },
  {
    label: "Other",
    emojis: ["🔥", "⭐", "❤️", "🎉", "💪", "🌟", "✅", "🎯", "🏆"],
  },
] as const

const ALL_EMOJIS = EMOJI_GROUPS.flatMap((g) => g.emojis)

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

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: envelope?.name ?? "",
      householdId: envelope?.household_id ?? householdId,
      mainCategory: envelope?.main_category ?? "spending",
      monthlyLimit: envelope
        ? String(fromMinor(envelope.monthly_limit_minor, decimals))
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
        monthlyLimit: String(fromMinor(envelope.monthly_limit_minor, decimals)),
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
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
            className="grid gap-4 overflow-y-auto"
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
                      {households.map((h) => (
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

            <FormField
              control={form.control}
              name="emoticon"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Emoticon</FormLabel>
                  <Popover>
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
                    <PopoverContent className="w-72 max-h-80 overflow-y-auto">
                      {EMOJI_GROUPS.map((group) => (
                        <div key={group.label} className="mb-3 last:mb-0">
                          <p className="mb-1.5 text-muted-foreground text-xs font-medium">
                            {group.label}
                          </p>
                          <div className="grid grid-cols-8 gap-0.5">
                            {group.emojis.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => field.onChange(emoji)}
                                className={cn(
                                  "flex size-8 items-center justify-center rounded-md text-lg transition-colors hover:bg-accent",
                                  field.value === emoji && "bg-primary/10 ring-1 ring-primary",
                                )}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      {field.value ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="mt-2 w-full"
                          onClick={() => field.onChange("")}
                        >
                          Remove emoticon
                        </Button>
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
                      Carry unused budget into the next month.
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

            <DialogFooter>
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
