import Link from "next/link"
import { MoneyHelp } from "@/components/money-help"
import { StarterDialog } from "@/modules/budgeting/starter-dialog"
import { requireUser } from "@/modules/identity/queries"
import { Pencil, Plus, Trash2, Wallet } from "lucide-react"

import { DeleteEnvelopeDialog } from "@/components/envelopes/delete-envelope-dialog"
import { EnvelopeDialog } from "@/components/envelopes/envelope-dialog"
import { HouseholdFilter } from "@/components/dashboard/household-filter"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { decimalsFor, formatMoney, groupByCurrency } from "@/lib/money"
import { getEnvelopesWithSpend, type EnvelopeSpend } from "@/modules/budgeting/queries"
import { getHouseholds } from "@/modules/households/queries"
import { readScope, soleLedger } from "@/modules/households/scope"
import type { EnvelopeMainCategory, Household } from "@/lib/supabase/types"
import { cn } from "@/lib/utils"

const MAIN_CATEGORY_ORDER: { value: EnvelopeMainCategory; label: string }[] = [
  { value: "income", label: "Income" },
  { value: "spending", label: "Spending" },
  { value: "bills", label: "Bills" },
  { value: "savings", label: "Savings" },
  { value: "debt", label: "Debt" },
  { value: "investments", label: "Investments" },
]

export async function EnvelopesScreen({
  selectedHouseholdId,
  showHouseholdFilter,
}: {
  selectedHouseholdId: string | undefined
  showHouseholdFilter: boolean
}) {
  const { user } = await requireUser()
  const households = await getHouseholds()

  const householdMap = new Map<string, Household>(
    households.map((h) => [h.id, h]),
  )
  const showHouseholdBadge = !selectedHouseholdId && households.length > 1

  const ledger = selectedHouseholdId === undefined
    ? soleLedger(households)
    : households.find(h => h.id === selectedHouseholdId)
  if (!households.length || (selectedHouseholdId !== undefined && !ledger)) return <p>Select a household with a verified currency. <Link href="/households" className="underline">View households</Link></p>
  const envelopes = await getEnvelopesWithSpend(undefined, readScope(selectedHouseholdId))
  const code = ledger?.currency_code ?? ""
  const decimals = decimalsFor(code)

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">Envelopes</h1>
          <p className="text-muted-foreground text-sm">
            Spending budgets by category, with monthly limits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {showHouseholdFilter && (
            <HouseholdFilter households={households} selected={selectedHouseholdId ?? null} />
          )}
          {ledger && <StarterDialog key={user.id + ledger.id} ledger={ledger} account={user.id} names={envelopes.map(e => e.name)} />}
          {ledger ? <EnvelopeDialog
            key={ledger.id}
            householdId={ledger.id}
            households={households}
            mode="create"
            decimals={decimals}
            currencyCode={code}
            trigger={
              <Button size="lg">
                <Plus /> New envelope
              </Button>
            }
          /> : <p>Select a household to create an envelope.</p>}
        </div>
      </div>

      <MoneyHelp />

      {envelopes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="bg-bubblegum border-2 shadow-press text-ink flex size-12 items-center justify-center rounded-full">
              <Wallet className="size-6" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">No envelopes yet</p>
              <p className="text-muted-foreground text-sm">
                Set a monthly limit for a category. Your wallet balances stay the same.
              </p>
            </div>
            {ledger ? <EnvelopeDialog
              key={ledger.id}
              householdId={ledger.id}
              households={households}
              mode="create"
              decimals={decimals}
              currencyCode={code}
              trigger={
                <Button size="lg" className="mt-1">
                  <Plus /> Create your first envelope
                </Button>
              }
            /> : <p>Select a household to create an envelope.</p>}
          </CardContent>
        </Card>
      ) : (
        groupByCurrency(envelopes).map(([code, envelopes]) => {
          const decimals = decimalsFor(code)
          return (
        <div key={code} className="space-y-8">
          <h2 className="font-semibold">{code}</h2>
          {MAIN_CATEGORY_ORDER.map(({ value, label }) => {
            const group = envelopes.filter((e) => e.main_category === value)
            if (group.length === 0) return null

            const limitTotal = group.reduce(
              (sum, e) => sum + e.monthly_limit_minor,
              0,
            )
            const spentTotal = group.reduce((sum, e) => sum + e.spent_minor, 0)

            return (
              <section key={value} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-lg font-semibold tracking-tight">
                      {label}
                    </h2>
                    <span className="text-muted-foreground text-sm">
                      {group.length}
                    </span>
                  </div>
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {formatMoney(spentTotal, code, decimals)} of{" "}
                    {formatMoney(limitTotal, code, decimals)}
                  </span>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  {group.map((envelope) => (
                    <EnvelopeCard
                      key={envelope.id}
                      envelope={envelope}
                      envelopes={envelopes.filter((e) => e.id !== envelope.id)}
                      code={code}
                      decimals={decimals}
                      householdId={envelope.household_id}
                      households={households}
                      householdMap={householdMap}
                      showHouseholdBadge={showHouseholdBadge}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
          )
        })
      )}
    </div>
  )
}

function EnvelopeCard({
  envelope,
  envelopes,
  code,
  decimals,
  householdId,
  households,
  householdMap,
  showHouseholdBadge,
}: {
  envelope: EnvelopeSpend
  envelopes: EnvelopeSpend[]
  code: string
  decimals: number
  householdId: string
  households: Household[]
  householdMap: Map<string, Household>
  showHouseholdBadge: boolean
}) {
  const { name, monthly_limit_minor, spent_minor, rollover, color, emoticon } = envelope
  const over = monthly_limit_minor > 0 && spent_minor > monthly_limit_minor
  const pct =
    monthly_limit_minor > 0
      ? Math.min(100, Math.round((spent_minor / monthly_limit_minor) * 100))
      : 0

  const household = householdMap.get(envelope.household_id)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {color ? (
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: `var(--${color})` }}
            />
          ) : null}
          {emoticon ? (
            <span className="shrink-0 text-lg leading-none">{emoticon}</span>
          ) : null}
          <span className="truncate">{name}</span>
          {rollover ? (
            <Badge variant="secondary" className="shrink-0">
              Rollover preference
            </Badge>
          ) : null}
          {showHouseholdBadge && household ? (
            <Badge variant="outline" className="shrink-0 text-xs font-normal text-muted-foreground">
              {household.name}
            </Badge>
          ) : null}
        </CardTitle>
        <CardAction>
          <div className="flex gap-0.5">
            <EnvelopeDialog
              householdId={householdId}
              households={households}
              mode="edit"
              envelope={envelope}
              decimals={decimals}
              currencyCode={code}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Pencil />
                  <span className="sr-only">Edit</span>
                </Button>
              }
            />
            <DeleteEnvelopeDialog
              envelope={envelope}
              envelopes={envelopes}
              hasTransactions={spent_minor > 0}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Trash2 />
                  <span className="sr-only">Delete</span>
                </Button>
              }
            />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "text-sm font-medium tabular-nums",
              over && "text-destructive",
            )}
          >
            {formatMoney(spent_minor, code, decimals)}
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">
            of {formatMoney(monthly_limit_minor, code, decimals)}
          </span>
        </div>
        <Progress
          value={pct}
          className={cn(over && "[&>div]:bg-destructive")}
        />
      </CardContent>
    </Card>
  )
}
