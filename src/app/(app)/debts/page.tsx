import { canUseWallet } from "@/lib/wallet-access"
import { HandCoins, Plus } from "lucide-react"

import { DebtCard } from "@/components/debts/debt-card"
import { DebtDialog } from "@/components/debts/debt-dialog"
import { HouseholdFilter } from "@/components/dashboard/household-filter"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
} from "@/components/ui/card"
import { decimalsFor, formatMoney, groupByCurrency } from "@/lib/money"
import { getDebts } from "@/modules/debts/queries"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getHouseholds, readScope, soleLedger } from "@/modules/households/queries"
import { getWallets } from "@/modules/wallets/queries"
import type { Debt, DebtKind } from "@/lib/supabase/types"

const KIND_ORDER: { value: DebtKind; label: string }[] = [
  { value: "installment", label: "Installment plans" },
  { value: "flexi", label: "Flexi payments" },
  { value: "personal", label: "Personal debts" },
]

function totalRemaining(debts: Debt[]) {
  return debts.reduce((sum, d) => sum + d.remaining_minor, 0)
}

export default async function DebtsPage({
  searchParams,
  params,
}: {
  searchParams: Promise<{ household?: string }>
  params: Promise<{ householdId?: string }>
}) {
  const [{ household: householdParam }, routeParams] = await Promise.all([
    searchParams,
    params,
  ])

  const routeHouseholdId = routeParams?.householdId
  const selectedHouseholdId = routeHouseholdId ?? householdParam ?? undefined

  const [debts, envelopes, walletsResult, households] = await Promise.all([
    getDebts(readScope(selectedHouseholdId)),
    getEnvelopes(readScope(selectedHouseholdId)),
    getWallets(),
    getHouseholds(),
  ])


  const ledger = selectedHouseholdId === undefined
    ? soleLedger(households)
    : households.find(h => h.id === selectedHouseholdId)
  if (!households.length || (selectedHouseholdId !== undefined && !ledger)) return <p>Select a household with a verified currency.</p>
  const code = ledger?.currency_code ?? ""
  const decimals = decimalsFor(code)
  const ccWallets = ledger ? walletsResult.filter(w =>
    w.kind === "credit_card" && canUseWallet(w, ledger.id, ledger.currency_code)) : []


  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            Debts
          </h1>
          <p className="text-muted-foreground text-sm">
            Track installment plans, flexi payments, and personal debts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!routeHouseholdId && households.length > 0 && (
            <HouseholdFilter
              households={households}
              selected={householdParam ?? null}
            />
          )}
          {ledger ? <DebtDialog
            key={ledger.id}
            mode="create"
            decimals={decimals}
            currencyCode={code}
            envelopes={envelopes}
            wallets={ccWallets}
            householdId={ledger.id}
            trigger={
              <Button size="lg">
                <Plus /> New debt
              </Button>
            }
          /> : <p>Select a household to create a debt.</p>}
        </div>
      </div>

      {debts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="bg-lilac border-2 shadow-press text-ink flex size-12 items-center justify-center rounded-full">
              <HandCoins className="size-6" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">No debts yet</p>
              <p className="text-muted-foreground text-sm">
                Track credit card installments, flexi payments, loans, or money
                you owe to someone.
              </p>
            </div>
            {ledger ? <DebtDialog
              key={ledger.id}
              mode="create"
              decimals={decimals}
              currencyCode={code}
              envelopes={envelopes}
              wallets={ccWallets}
              householdId={ledger.id}
              trigger={
                <Button size="lg" className="mt-1">
                  <Plus /> Create your first debt
                </Button>
              }
            /> : <p>Select a household to create a debt.</p>}
          </CardContent>
        </Card>
      ) : (
        groupByCurrency(debts).map(([code, debts]) => {
          const decimals = decimalsFor(code)
          const totalRemainingMinor = totalRemaining(debts)
          return (
        <div key={code} className="space-y-8">
          <h2 className="font-semibold">{code}</h2>
          {totalRemainingMinor > 0 ? (
            <Card>
              <CardContent className="flex items-center justify-between py-4">
                <span className="text-sm font-medium">Total remaining</span>
                <span className="text-2xl font-bold tabular-nums text-destructive">
                  {formatMoney(totalRemainingMinor, code, decimals)}
                </span>
              </CardContent>
            </Card>
          ) : null}

          {KIND_ORDER.map(({ value, label }) => {
            const group = debts.filter((d) => d.kind === value)
            if (group.length === 0) return null

            const groupRemaining = totalRemaining(group)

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
                    {formatMoney(groupRemaining, code, decimals)} remaining
                  </span>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  {group.map((debt) => (
                    <DebtCard
                      zone={households.find(h => h.id === debt.household_id)?.reporting_timezone ?? "UTC"}
                      key={debt.id}
                      debt={debt}
                      code={code}
                      decimals={decimals}
                      householdId={debt.household_id}
                      envelopes={envelopes.filter(e => e.household_id === debt.household_id)}
                      wallets={walletsResult.filter(w => canUseWallet(w, debt.household_id, debt.currency_code))}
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
