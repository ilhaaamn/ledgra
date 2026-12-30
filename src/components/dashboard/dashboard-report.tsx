import Link from "next/link"

import { Button } from "@/components/ui/button"
import { BalanceSummary } from "@/components/dashboard/balance-summary"
import { BreakdownChart } from "@/components/dashboard/breakdown-chart"
import { RecentTransactions } from "@/components/dashboard/recent-transactions"
import { TrendChart } from "@/components/dashboard/trend-chart"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { decimalsFor, formatMoney } from "@/lib/money"
import type { Transaction } from "@/lib/supabase/types"
import type { EnvelopeSpend } from "@/modules/budgeting/queries"
import type { TrendPoint } from "@/modules/reporting/queries"

export function DashboardReport({
  householdId, code, totals, envelopes, trend, recent,
}: {
  householdId?: string
  code: string
  totals: { income: number; expense: number; net: number }
  envelopes: EnvelopeSpend[]
  trend: TrendPoint[]
  recent: Transaction[]
}) {
  const prefix = householdId ? `/${householdId}` : ""
  const activity = prefix + "/transactions"
  const budgets = prefix + "/envelopes"
  const decimals = decimalsFor(code)
  const fmt = (m: number) => formatMoney(m, code, decimals)
  const breakdown = envelopes
    .filter((e) => e.spent_minor > 0)
    .map((e) => ({
      name: e.name,
      main_category: e.main_category,
      amount_minor: e.spent_minor,
    }))

  return (
    <>
      <BalanceSummary
        net={fmt(totals.net)}
        income={fmt(totals.income)}
        expense={fmt(totals.expense)}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <TrendChart data={trend} decimals={decimals} />
        {breakdown.length > 0 ? (
          <BreakdownChart
            data={breakdown}
            decimals={decimals}
            currency={code}
          />
        ) : (
          <Card className="flex items-center justify-center">
            <CardContent className="text-muted-foreground py-12 text-center text-sm">
              No spending by envelope to show for this range.{" "}
              <Link className="underline" href={activity}>Review activity</Link>
            </CardContent>
          </Card>
        )}
      </div>

      <RecentTransactions
        activity={activity}
        transactions={recent}
        envelopes={envelopes}
        currency={code}
        decimals={decimals}
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Budget envelopes</CardTitle>
            <CardDescription>Spending against monthly limits</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={budgets}>Manage</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-5">
          {envelopes.length === 0 ? (
            <div className="text-muted-foreground py-8 text-center text-sm">
              No envelopes yet.{" "}
              <Link href={budgets} className="text-primary underline">
                {householdId ? "Create your first envelope" : "Choose a household in Envelopes"}
              </Link>
              .
            </div>
          ) : (
            envelopes.map((e) => {
              const limit = e.monthly_limit_minor
              const pct =
                limit > 0
                  ? Math.min(100, Math.round((e.spent_minor / limit) * 100))
                  : 0
              const over = limit > 0 && e.spent_minor > limit
              return (
                <div key={e.id} className="grid gap-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2 font-medium">
                      {e.name}
                      {e.rollover ? (
                        <Badge variant="secondary">rollover</Badge>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "tabular-nums",
                        over ? "text-rose-600" : "text-muted-foreground",
                      )}
                    >
                      {fmt(e.spent_minor)} / {fmt(limit)}
                    </span>
                  </div>
                  <Progress
                    value={pct}
                    className={cn(over && "[&>div]:bg-rose-600")}
                  />
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </>
  )
}
