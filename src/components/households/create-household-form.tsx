"use client"

import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { submitHousehold } from "@/modules/households/ui/submit-household"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
})

type Values = z.infer<typeof schema>

export function CreateHouseholdForm({ account }: { account: string }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "" },
  })

  function onSubmit(values: Values) {
    startTransition(async () => {
      const result = await submitHousehold(account, values.name)
      if (result && "error" in result) {
        toast.error(result.error)
      } else if (result && "householdId" in result) {
        router.push(`/${result.householdId}/dashboard`)
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create Household</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. The Smith Family" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={pending} className="w-full sm:w-auto">
              {pending ? "Creating…" : "Create Household"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}