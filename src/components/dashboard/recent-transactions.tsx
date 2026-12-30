import { ArrowDownRight, ArrowUpRight, Inbox } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CardContent } from "@/components/ui/card"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { Transaction } from "@/lib/supabase/types"

function formatShortDate(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
  })
}

export function RecentTransactions({
  activity,
  transactions,
  envelopes,
  currency,
  decimals,
}: {
  activity: string
  transactions: Transaction[]
  envelopes: { id: string; name: string }[]
  currency: string
  decimals: number
}) {
  const envelopeMap = new Map(envelopes.map((e) => [e.id, e.name]))

  function label(t: Transaction) {
    return t.merchant ?? t.note ?? "Transaction"
  }

  function envelopeName(t: Transaction) {
    if (!t.envelope_id) return "Uncategorized"
    return envelopeMap.get(t.envelope_id) ?? "Uncategorized"
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Recent transactions</CardTitle>
          <CardDescription>Your latest income and expenses</CardDescription>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={activity}>View all</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {transactions.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center gap-3 py-10 text-center">
            <div className="bg-lilac text-ink border-2 shadow-press flex size-11 items-center justify-center rounded-full">
              <Inbox className="size-5" />
            </div>
            <p className="text-sm">No transactions in this range.{" "}
              <Link className="underline" href={activity}>Open activity</Link></p>
          </div>
        ) : (
          <ul className="divide-foreground/10 divide-y">
            {transactions.map((t) => {
              const income = t.type === "income"
              const minor = income ? t.amount_minor : -t.amount_minor
              return (
                <li
                  key={t.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-xl",
                      income
                        ? "bg-mint text-ink border-2"
                        : "bg-bubblegum text-ink border-2",
                    )}
                  >
                    {income ? (
                      <ArrowUpRight className="size-4" />
                    ) : (
                      <ArrowDownRight className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{label(t)}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {formatShortDate(t.occurred_at, t.reporting_timezone)} · {envelopeName(t)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-medium tabular-nums",
                      income ? "text-emerald-600" : "text-foreground",
                    )}
                  >
                    {formatMoney(minor, currency, decimals)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
