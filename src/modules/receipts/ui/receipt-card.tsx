"use client"

import { CheckCircle2, Loader2, Trash2, TriangleAlert } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { discardReceipt } from "@/app/(app)/receipts/actions"
import { ReceiptApprovalForm } from "@/modules/receipts/ui/receipt-approval-form"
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
import { createClient } from "@/lib/supabase/client"
import type { Envelope, Receipt, Wallet } from "@/lib/supabase/types"

const MAX_VISIBLE_ITEMS = 10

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
      return <Badge className="bg-sun text-ink">Awaiting review</Badge>
    case "approved":
      return (
        <Badge className="gap-1 bg-mint text-ink">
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

function ReceiptThumbnails({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<string[]>([])

  useEffect(() => {
    if (!paths || paths.length === 0) return
    let cancelled = false
    async function sign() {
      const supabase = createClient()
      const signed: string[] = []
      for (const path of paths) {
        const { data } = await supabase.storage
          .from("receipts")
          .createSignedUrl(path, 120)
        if (data?.signedUrl) signed.push(data.signedUrl)
      }
      if (!cancelled) setUrls(signed)
    }
    sign()
    return () => { cancelled = true }
  }, [paths])

  if (urls.length === 0) return null

  return (
    <div className="flex gap-1.5 overflow-x-auto">
      {urls.map((url, i) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
          <img
            src={url}
            alt={`Page ${i + 1}`}
            className="size-14 flex-shrink-0 rounded-md border object-cover"
          />
        </a>
      ))}
    </div>
  )
}

export function ReceiptCard({
  receipt,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  zone,
  householdId,
}: {
  receipt: Receipt
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  zone: string
  householdId: string
}) {
  const router = useRouter()
  const isReview = receipt.status === "done"
  const visibleItems = receipt.line_items.slice(0, MAX_VISIBLE_ITEMS)
  const remaining = receipt.line_items.length - MAX_VISIBLE_ITEMS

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

        {receipt.storage_paths && receipt.storage_paths.length > 0 && (
          <ReceiptThumbnails paths={receipt.storage_paths} />
        )}

        {receipt.line_items.length > 0 && !isReview ? (
          <div className="grid gap-1 text-sm">
            {visibleItems.map((li, i) => (
              <div key={i} className="flex justify-between gap-2">
                <span className="text-muted-foreground truncate">
                  {li.description}
                </span>
                <span className="tabular-nums">
                  {formatMoney(li.amount_minor, currencyCode, decimals)}
                </span>
              </div>
            ))}
            {remaining > 0 ? (
              <Button
                variant="link"
                size="sm"
                className="text-muted-foreground h-auto p-0 text-sm"
                onClick={() =>
                  router.push(`/transactions?receipt_id=${receipt.id}`)
                }
              >
                See {remaining} more item{remaining !== 1 ? "s" : ""}
              </Button>
            ) : null}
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
            zone={zone}
            householdId={householdId}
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
