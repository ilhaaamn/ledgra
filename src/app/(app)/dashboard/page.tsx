import { MoneyHelp } from "@/components/money-help"
import { SetupPrompt } from "@/modules/setup/prompt"
import { Plus } from "lucide-react"
import Link from "next/link"

import { DashboardReport } from "@/components/dashboard/dashboard-report"
import { DateRangePicker } from "@/components/dashboard/date-range-picker"
import { HouseholdFilter } from "@/components/dashboard/household-filter"
import { RealtimeRefresh } from "@/components/dashboard/realtime-refresh"
import { TransactionDialog } from "@/modules/ledger/ui/transaction-dialog"
import { Button } from "@/components/ui/button"
import { dateKey, parseDateRange, rangeLabel } from "@/lib/dates"
import { decimalsFor, groupByCurrency } from "@/lib/money"
import { getEnvelopes, getEnvelopesWithSpend } from "@/modules/budgeting/queries"
import { getHouseholds } from "@/modules/households/queries"
import { readScope, soleLedger, type Ledger } from "@/modules/households/scope"
import { getMonthlyTotals, getTrend } from "@/modules/reporting/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { getWallets } from "@/modules/wallets/queries"
import { requireUser } from "@/modules/identity/queries"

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
            <Link href={destination ? `/${destination.id}/receipts` : "/receipts"}>Scan a receipt</Link>
          </Button>
        </div>
      </div>

      <MoneyHelp />
      {!selected.length && <p>Choose a household with a verified currency.{" "}
        <Link href="/households" className="underline">View households</Link>
      </p>}
      <SetupPrompt key={user.id} userId={user.id} scope={household} />

      {groupByCurrency(selected).map(([currency, ledgers]) => (
        <CurrencyReport key={currency} ledgers={ledgers} householdId={destination?.id} from={from} to={to} />
      ))}
    </div>
  )
}

async function CurrencyReport({ ledgers, householdId, from, to }: {
  householdId?: string
  ledgers: Ledger[]
  from?: string
  to?: string
}) {
  const code = ledgers[0].currency_code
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
  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">{code} · {ledgers.map(h => h.name).join(", ")}</h2>
      <DashboardReport
        householdId={householdId}
        code={code}
        totals={totals}
        envelopes={envelopes}
        trend={trend}
        recent={recent}
      />
    </div>
  )
}
