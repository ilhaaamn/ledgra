"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import type { Ledger } from "@/modules/households/scope"
import { applyStarter } from "./apply-starter"
import { categoryKey, templates, type Draft } from "./starter"

export function StarterDialog({ ledger, account, names }: {
  ledger: Ledger; account: string; names: string[]
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft[]>([])
  const [message, setMessage] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()
  const existing = new Set(names.map(categoryKey))
  const fresh = draft.filter(row => !existing.has(categoryKey(row.name)))
  const code = ledger.currency_code

  function save() {
    const keys = draft.map(row => categoryKey(row.name))
    if (keys.some(key => key.length < 2) || new Set(keys).size !== keys.length)
      return setMessage("Use distinct names of at least two characters.")
    try {
      if (fresh.some(row => parseAmountToMinor(row.limit, decimalsFor(code)) <= 0)) throw new Error()
    } catch {
      return setMessage(`Enter positive limits with up to ${decimalsFor(code)} decimal places.`)
    }
    start(async () => {
      try {
        const added = await applyStarter(account, ledger.id, code, fresh)
        toast.success(added ? `Added ${added} of ${fresh.length}. Existing limits kept.` : "Already added. Existing limits kept.")
        setOpen(false)
      } catch {
        setMessage("Could not confirm the save. Check Envelopes for saved, archived or renamed categories before retrying.")
      }
      router.refresh()
    })
  }

  return <>
    <Button variant="outline" onClick={() => { setDraft([]); setMessage(""); setOpen(true) }}>Starter budgets</Button>
    <Dialog open={open} onOpenChange={value => { if (!pending) setOpen(value) }}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Starter budgets</DialogTitle>
          <DialogDescription className="break-words">{ledger.name} · {code}. Choose spending categories and set monthly limits. No money moves.</DialogDescription>
        </DialogHeader>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(templates).map(([title, categories]) =>
              <Button key={title} variant="outline" className="h-auto whitespace-normal" onClick={() => {
                setMessage("")
                setDraft(categories.map(name => ({ name, limit: "" })))
              }}>{title}</Button>)}
          </div>
          {draft.length > 0 && <div className="space-y-3">
            <p className="text-sm font-medium">Category · Monthly limit ({code})</p>
            {draft.map((row, i) => {
              const skip = existing.has(categoryKey(row.name))
              const edit = (patch: Partial<Draft>) => {
                setMessage("")
                setDraft(draft.map((item, j) => i === j ? { ...item, ...patch } : item))
              }
              return <div key={i} className="grid grid-cols-[minmax(0,1fr)_30%_auto] items-center gap-2">
                <Input aria-label={`Category ${i+1}`} maxLength={80} value={row.name} onChange={e => edit({ name: e.target.value })} />
                {skip ? <span className="text-xs">Existing · skip</span> :
                  <Input aria-label={`Limit ${i+1}`} inputMode="decimal" value={row.limit} onChange={e => edit({ limit: e.target.value })} />}
                <Button variant="ghost" aria-label={`Remove ${row.name}`} onClick={() => setDraft(draft.filter(item => item !== row))}>×</Button>
              </div>
            })}
            <Button className="w-full" disabled={!fresh.length} onClick={save}>
              {pending ? "Saving…" : fresh.length ? `Save ${fresh.length} new categories` : "All categories already exist"}
            </Button>
          </div>}
          {message && <p role="alert" className="text-sm">{message}</p>}
          <Button variant="ghost" onClick={() => setOpen(false)}>{draft.length ? "Cancel" : "Start from scratch"}</Button>
        </fieldset>
      </DialogContent>
    </Dialog>
  </>
}
