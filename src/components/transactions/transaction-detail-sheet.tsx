"use client"

import { useCallback, useEffect, useState, useTransition } from "react"
import { ArrowDownRight, ArrowUpRight, Loader2, Trash2 } from "lucide-react"

import { fetchReceipt } from "@/app/(app)/transactions/actions"
import { ConvertToDebtDialog } from "@/components/transactions/convert-to-debt-dialog"
import { DeleteTransactionDialog } from "@/components/transactions/delete-transaction-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { decimalsFor, formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { Envelope, Receipt, Transaction, Wallet } from "@/lib/supabase/types"

function formatFullDate(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    timeZone,
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

function DetailRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-muted-foreground text-sm">{label}</span>
      <span className="text-sm font-medium">{children}</span>
    </div>
  )
}

function LineItems({
  receipt,
  currency,
  decimals,
}: {
  receipt: Receipt
  currency: string
  decimals: number
}) {
  return (
    <div className="grid gap-1.5">
      {receipt.line_items.map((li, i) => (
        <div key={i} className="flex justify-between gap-2 text-sm">
          <span className="text-muted-foreground truncate">
            {li.quantity != null && li.quantity > 1
              ? `${li.description} \u00D7${li.quantity}`
              : li.description}
          </span>
          <span className="tabular-nums shrink-0">
            {formatMoney(li.amount_minor, currency, decimals)}
          </span>
        </div>
      ))}
      {receipt.tax_minor != null && receipt.tax_minor > 0 ? (
        <div className="text-muted-foreground flex justify-between gap-2 text-sm">
          <span>Tax</span>
          <span className="tabular-nums">
            {formatMoney(receipt.tax_minor, currency, decimals)}
          </span>
        </div>
      ) : null}
      {receipt.total_minor != null ? (
        <>
          <Separator className="my-0.5" />
          <div className="flex justify-between gap-2 text-sm font-medium">
            <span>Total</span>
            <span className="tabular-nums">
              {formatMoney(receipt.total_minor, currency, decimals)}
            </span>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function TransactionDetailSheet({
  transaction,
  envelopeName,
  walletName,
  currency: fallback,
  envelopes,
  wallets,
  trigger,
  defaultOpen = false,
  onSheetClose,
}: {
  transaction: Transaction
  envelopeName: string
  walletName: string | null
  currency: string
  decimals: number
  envelopes?: Envelope[]
  wallets?: Wallet[]
  trigger: React.ReactNode
  defaultOpen?: boolean
  onSheetClose?: () => void
}) {
  const currency = transaction.currency_code ?? fallback
  const decimals = decimalsFor(currency)
  const [open, setOpen] = useState(defaultOpen)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [loading, startLoading] = useTransition()

  const income = transaction.type === "income"
  const minor = income ? transaction.amount_minor : -transaction.amount_minor
  const label = transaction.merchant ?? transaction.note ?? "Transaction"

  const loadReceipt = useCallback(() => {
    if (transaction.receipt_id && !receipt && !loading) {
      startLoading(async () => {
        const data = await fetchReceipt(transaction.receipt_id!)
        setReceipt(data)
      })
    }
  }, [transaction.receipt_id, receipt, loading])

  useEffect(() => {
    if (open && transaction.receipt_id && !receipt) {
      loadReceipt()
    }
  }, [open, transaction.receipt_id, receipt, loadReceipt])

  const handleOpenChange = useCallback(
    (isOpen: boolean) => {
      setOpen(isOpen)
      if (!isOpen && onSheetClose) {
        onSheetClose()
      }
    },
    [onSheetClose],
  )

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="right" className="flex flex-col">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                income
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-rose-500/15 text-rose-600",
              )}
            >
              {income ? (
                <ArrowUpRight className="size-4" />
              ) : (
                <ArrowDownRight className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <SheetTitle className="truncate">{label}</SheetTitle>
              <SheetDescription>
                {income ? "Income" : "Expense"} ·{" "}
                {formatFullDate(transaction.occurred_at, transaction.reporting_timezone)}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="border-b px-4 pb-4 text-center">
          <span
            className={cn(
              "text-2xl font-bold tabular-nums",
              income ? "text-emerald-600" : "text-foreground",
            )}
          >
            {formatMoney(minor, currency, decimals)}
          </span>
        </div>

        <div className="divide-foreground/10 flex-1 divide-y overflow-y-auto px-4">
          {transaction.merchant && (
            <DetailRow label="Merchant">{transaction.merchant}</DetailRow>
          )}
          {transaction.note && (
            <DetailRow label="Note">{transaction.note}</DetailRow>
          )}
          <DetailRow label="Envelope">{envelopeName}</DetailRow>
          <DetailRow label="Wallet">{walletName ?? "—"}</DetailRow>
          <DetailRow label="Source">
            <Badge
              variant={
                transaction.source === "receipt" ? "default" : "secondary"
              }
              className="capitalize"
            >
              {transaction.source}
            </Badge>
          </DetailRow>
          <DetailRow label="Date">
            {formatFullDate(transaction.occurred_at, transaction.reporting_timezone)}
          </DetailRow>

          {transaction.receipt_id ? (
            <div className="py-2">
              <p className="text-muted-foreground mb-1.5 text-xs font-medium uppercase tracking-wider">
                Items
              </p>
              {loading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="text-muted-foreground size-4 animate-spin" />
                </div>
              ) : receipt && receipt.line_items.length > 0 ? (
                <LineItems
                  receipt={receipt}
                  currency={currency}
                  decimals={decimals}
                />
              ) : receipt ? (
                <p className="text-muted-foreground text-sm">No items</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="border-foreground/10 border-t p-4">
          {!income && envelopes && wallets ? (
            <div className="grid gap-2">
              <ConvertToDebtDialog
                transaction={transaction}
                envelopes={envelopes}
                wallets={wallets}
                decimals={decimals}
                currencyCode={currency}
              />
              <DeleteTransactionDialog
                transaction={transaction}
                trigger={
                  <Button variant="outline" className="w-full">
                    <Trash2 />
                    Delete transaction
                  </Button>
                }
              />
            </div>
          ) : (
            <DeleteTransactionDialog
              transaction={transaction}
              trigger={
                <Button variant="outline" className="w-full">
                  <Trash2 />
                  Delete transaction
                </Button>
              }
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}