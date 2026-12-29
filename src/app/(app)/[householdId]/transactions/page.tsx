import { decimalsFor } from "@/lib/money"
import { Suspense } from "react"

import { ActivityFilters } from "@/components/transactions/activity-filters"
import { TransactionDialogButton } from "@/components/transactions/transaction-dialog"
import { TransactionSheetOpener } from "@/components/transactions/transaction-sheet-opener"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getHousehold, getHouseholdMembersWithProfiles, getHouseholds } from "@/modules/households/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { getWallets } from "@/modules/wallets/queries"

export default async function HouseholdTransactionsPage({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params

  const [household, transactions, envelopes, wallets, households, members] =
    await Promise.all([
      getHousehold(householdId),
      getRecentTransactions(100, undefined, { kind: "household", householdId }),
      getEnvelopes({ kind: "household", householdId }),
      getWallets(),
      getHouseholds(),
      getHouseholdMembersWithProfiles(householdId),
    ])

  if (!household) return null

  const defaultHouseholdId = householdId

  const envelopeMap = new Map(envelopes.map((e) => [e.id, e.name]))
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))
  const householdMap = new Map(households.map((h) => [h.id, h.name]))
  const memberMap = new Map(members.map((m) => [m.user_id, m.display_name ?? "Unknown"]))
  const currencyCode = households.find(h => h.id === defaultHouseholdId)?.currency_code ?? ""
  const decimals = decimalsFor(currencyCode)

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <Suspense>
        <TransactionSheetOpener
          transactions={transactions}
          envelopeMap={envelopeMap}
          walletMap={walletMap}
          envelopes={envelopes}
          wallets={wallets}
          currencyCode={currencyCode}
          decimals={decimals}
        />
      </Suspense>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            {household.name} — Activity
          </h1>
          <p className="text-muted-foreground text-sm">
            Transactions for {household.name}.
          </p>
        </div>
        <div className="hidden md:block">
          <TransactionDialogButton
            householdId={defaultHouseholdId}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
          />
        </div>
      </div>

      <ActivityFilters
        transactions={transactions}
        members={members}
        envelopeMap={envelopeMap}
        walletMap={walletMap}
        householdMap={householdMap}
        memberMap={memberMap}
        envelopes={envelopes}
        wallets={wallets}
        currencyCode={currencyCode}
        decimals={decimals}
      />
    </div>
  )
}
