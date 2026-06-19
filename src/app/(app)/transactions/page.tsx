import { Suspense } from "react"
import { Inbox, Trash2, Eye } from "lucide-react"

import { DeleteTransactionDialog } from "@/components/transactions/delete-transaction-dialog"
import { TransactionDetailSheet } from "@/components/transactions/transaction-detail-sheet"
import { TransactionDialogButton } from "@/components/transactions/transaction-dialog"
import { TransactionSheetOpener } from "@/components/transactions/transaction-sheet-opener"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/money"
import {
  getEnvelopes,
  getHouseholds,
  getProfile,
  getRecentTransactions,
  getWallets,
} from "@/lib/queries"
import type { Transaction } from "@/lib/supabase/types"

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ receipt_id?: string }>
}) {
  const [transactions, envelopes, wallets, profile, households] =
    await Promise.all([
      getRecentTransactions(100),
      getEnvelopes(),
      getWallets(),
      getProfile(),
      getHouseholds(),
    ])

  const defaultHouseholdId = households[0]?.id ?? ""

  const envelopeMap = new Map(envelopes.map((e) => [e.id, e.name]))
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]))
  const currencyCode = profile.default_currency
  const decimals = profile.currency_decimals

  function label(t: Transaction) {
    return t.merchant ?? t.note ?? "Transaction"
  }

  function envelopeName(t: Transaction) {
    if (!t.envelope_id) return "Uncategorized"
    return envelopeMap.get(t.envelope_id) ?? "Uncategorized"
  }

  function walletName(t: Transaction) {
    if (!t.wallet_id) return null
    return walletMap.get(t.wallet_id) ?? null
  }

  function signedAmount(t: Transaction) {
    const minor = t.type === "income" ? t.amount_minor : -t.amount_minor
    return formatMoney(minor, currencyCode, decimals)
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <Suspense>
        <TransactionSheetOpener
          transactions={transactions}
          envelopeMap={envelopeMap}
          walletMap={walletMap}
          currencyCode={currencyCode}
          decimals={decimals}
        />
      </Suspense>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-gradient-brand text-3xl font-bold tracking-tight">
            Activity
          </h1>
          <p className="text-muted-foreground text-sm">
            Every income and expense you log.
          </p>
        </div>
        <div className="hidden md:block">
          <TransactionDialogButton
            householdId={defaultHouseholdId}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
          />
        </div>
      </div>

      {transactions.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-16 text-center ring-1 ring-foreground/10">
          <div className="bg-muted flex size-12 items-center justify-center rounded-full">
            <Inbox className="text-muted-foreground size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">No transactions yet</p>
            <p className="text-muted-foreground text-xs">
              Add your first entry to start tracking.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="pl-4">Date</TableHead>
                  <TableHead>Merchant</TableHead>
                  <TableHead>Envelope</TableHead>
                  <TableHead>Wallet</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Details</span>
                  </TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-muted-foreground pl-4">
                      {formatDate(t.occurred_at)}
                    </TableCell>
                    <TableCell className="font-medium">{label(t)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {envelopeName(t)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {walletName(t) ?? "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      <span
                        className={cn(
                          t.type === "income" && "text-emerald-600",
                        )}
                      >
                        {signedAmount(t)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <TransactionDetailSheet
                        transaction={t}
                        envelopeName={envelopeName(t)}
                        walletName={walletName(t)}
                        currency={currencyCode}
                        decimals={decimals}
                        trigger={
                          <Button variant="ghost" size="icon-sm">
                            <Eye />
                            <span className="sr-only">Details</span>
                          </Button>
                        }
                      />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <DeleteTransactionDialog
                        transaction={t}
                        trigger={
                          <Button variant="ghost" size="icon-sm">
                            <Trash2 />
                            <span className="sr-only">Delete</span>
                          </Button>
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-2 md:hidden">
            {transactions.map((t) => (
              <div
                key={t.id}
                className="bg-card flex items-center gap-3 rounded-lg p-3 ring-1 ring-foreground/10"
              >
                <div className="min-w-0 flex-1">
                  <span className="truncate text-sm font-medium">
                    {label(t)}
                  </span>
                  <p className="text-muted-foreground mt-0.5 truncate text-xs">
                    {formatShortDate(t.occurred_at)} · {envelopeName(t)}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-sm font-medium tabular-nums",
                    t.type === "income" && "text-emerald-600",
                  )}
                >
                  {signedAmount(t)}
                </span>
                <TransactionDetailSheet
                  transaction={t}
                  envelopeName={envelopeName(t)}
                  walletName={walletName(t)}
                  currency={currencyCode}
                  decimals={decimals}
                  trigger={
                    <Button variant="ghost" size="sm" className="shrink-0 text-xs">
                      See more
                    </Button>
                  }
                />
                <DeleteTransactionDialog
                  transaction={t}
                  trigger={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground shrink-0"
                    >
                      <Trash2 />
                      <span className="sr-only">Delete</span>
                    </Button>
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
