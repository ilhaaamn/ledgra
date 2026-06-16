"use client"

import { CheckCircle2, Loader2, Trash2, TriangleAlert } from "lucide-react"

import { discardReceipt } from "@/app/(app)/receipts/actions"
import { ReceiptApprovalForm } from "@/components/receipts/receipt-approval-form"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { formatMoney } from "@/lib/money"
import type { Envelope, Receipt, Wallet } from "@/lib/supabase/types"

function statusBadge(status: Receipt["status"]) {
  switch (status) {
    case "pending":
    case "processing":
      return (
        <Badge variant="secondary" className="gap-1">
          <Loader2 className="size-3 animate-spin" /> Processing
        </Badge>
      )
    case "done":
      return <Badge className="bg-amber-500">Review</Badge>
    case "approved":
      return (
        <Badge className="gap-1 bg-emerald-600">
          <CheckCircle2 className="size-3" /> Approved
        </Badge>
      )
    case "error":
      return (
        <Badge variant="destructive" className="gap-1">
          <TriangleAlert className="size-3" /> Failed
        </Badge>
      )
  }
}

export function ReceiptCard({
  receipt,
  envelopes,
  wallets,
  decimals,
  currencyCode,
}: {
  receipt: Receipt
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
}) {
  const isReview = receipt.status === "done"

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">
          {receipt.merchant ?? "Receipt"}
        </CardTitle>
        {statusBadge(receipt.status)}
      </CardHeader>
      <CardContent className="grid gap-4">
        {receipt.status === "error" ? (
          <p className="text-muted-foreground text-sm">
            {receipt.error ?? "Extraction failed."}
          </p>
        ) : null}

        {receipt.line_items.length > 0 && !isReview ? (
          <div className="grid gap-1 text-sm">
            {receipt.line_items.map((li, i) => (
              <div key={i} className="flex justify-between gap-2">
                <span className="text-muted-foreground truncate">
                  {li.description}
                </span>
                <span className="tabular-nums">
                  {formatMoney(li.amount_minor, currencyCode, decimals)}
                </span>
              </div>
            ))}
            {receipt.tax_minor ? (
              <div className="text-muted-foreground flex justify-between">
                <span>Tax</span>
                <span className="tabular-nums">
                  {formatMoney(receipt.tax_minor, currencyCode, decimals)}
                </span>
              </div>
            ) : null}
            <Separator className="my-1" />
          </div>
        ) : null}

        {isReview ? (
          <ReceiptApprovalForm
            receipt={receipt}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
          />
        ) : null}

        <form action={discardReceipt}>
          <input type="hidden" name="receipt_id" value={receipt.id} />
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
          >
            <Trash2 className="size-4" /> Discard
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
