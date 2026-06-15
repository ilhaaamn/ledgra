"use client"

import { CheckCircle2, Loader2, Trash2, TriangleAlert } from "lucide-react"

import {
  approveReceipt,
  discardReceipt,
} from "@/app/(app)/receipts/actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { formatMoney, fromMinor } from "@/lib/money"
import type { Envelope, Receipt } from "@/lib/supabase/types"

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
  decimals,
  currencyCode,
}: {
  receipt: Receipt
  envelopes: Envelope[]
  decimals: number
  currencyCode: string
}) {
  const totalDecimal =
    receipt.total_minor != null
      ? fromMinor(receipt.total_minor, decimals).toFixed(decimals)
      : ""
  const purchasedDate = receipt.purchased_at
    ? new Date(receipt.purchased_at).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10)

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

        {receipt.line_items.length > 0 ? (
          <div className="grid gap-1 text-sm">
            {receipt.line_items.slice(0, 6).map((li, i) => (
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
          <form action={approveReceipt} className="grid gap-3">
            <input type="hidden" name="receipt_id" value={receipt.id} />
            <div className="grid gap-2">
              <Label htmlFor={`merchant-${receipt.id}`}>Merchant</Label>
              <Input
                id={`merchant-${receipt.id}`}
                name="merchant"
                defaultValue={receipt.merchant ?? ""}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor={`amount-${receipt.id}`}>Total</Label>
                <Input
                  id={`amount-${receipt.id}`}
                  name="amount"
                  type="number"
                  step="any"
                  min="0"
                  defaultValue={totalDecimal}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`date-${receipt.id}`}>Date</Label>
                <Input
                  id={`date-${receipt.id}`}
                  name="occurred_at"
                  type="date"
                  defaultValue={purchasedDate}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`env-${receipt.id}`}>Envelope</Label>
              <Select
                name="envelope_id"
                defaultValue={receipt.suggested_envelope_id ?? "none"}
              >
                <SelectTrigger id={`env-${receipt.id}`}>
                  <SelectValue placeholder="Choose an envelope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Uncategorized</SelectItem>
                  {envelopes.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {receipt.suggested_envelope_id ? (
                <p className="text-muted-foreground text-xs">
                  Suggested by AI — change if needed.
                </p>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                Approve &amp; deduct
              </Button>
            </div>
          </form>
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
