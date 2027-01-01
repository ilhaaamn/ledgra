"use client"

import { useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"

import { TransactionDetailSheet } from "@/modules/ledger/ui/transaction-detail-sheet"
import type { Envelope, Transaction, Wallet } from "@/lib/supabase/types"

export function TransactionSheetOpener({
  transaction,
  envelopeMap,
  walletMap,
  currencyCode,
  decimals,
  envelopes,
  wallets,
}: {
  transaction: Transaction
  envelopeMap: Map<string, string>
  walletMap: Map<string, string | null>
  currencyCode: string
  decimals: number
  envelopes?: Envelope[]
  wallets?: Wallet[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const handleClose = useCallback(() => {
    const params = new URLSearchParams(searchParams)
    params.delete("transaction_id")
    params.delete("receipt_id")
    router.replace(pathname + (params.size ? "?" + params : ""), { scroll: false })
  }, [router, pathname, searchParams])

  const envelopeName = transaction.envelope_id
    ? envelopeMap.get(transaction.envelope_id) ?? "Uncategorized"
    : "Uncategorized"
  const walletName = transaction.wallet_id
    ? walletMap.get(transaction.wallet_id) ?? null
    : null

  return (
    <TransactionDetailSheet
      transaction={transaction}
      envelopeName={envelopeName}
      walletName={walletName}
      envelopes={envelopes}
      wallets={wallets}
      currency={currencyCode}
      decimals={decimals}
      trigger={<span />}
      defaultOpen={true}
      onSheetClose={handleClose}
    />
  )
}