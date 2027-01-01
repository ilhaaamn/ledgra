"use client"

import { Inbox, Trash2, Eye } from "lucide-react"

import { DeleteTransactionDialog } from "@/modules/ledger/ui/delete-transaction-dialog"
import { TransactionDetailSheet } from "@/modules/ledger/ui/transaction-detail-sheet"
import { Button } from "@/components/ui/button"
import { SwipeableRow } from "@/components/ui/swipeable-row"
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
import type { Envelope, Household, Transaction, Wallet } from "@/lib/supabase/types"


function formatDate(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function formatShortDate(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
  })
}

export function ActivityFilters({
  transactions,
  searching,
  households,
  envelopeMap,
  walletMap,
  householdMap,
  memberMap,
  currencyCode,
  decimals,
  envelopes,
  wallets,
}: {
  transactions: Transaction[]
  searching: boolean
  households?: Household[]
  envelopeMap: Map<string, string>
  walletMap: Map<string, string>
  householdMap: Map<string, string>
  memberMap?: Map<string, string>
  currencyCode: string
  decimals: number
  envelopes?: Envelope[]
  wallets?: Wallet[]
}) {
  const showHouseholdFilter = !!households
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

  function householdName(t: Transaction) {
    return householdMap.get(t.household_id) ?? "Unknown"
  }

  function memberName(t: Transaction) {
    return memberMap?.get(t.user_id) ?? "Unknown"
  }

  function signedAmount(t: Transaction) {
    const minor = t.type === "income" ? t.amount_minor : -t.amount_minor
    return formatMoney(minor, t.currency_code ?? currencyCode)
  }

  return (
    <div className="space-y-4">
      {transactions.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-16 text-center border-2 shadow-block">
          <div className="bg-lilac text-ink border-2 flex size-12 items-center justify-center rounded-full">
            <Inbox className="text-muted-foreground size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">
              {!searching ? "No transactions yet" : "No matching transactions"}
            </p>
            <p className="text-muted-foreground text-xs">
              {!searching
                ? "Add your first entry to start tracking."
                : "Try adjusting your filters or search."}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl bg-card border-2 shadow-block md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="pl-4">Date</TableHead>
                  <TableHead>Merchant</TableHead>
                  {showHouseholdFilter ? (
                    <TableHead>Household</TableHead>
                  ) : (
                    <TableHead>Member</TableHead>
                  )}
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
                      {formatDate(t.occurred_at, t.reporting_timezone)}
                    </TableCell>
                    <TableCell className="font-medium">{label(t)}</TableCell>
                    {showHouseholdFilter ? (
                      <TableCell className="text-muted-foreground">
                        {householdName(t)}
                      </TableCell>
                    ) : (
                      <TableCell className="text-muted-foreground">
                        {memberName(t)}
                      </TableCell>
                    )}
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
                        envelopes={envelopes}
                        wallets={wallets}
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
              <SwipeableRow
                key={t.id}
                action={
                  <DeleteTransactionDialog
                    transaction={t}
                    trigger={
                      <Button
                        variant="destructive"
                        className="h-full w-full rounded-none"
                      >
                        <Trash2 className="size-5" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    }
                  />
                }
              >
                <div className="bg-card p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {label(t)}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium tabular-nums",
                        t.type === "income" && "text-emerald-600",
                      )}
                    >
                      {signedAmount(t)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
                      {formatShortDate(t.occurred_at, t.reporting_timezone)} ·{" "}
                      {showHouseholdFilter
                        ? householdName(t)
                        : memberName(t)}{" "}
                      · {envelopeName(t)}
                    </p>
                    <TransactionDetailSheet
                      transaction={t}
                      envelopeName={envelopeName(t)}
                      walletName={walletName(t)}
                      envelopes={envelopes}
                      wallets={wallets}
                      currency={currencyCode}
                      decimals={decimals}
                      trigger={
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 text-xs"
                        >
                          See more
                        </Button>
                      }
                    />
                  </div>
                </div>
              </SwipeableRow>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
