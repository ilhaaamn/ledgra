"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { updateProfile } from "@/app/(app)/settings/actions"
import { Button } from "@/components/ui/button"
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
import { CURRENCIES } from "@/lib/money"
import type { Profile } from "@/lib/supabase/types"

const CURRENCY_CODES = Object.keys(CURRENCIES) as [string, ...string[]]

const TIMEZONES = [
  "Asia/Bahrain",
  "UTC",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Asia/Kuwait",
  "Europe/London",
  "America/New_York",
] as [string, ...string[]]

const schema = z.object({
  displayName: z.string().max(100),
  defaultCurrency: z.enum(CURRENCY_CODES),
  timezone: z.enum(TIMEZONES),
})

type FormValues = z.infer<typeof schema>

export function ProfileForm({ profile }: { profile: Profile }) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: profile.display_name ?? "",
      defaultCurrency: profile.default_currency,
      timezone: profile.timezone,
    },
  })

  async function onSubmit(values: FormValues) {
    const formData = new FormData()
    formData.set("display_name", values.displayName.trim())
    formData.set("default_currency", values.defaultCurrency)
    formData.set("timezone", values.timezone)

    const result = await updateProfile(formData, profile.id)
    if (result?.error) {
      toast.error(result.error)
      return
    }
    toast.success("Profile updated")
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
        <FormField
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Display name</FormLabel>
              <FormControl>
                <Input
                  placeholder="Your name"
                  autoComplete="name"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="defaultCurrency"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Default currency for new households and wallets</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select currency" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {CURRENCY_CODES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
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
          name="timezone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Reporting timezone for new households</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select timezone" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz} value={tz}>
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          size="lg"
          disabled={form.formState.isSubmitting}
          className="w-full sm:w-auto"
        >
          {form.formState.isSubmitting ? "Saving..." : "Save changes"}
        </Button>
      </form>
    </Form>
  )
}
