"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Archive, HandCoins, Pencil, Trash2 } from "lucide-react"

import { archiveDebt } from "@/app/(app)/debts/actions"
import { DeleteDebtDialog } from "@/components/debts/delete-debt-dialog"
import { DebtDialog } from "@/components/debts/debt-dialog"
import { RecordPaymentDialog } from "@/components/debts/record-payment-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { formatMoney } from "@/lib/money"
import type { Debt, Envelope, Wallet } from "@/lib/supabase/types"
import { cn } from "@/lib/utils"

const KIND_META: Record<
  Debt["kind"],
  { label: string; description: string }
> = {
  installment: { label: "Installment", description: "installment plan" },
  flexi: { label: "Flexi", description: "flexi payment" },
  personal: { label: "Personal", description: "personal debt" },
}

export function DebtCard({
  debt,
  code,
  decimals,
  zone,
  householdId,
  envelopes,
  wallets,
}: {
  debt: Debt
  code: string
  decimals: number
  zone: string
  householdId: string
  envelopes: Envelope[]
  wallets: Wallet[]
}) {
  const canManage = !debt.wallet_id || wallets.some(w => w.id === debt.wallet_id)
  const meta = KIND_META[debt.kind]
  const progress =
    debt.total_amount_minor > 0
      ? Math.min(
          100,
          Math.round(
            ((debt.total_amount_minor - debt.remaining_minor) /
              debt.total_amount_minor) *
              100,
          ),
        )
      : 0

  const isPaidOff = debt.remaining_minor <= 0

  const [archiving, startArchive] = useTransition()

  function handleArchive() {
    startArchive(async () => {
      try {
        await archiveDebt(householdId, debt.id)
        toast.success("Debt archived")
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not archive debt")
      }
    })
  }

  return (
    <Card className={cn(isPaidOff && "opacity-60")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="bg-lilac text-ink border-2 flex size-7 shrink-0 items-center justify-center rounded-lg">
            <HandCoins className="size-4" />
          </span>
          <span className="truncate">{debt.name}</span>
          <Badge variant="secondary" className="shrink-0">
            {meta.label}
          </Badge>
          {isPaidOff ? (
            <Badge variant="outline" className="shrink-0 text-xs font-normal">
              Paid off
            </Badge>
          ) : null}
          {debt.creditor ? (
            <span className="text-muted-foreground hidden truncate text-xs sm:inline">
              {debt.creditor}
            </span>
          ) : null}
        </CardTitle>
        {canManage && <CardAction>
          <div className="flex gap-0.5">
            <DebtDialog
              mode="edit"
              debt={debt}
              decimals={decimals}
              currencyCode={code}
              envelopes={envelopes}
              wallets={wallets}
              householdId={householdId}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Pencil />
                  <span className="sr-only">Edit</span>
                </Button>
              }
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleArchive}
              disabled={archiving}
            >
              <Archive />
              <span className="sr-only">Archive</span>
            </Button>
            {!debt.has_payments && <DeleteDebtDialog
              debt={debt}
              householdId={householdId}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Trash2 />
                  <span className="sr-only">Delete</span>
                </Button>
              }
            />}
          </div>
        </CardAction>}
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "text-sm font-medium tabular-nums",
              !isPaidOff && "text-destructive",
            )}
          >
            {formatMoney(debt.remaining_minor, code, decimals)}
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">
            of {formatMoney(debt.total_amount_minor, code, decimals)}
          </span>
        </div>
        <Progress
          value={progress}
          className={cn(
            !isPaidOff && progress > 0 && "[&>div]:bg-chart-3",
          )}
        />

        <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
          <span>
            {debt.kind === "installment" && debt.installment_count
              ? `${debt.installments_paid}/${debt.installment_count} paid`
              : null}
            {debt.kind === "flexi" && debt.minimum_payment_minor
              ? `Min. ${formatMoney(debt.minimum_payment_minor, code, decimals)}/mo`
              : null}
          </span>
          {debt.creditor ? (
            <span className="sm:hidden">{debt.creditor}</span>
          ) : null}
          {debt.interest_rate ? (
            <span>{debt.interest_rate}% APR</span>
          ) : null}
        </div>

        {!canManage ? (
          <p className="text-muted-foreground text-sm">Wallet access required to manage this debt.</p>
        ) : !isPaidOff ? (
          <RecordPaymentDialog
            zone={zone}
            debt={debt}
            code={code}
            decimals={decimals}
            householdId={householdId}
            wallets={wallets}
            trigger={
              <Button variant="secondary" size="sm" className="w-full">
                <HandCoins />
                Record payment
              </Button>
            }
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
