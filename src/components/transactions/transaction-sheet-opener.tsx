"use client"

import { useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"

import { TransactionDetailSheet } from "@/components/transactions/transaction-detail-sheet"
import type { Envelope, Transaction, Wallet } from "@/lib/supabase/types"

export function TransactionSheetOpener({
  transactions,
  envelopeMap,
  walletMap,
  currencyCode,
  decimals,
  envelopes,
  wallets,
}: {
  transactions: Transaction[]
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
  const receiptId = searchParams.get("receipt_id")

  const transaction = receiptId
    ? transactions.find((t) => t.receipt_id === receiptId) ?? null
    : null

  const handleClose = useCallback(() => {
    router.replace(pathname)
  }, [router, pathname])

  if (!transaction) return null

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