"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowRightLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { decimalsFor, formatMoney } from "@/lib/money"
import type { WalletTransfer } from "@/lib/supabase/types"
import { postTransfer, reverseTransfer } from "@/modules/ledger/transfers"

type Option = { id: string; name: string; currency: string }

export function Transfers({ account, enabled, history, wallets }: {
  account: string
  enabled: boolean
  history: WalletTransfer[]
  wallets: Option[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [source, setSource] = useState("")
  const [message, setMessage] = useState("")
  const [confirming, setConfirming] = useState("")
  const from = wallets.find(w => w.id === source)
  function name(id: string) {
    const wallet = wallets.find(w => w.id === id)
    if (!wallet) return "Removed wallet"
    const duplicate = wallets.some(w => w.id !== id && w.currency === wallet.currency && w.name === wallet.name)
    return duplicate ? wallet.name + " · " + id.slice(-8) : wallet.name
  }
  const choices = wallets.filter(w => wallets.some(other => other.id !== w.id && other.currency === w.currency))
  const storageKey = "wallet-transfer:" + account

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!from || pending) return
    const form = event.currentTarget
    const values = new FormData(form)
    const to = String(values.get("destination"))
    const amount = String(values.get("amount"))
    setMessage("")
    start(async () => {
      try {
        // Keep only the request ID across reloads and lost replies. Never
        // silently mint another ID for an unacknowledged submission.
        const key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID()
        if (history.some(t => t.request_id === key)) {
          sessionStorage.removeItem(storageKey)
          setMessage("The previous request is in history. Review it before submitting a new transfer.")
          return
        }
        sessionStorage.setItem(storageKey, key)
        const result = await postTransfer(account, key, from.id, to, from.currency, amount)
        if (result.error) return setMessage(result.error)
        sessionStorage.removeItem(storageKey)
        router.refresh()
        form.reset()
        setSource("")
        setMessage(result.status === "reversed" ? "Already reversed." : "Transfer recorded.")
      } catch {
        setMessage("Transfer unconfirmed. Check history or retry in this tab.")
      }
    })
  }

  function reverse(id: string) {
    setMessage("")
    start(async () => {
      try {
        if (await reverseTransfer(account, id)) {
          router.refresh()
          setConfirming("")
          setMessage("Transfer reversed.")
          return
        }
      } catch {
        // The server may already have committed. The same request is safe to retry.
      }
      setMessage("Reversal unconfirmed. Check history or retry.")
    })
  }

  return (
    <details className="rounded-xl border-2 bg-card p-4 shadow-block">
      <summary className="cursor-pointer font-bold">
        <ArrowRightLeft className="mx-2 inline size-4" /> Wallet transfers
      </summary>
      <p className="my-3 text-sm text-muted-foreground">
        Record money moved between your own bank and cash wallets in the same currency.
        This changes balances only. It does not send money or count as income or spending.
      </p>
      {!enabled ? <p>New transfers are paused.</p> : !choices.length ? (
        <p>Add two bank or cash wallets in the same currency to record a transfer.</p>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={pending} className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
            <label className="grid min-w-0 gap-1">From
              <select required className="h-10 min-w-0 rounded-lg border bg-background px-2"
                value={source} onChange={e => setSource(e.target.value)}>
                <option value="">Choose wallet</option>
                {choices.map(w => <option key={w.id} value={w.id}>{name(w.id)} ({w.currency})</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1">To
              <select required disabled={!from} key={source} name="destination" defaultValue=""
                className="h-10 min-w-0 rounded-lg border bg-background px-2">
                <option value="">Choose wallet</option>
                {choices.filter(w => w.id !== source && w.currency === from?.currency)
                  .map(w => <option key={w.id} value={w.id}>{name(w.id)} ({w.currency})</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1">Amount {from?.currency}
              <Input key={source} name="amount" required inputMode="decimal"
                placeholder={from ? (0).toFixed(decimalsFor(from.currency)) : "0"} />
            </label>
            <Button className="self-end" disabled={!from} type="submit">Record transfer</Button>
          </fieldset>
        </form>
      )}
      <p role="status" className="mt-2 text-sm">{message}</p>
      {history.length > 0 && <h2 className="mt-4 font-bold">Transfer history</h2>}
      <ul className="max-h-80 divide-y overflow-auto">
        {history.map(t => (
          <li key={t.request_id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div className="min-w-0 break-words">
              <strong>{formatMoney(t.amount_minor, t.currency_code)}</strong>{" "}
              {name(t.source_id)} → {name(t.destination_id)}
              <p className="text-xs text-muted-foreground">{new Date(t.posted_at).toISOString().slice(0, 19).replace("T", " ")} UTC</p>
            </div>
            {t.reversed_at ? <span>Reversed</span> : confirming === t.request_id ? (
              <div className="flex flex-wrap gap-2">
                <Button disabled={pending} size="sm" variant="outline" onClick={() => setConfirming("")}>Cancel</Button>
                <Button disabled={pending} size="sm" onClick={() => reverse(t.request_id)}>Confirm reversal</Button>
              </div>
            ) : (
              <Button disabled={pending} size="sm" variant="outline" onClick={() => setConfirming(t.request_id)}>Reverse</Button>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}
