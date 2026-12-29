import { Plus } from "lucide-react"
import Link from "next/link"

import { BalanceSummary } from "@/components/dashboard/balance-summary"
import { BreakdownChart } from "@/components/dashboard/breakdown-chart"
import { DateRangePicker } from "@/components/dashboard/date-range-picker"
import { HouseholdFilter } from "@/components/dashboard/household-filter"
import { RealtimeRefresh } from "@/components/dashboard/realtime-refresh"
import { RecentTransactions } from "@/components/dashboard/recent-transactions"
import { TrendChart } from "@/components/dashboard/trend-chart"
import { TransactionDialog } from "@/components/transactions/transaction-dialog"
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
import { decimalsFor, formatMoney, groupByCurrency } from "@/lib/money"
import { getEnvelopes, getEnvelopesWithSpend } from "@/modules/budgeting/queries"
import { getHouseholds, readScope, soleLedger, type Ledger } from "@/modules/households/queries"
import { getMonthlyTotals, getTrend } from "@/modules/reporting/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { getWallets } from "@/modules/wallets/queries"
import { requireUser } from "@/modules/identity/queries"
import { cn } from "@/lib/utils"

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; household?: string }>
}) {
  const { from, to, household } = await searchParams
  const { user } = await requireUser()
  const [households, allEnvelopes, wallets] = await Promise.all([
    getHouseholds(), getEnvelopes(readScope(household)), getWallets(),
  ])
  const selected = households.filter(h => household === undefined || h.id === household)
  const destination = soleLedger(selected)
  const defaultHouseholdId = destination?.id ?? ""
  const code = destination?.currency_code ?? ""
  const decimals = decimalsFor(code)
  const range = parseDateRange(from, to, destination?.reporting_timezone)
  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <RealtimeRefresh userId={user.id} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            Dashboard
          </h1>
          <p className="text-muted-foreground text-sm">{from || to ? rangeLabel(range) : "Month to date in each household’s timezone"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <HouseholdFilter households={households} selected={household ?? null} />
          <DateRangePicker key={rangeLabel(range)} selected={{ from: dateKey(range.from), to: dateKey(range.to) }} zone={destination?.reporting_timezone} />
          {selected.length > 0 && <TransactionDialog
            key={defaultHouseholdId}
            householdId={defaultHouseholdId}
            households={selected}
            envelopes={allEnvelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={code}
            trigger={
              <Button className="hidden md:inline-flex">
                <Plus /> Add transaction
              </Button>
            }
          />}
          <Button asChild className="hidden md:inline-flex">
            <Link href="/receipts">Scan a receipt</Link>
          </Button>
        </div>
      </div>

      {groupByCurrency(selected).map(([currency, ledgers]) => (
        <CurrencyReport key={currency} ledgers={ledgers} from={from} to={to} />
      ))}
    </div>
  )
}

async function CurrencyReport({ ledgers, from, to }: {
  ledgers: Ledger[]
  from?: string
  to?: string
}) {
  const code = ledgers[0].currency_code
  const decimals = decimalsFor(code)
  const fmt = (m: number) => formatMoney(m, code, decimals)
  const reports = await Promise.all(ledgers.map(async h => {
    const range = parseDateRange(from, to, h.reporting_timezone)
    const [totals, envelopes, trend, recent] = await Promise.all([
      getMonthlyTotals(range, h.id), getEnvelopesWithSpend(range, { kind: "household", householdId: h.id }),
      getTrend(range, h.id), getRecentTransactions(6, range, { kind: "household", householdId: h.id }),
    ])
    return { totals, envelopes, trend, recent }
  }))
  const totals = { income: 0, expense: 0, net: 0 }
  const points = new Map<string, { label: string; income: number; expense: number }>()
  for (const report of reports) {
    totals.income += report.totals.income
    totals.expense += report.totals.expense
    totals.net += report.totals.net
    for (const point of report.trend) {
      const sum = points.get(point.label) ?? { label: point.label, income: 0, expense: 0 }
      sum.income += point.income
      sum.expense += point.expense
      points.set(point.label, sum)
    }
  }
  const trend = [...points.values()]
  const recent = reports.flatMap(r => r.recent)
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at)).slice(0, 6)
  const envelopes = reports.flatMap(r => r.envelopes)
  const breakdown = envelopes
    .filter((e) => e.spent_minor > 0)
    .map((e) => ({
      name: e.name,
      main_category: e.main_category,
      amount_minor: e.spent_minor,
    }))

  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">{code} · {ledgers.map(h => h.name).join(", ")}</h2>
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
