"use client"

import { HandCoins } from "lucide-react"

import { DebtDialog } from "@/modules/debts/ui/debt-dialog"
import { Button } from "@/components/ui/button"
import type { Envelope, Transaction, Wallet } from "@/lib/supabase/types"

export function ConvertToDebtDialog({
  transaction,
  envelopes,
  wallets,
  decimals,
  currencyCode,
}: {
  transaction: Transaction
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
}) {
  const merchant = transaction.merchant ?? transaction.note ?? "Transaction"

  const prefill = {
    name: merchant,
    creditor: transaction.merchant ?? "",
    total_amount_minor: transaction.amount_minor,
    remaining_minor: transaction.amount_minor,
    household_id: transaction.household_id,
    wallet_id: transaction.wallet_id,
    note: transaction.note,
    envelope_id: transaction.envelope_id,
  }

  return (
    <DebtDialog
      mode="create"
      prefill={prefill}
      decimals={decimals}
      currencyCode={currencyCode}
      envelopes={envelopes}
      wallets={wallets}
      householdId={transaction.household_id}
      trigger={
        <Button variant="outline" className="w-full">
          <HandCoins />
          Convert to debt
        </Button>
      }
    />
  )
}
