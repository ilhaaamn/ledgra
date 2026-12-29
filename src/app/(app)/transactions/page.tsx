import { decimalsFor } from "@/lib/money"
import { Suspense } from "react"

import { ActivityFilters } from "@/components/transactions/activity-filters"
import { TransactionDialogButton } from "@/components/transactions/transaction-dialog"
import { TransactionSheetOpener } from "@/components/transactions/transaction-sheet-opener"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { soleLedger, getHouseholds } from "@/modules/households/queries"
import { getRecentTransactions } from "@/modules/ledger/queries"
import { getWallets } from "@/modules/wallets/queries"

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ receipt_id?: string }>
}) {
  const [transactions, envelopes, wallets, households] =
    await Promise.all([
      getRecentTransactions(100, undefined, { kind: "all" }),
      getEnvelopes({ kind: "all" }),
      getWallets(),
      getHouseholds(),
    ])

  if (!households.length) return <p>No household activity yet.</p>

  const defaultHouseholdId = soleLedger(households)?.id ?? ""

  const envelopeMap = new Map(envelopes.map((e) => [e.id, e.name]))
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))
  const householdMap = new Map(households.map((h) => [h.id, h.name]))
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
            Activity
          </h1>
          <p className="text-muted-foreground text-sm">
            Every income and expense you log.
          </p>
        </div>
        <div className="hidden md:block">
          <TransactionDialogButton
            key={defaultHouseholdId}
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
        households={households}
        envelopeMap={envelopeMap}
        walletMap={walletMap}
        householdMap={householdMap}
        envelopes={envelopes}
        wallets={wallets}
        currencyCode={currencyCode}
        decimals={decimals}
      />
    </div>
  )
}
