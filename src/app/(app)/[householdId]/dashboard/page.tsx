import Link from "next/link"

import { BalanceSummary } from "@/components/dashboard/balance-summary"
import { BreakdownChart } from "@/components/dashboard/breakdown-chart"
import { DateRangePicker } from "@/components/dashboard/date-range-picker"
import { MemberFilter } from "@/components/dashboard/member-filter"
import { RecentTransactions } from "@/components/dashboard/recent-transactions"
import { TrendChart } from "@/components/dashboard/trend-chart"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { dateKey, parseDateRange, rangeLabel } from "@/lib/dates"
import { decimalsFor, formatMoney } from "@/lib/money"
import { getEnvelopes, getEnvelopesWithSpend } from "@/modules/budgeting/queries"
import { getHousehold, getHouseholdMembersWithProfiles } from "@/modules/households/queries"
import { getMonthlyTotals, getTrend } from "@/modules/reporting/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { getWallets } from "@/modules/wallets/queries"
import { cn } from "@/lib/utils"

export default async function HouseholdDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ householdId: string }>
  searchParams: Promise<{ from?: string; to?: string; member?: string }>
}) {
  const { householdId } = await params
  const { from, to, member } = await searchParams
  const household = await getHousehold(householdId)
  if (!household) return null
  const range = parseDateRange(from, to, household.reporting_timezone)
  const userId = member || undefined

  const [totals, envelopes, trend, recent, allEnvelopes, wallets, members] =
    await Promise.all([
      getMonthlyTotals(range, householdId, userId),
      getEnvelopesWithSpend(range, { kind: "household", householdId }, userId),
      getTrend(range, householdId, userId),
      getRecentTransactions(6, range, { kind: "household", householdId }, userId),
      getEnvelopes({ kind: "household", householdId }),
      getWallets(),
      getHouseholdMembersWithProfiles(householdId),
    ])

  const code = household.currency_code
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
    <div className="mx-auto grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            {household.name}
          </h1>
          <p className="text-muted-foreground text-sm">{rangeLabel(range)} · {code} · {household.reporting_timezone}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MemberFilter members={members} selected={member ?? null} />
          <DateRangePicker key={rangeLabel(range)} selected={{ from: dateKey(range.from), to: dateKey(range.to) }} zone={household.reporting_timezone} />
          <Button asChild variant="outline" size="sm">
            <Link href={`/${householdId}/settings`}>Settings</Link>
          </Button>
        </div>
      </div>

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
              No spending recorded for this range yet.
            </CardContent>
          </Card>
        )}
      </div>

      <RecentTransactions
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
            <Link href="/envelopes">Manage</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-5">
          {envelopes.length === 0 ? (
            <div className="text-muted-foreground py-8 text-center text-sm">
              No envelopes yet.{" "}
              <Link href="/envelopes" className="text-primary underline">
                Create your first envelope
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
    </div>
  )
}
