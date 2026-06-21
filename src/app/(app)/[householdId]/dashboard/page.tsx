import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react"
import Link from "next/link"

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
import { parseDateRange, rangeLabel } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import {
  getEnvelopes,
  getEnvelopesWithSpend,
  getHousehold,
  getHouseholdMembersWithProfiles,
  getMonthlyTotals,
  getProfile,
  getRecentTransactions,
  getTrend,
  getWallets,
} from "@/lib/queries"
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
  const range = parseDateRange(from, to)
  const userId = member || undefined

  const [household, profile, totals, envelopes, trend, recent, allEnvelopes, wallets, members] =
    await Promise.all([
      getHousehold(householdId),
      getProfile(),
      getMonthlyTotals(range, householdId, userId),
      getEnvelopesWithSpend(range, householdId, userId),
      getTrend(range, householdId, userId),
      getRecentTransactions(6, range, householdId, userId),
      getEnvelopes(householdId),
      getWallets(),
      getHouseholdMembersWithProfiles(householdId),
    ])

  if (!household) return null

  const code = profile.default_currency
  const decimals = profile.currency_decimals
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
          <h1 className="text-gradient-brand text-3xl font-bold tracking-tight">
            {household.name}
          </h1>
          <p className="text-muted-foreground text-sm">{rangeLabel(range)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MemberFilter members={members} selected={member ?? null} />
          <DateRangePicker selected={range} />
          <Button asChild variant="outline" size="sm">
            <Link href={`/${householdId}/settings`}>Settings</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="bg-gradient-brand text-brand-foreground border-0 ring-0">
          <CardHeader className="pb-2">
            <CardDescription className="text-brand-foreground/80 flex items-center gap-2">
              <span className="bg-white/20 flex size-7 items-center justify-center rounded-xl">
                <Wallet className="size-4" />
              </span>
              Net balance
            </CardDescription>
            <CardTitle className="text-brand-foreground text-3xl">
              {fmt(totals.net)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600">
                <ArrowUpRight className="size-4" />
              </span>
              Income
            </CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {fmt(totals.income)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600">
                <ArrowDownRight className="size-4" />
              </span>
              Spending
            </CardDescription>
            <CardTitle className="text-2xl text-rose-600">
              {fmt(totals.expense)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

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
