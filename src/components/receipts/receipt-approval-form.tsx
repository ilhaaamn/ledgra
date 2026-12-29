"use client"

import { localDay } from "@/lib/dates"
import { useMemo, useState, useTransition } from "react"
import { Plus, X } from "lucide-react"
import { toast } from "sonner"

import { approveReceipt } from "@/app/(app)/receipts/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatMoney, decimalAmount, parseAmountToMinor } from "@/lib/money"
import type {
  Envelope,
  Receipt,
  ReceiptLineItem,
  Wallet,
} from "@/lib/supabase/types"

const NO_ENVELOPE = "none"
const NO_WALLET = "none"

type Split = { id: string; walletId: string; amount: string }
type ItemCategory = { envelopeId: string }

function previewMinor(input: string, decimals: number) {
  try {
    return parseAmountToMinor(input, decimals)
  } catch {
    return 0
  }
}

let splitSeq = 0
function newSplit(walletId = NO_WALLET, amount = ""): Split {
  splitSeq += 1
  return { id: `split-${splitSeq}`, walletId, amount }
}

export function ReceiptApprovalForm({
  householdId,
  receipt,
  envelopes,
  wallets,
  decimals,
  currencyCode,
  zone,
}: {
  householdId: string
  receipt: Receipt
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
  zone: string
}) {
  const totalDecimal =
    receipt.total_minor != null
      ? decimalAmount(receipt.total_minor, decimals)
      : ""
  const purchasedDate = receipt.purchased_at
    ? localDay(zone, new Date(receipt.purchased_at))
    : localDay(zone)

  const [pending, startTransition] = useTransition()
  const [merchant, setMerchant] = useState(receipt.merchant ?? "")
  const [amount, setAmount] = useState(totalDecimal)
  const [occurredAt, setOccurredAt] = useState(purchasedDate)
  const suggested = envelopes.find(e => e.id === receipt.suggested_envelope_id)?.id ?? NO_ENVELOPE
  const [envelopeId, setEnvelopeId] = useState(
    suggested,
  )
  const [itemCategories, setItemCategories] = useState<ItemCategory[]>(() =>
    receipt.line_items.map((li) => ({
      envelopeId: envelopes.find(e => e.id === li.envelope_id)?.id ?? suggested,
    })),
  )
  const [splits, setSplits] = useState<Split[]>([newSplit()])

  const step = (10 ** -decimals).toFixed(decimals)

  const totalMinor = useMemo(
    () => (amount ? previewMinor(amount, decimals) : 0),
    [amount, decimals],
  )

  const usesSplit = splits.some((s) => s.walletId !== NO_WALLET)
  const assignedMinor = useMemo(
    () =>
      splits.reduce(
        (sum, s) =>
          s.walletId !== NO_WALLET
            ? sum + previewMinor(s.amount, decimals)
            : sum,
        0,
      ),
    [splits, decimals],
  )
  const remainingMinor = totalMinor - assignedMinor
  const splitMismatch = usesSplit && remainingMinor !== 0

  const envelopeName = (id: string) =>
    id === NO_ENVELOPE
      ? "Uncategorized"
      : (envelopes.find((e) => e.id === id)?.name ?? "Uncategorized")

  const categoryGroups = useMemo(() => {
    const groups = new Map<string, number>()
    receipt.line_items.forEach((li, i) => {
      const id = itemCategories[i]?.envelopeId ?? NO_ENVELOPE
      groups.set(id, (groups.get(id) ?? 0) + li.amount_minor)
    })
    return [...groups.entries()].map(([id, amountMinor]) => ({
      envelopeId: id,
      amountMinor,
    }))
  }, [receipt.line_items, itemCategories])

  function setItemCategory(index: number, envId: string) {
    setItemCategories((prev) =>
      prev.map((c, i) => (i === index ? { envelopeId: envId } : c)),
    )
  }

  function updateSplit(id: string, patch: Partial<Split>) {
    setSplits((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    )
  }

  function addSplit() {
    setSplits((prev) => [...prev, newSplit()])
  }

  function removeSplit(id: string) {
    setSplits((prev) =>
      prev.length === 1 ? [newSplit()] : prev.filter((s) => s.id !== id),
    )
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (splitMismatch) {
      toast.error("Wallet amounts must add up to the total")
      return
    }

    const fd = new FormData()
    fd.set("currency_code", currencyCode)
    fd.set("receipt_id", receipt.id)
    fd.set("merchant", merchant)
    fd.set("amount", amount)
    fd.set("occurred_at", occurredAt)
    fd.set("envelope_id", envelopeId === NO_ENVELOPE ? "" : envelopeId)

    const categories = categoryGroups
      .filter((g) => g.envelopeId !== NO_ENVELOPE)
      .map((g) => ({
        envelope_id: g.envelopeId,
        amount_minor: g.amountMinor,
      }))
    fd.set("item_categories", JSON.stringify(categories))

    const allocations = splits
      .filter((s) => s.walletId !== NO_WALLET)
      .map((s) => ({
        wallet_id: s.walletId,
        amount: s.amount,
      }))
    fd.set("wallet_splits", JSON.stringify(allocations))

    startTransition(async () => {
      try {
        const { error } = await approveReceipt(householdId, fd)
        if (error) return void toast.error(error)
        toast.success("Receipt approved")
      } catch {
        toast.error("Approval unconfirmed. Check Receipts and Activity before retrying.")
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor={`merchant-${receipt.id}`}>Merchant</Label>
        <Input
          id={`merchant-${receipt.id}`}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor={`amount-${receipt.id}`}>Total</Label>
          <Input
            id={`amount-${receipt.id}`}
            type="number"
            step="any"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`date-${receipt.id}`}>Date</Label>
          <Input
            id={`date-${receipt.id}`}
            type="date"
            required
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`env-${receipt.id}`}>Envelope</Label>
        <Select value={envelopeId} onValueChange={setEnvelopeId}>
          <SelectTrigger id={`env-${receipt.id}`}>
            <SelectValue placeholder="Choose an envelope" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ENVELOPE}>Uncategorized</SelectItem>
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

      {receipt.line_items.length > 0 ? (
        <div className="grid gap-2">
          <Label>Items &amp; categories</Label>
          <p className="text-muted-foreground text-xs">
            AI suggested a category per item. Verify or change any below.
          </p>
          <div className="max-h-72 overflow-y-auto rounded-md border p-2 grid gap-2">
            {receipt.line_items.map((li, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{li.description}</p>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    {formatMoney(li.amount_minor, currencyCode, decimals)}
                  </p>
                </div>
                <Select
                  value={itemCategories[i]?.envelopeId ?? NO_ENVELOPE}
                  onValueChange={(v) => setItemCategory(i, v)}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_ENVELOPE}>Uncategorized</SelectItem>
                    {envelopes.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          {categoryGroups.length > 1 ? (
            <div className="text-muted-foreground grid gap-1 text-xs">
              {categoryGroups.map((g) => (
                <div key={g.envelopeId} className="flex justify-between">
                  <span>{envelopeName(g.envelopeId)}</span>
                  <span className="tabular-nums">
                    {formatMoney(g.amountMinor, currencyCode, decimals)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <Label>Wallets</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={addSplit}
          >
            <Plus className="size-4" /> Add wallet
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          Pay from one or more wallets. Each wallet becomes its own
          transaction. Leave amounts blank to skip wallet tracking.
        </p>
        <div className="grid gap-2">
          {splits.map((s) => (
            <div key={s.id} className="flex items-end gap-2">
              <div className="grid flex-1 gap-1">
                <Select
                  value={s.walletId}
                  onValueChange={(v) => updateSplit(s.id, { walletId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a wallet" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_WALLET}>No wallet</SelectItem>
                    {wallets.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid w-28 gap-1">
                <Input
                  type="number"
                  step={step}
                  min="0"
                  inputMode="decimal"
                  placeholder="Amount"
                  value={s.amount}
                  disabled={s.walletId === NO_WALLET}
                  onChange={(e) =>
                    updateSplit(s.id, { amount: e.target.value })
                  }
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                onClick={() => removeSplit(s.id)}
                aria-label="Remove wallet"
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
        </div>
        {usesSplit ? (
          <p
            className={
              splitMismatch
                ? "text-destructive text-xs"
                : "text-muted-foreground text-xs"
            }
          >
            {splitMismatch
              ? `${formatMoney(Math.abs(remainingMinor), currencyCode, decimals)} ${
                  remainingMinor > 0 ? "unassigned" : "over total"
                }`
              : "Splits add up to the total."}
          </p>
        ) : null}
      </div>

      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={pending}>
          {pending ? "Approving…" : "Approve & deduct"}
        </Button>
      </div>
    </form>
  )
}
