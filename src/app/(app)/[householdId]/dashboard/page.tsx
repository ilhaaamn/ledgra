import { MoneyHelp } from "@/components/money-help"
import Link from "next/link"

import { DashboardReport } from "@/components/dashboard/dashboard-report"
import { DateRangePicker } from "@/components/dashboard/date-range-picker"
import { MemberFilter } from "@/components/dashboard/member-filter"
import { Button } from "@/components/ui/button"
import { dateKey, parseDateRange, rangeLabel } from "@/lib/dates"
import { getEnvelopesWithSpend } from "@/modules/budgeting/queries"
import { getHousehold, getHouseholdMembersWithProfiles } from "@/modules/households/queries"
import { getMonthlyTotals, getTrend } from "@/modules/reporting/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"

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

  const [totals, envelopes, trend, recent, members] =
    await Promise.all([
      getMonthlyTotals(range, householdId, userId),
      getEnvelopesWithSpend(range, { kind: "household", householdId }, userId),
      getTrend(range, householdId, userId),
      getRecentTransactions(6, range, { kind: "household", householdId }, userId),
      getHouseholdMembersWithProfiles(householdId),
    ])

  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            {household.name}
          </h1>
          <p className="text-muted-foreground text-sm">{rangeLabel(range)} · {household.currency_code} · {household.reporting_timezone}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MemberFilter members={members} selected={member ?? null} />
          <DateRangePicker key={rangeLabel(range)} selected={{ from: dateKey(range.from), to: dateKey(range.to) }} zone={household.reporting_timezone} />
          <Button asChild variant="outline" size="sm">
            <Link href={`/${householdId}/settings`}>Settings</Link>
          </Button>
        </div>
      </div>

      <MoneyHelp />
      <DashboardReport
        householdId={household.id}
        code={household.currency_code}
        totals={totals}
        envelopes={envelopes}
        trend={trend}
        recent={recent}
      />
    </div>
  )
}
