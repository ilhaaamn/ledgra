"use client"

import { householdLabel } from "@/modules/households/view-label"
import { MoneyHelp } from "@/components/money-help"
import { StarterDialog } from "@/modules/budgeting/starter-dialog"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { z } from "zod"
import { joinHousehold } from "@/app/(app)/households/actions"
import { createWallet } from "@/app/(app)/wallets/actions"
import { createEnvelope } from "@/app/(app)/envelopes/actions"
import { ProfileForm } from "@/components/settings/profile-form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { decimalsFor, parseAmountToMinor } from "@/lib/money"
import type { Envelope, Profile, Wallet } from "@/lib/supabase/types"
import { canUseWallet } from "@/lib/wallet-access"
import type { Ledger } from "@/modules/households/scope"
import { submitHousehold } from "@/modules/households/ui/submit-household"
import { TransactionDialog } from "@/modules/ledger/ui/transaction-dialog"
import { initial, reconcile, steps, type Progress } from "./progress"
import { useProgress } from "./use-progress"

type Props = {
  profile: Profile
  households: Ledger[]
  scope?: string
  wallets: Wallet[]
  envelopes: Envelope[]
}

export function Setup({ profile, households, scope, wallets, envelopes }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState("")
  const { ready, unavailable, progress, save } = useProgress(profile.id)
  if (!ready) return <p>Loading setup…</p>
  const eligible = households.filter(h => scope === undefined || h.id === scope)
  const current = reconcile(progress.status === "complete" ? initial : progress, eligible.map(h => h.id))
  const { step, household } = current
  const ledger = eligible.find(h => h.id === household)
  const origin = scope && eligible.length ? "/dashboard?household=" + encodeURIComponent(scope) : "/dashboard"
  const dashboard = ledger ? "/" + ledger.id + "/dashboard" : origin
  const optional = step === "Wallet" || step === "Envelopes" || step === "Expense"
  const index = steps.indexOf(step)

  function move(next: Progress) {
    setMessage("")
    save({ ...next, status: "active" })
  }
  function advance(skip = false) {
    const skipped = current.skipped.filter(item => item !== step)
    if (skip && optional) skipped.push(step)
    move({ ...current, skipped, step: steps[index + 1] })
  }
  function choose(id: string) {
    move({ ...initial, household: id, step: "Wallet" })
  }

  function run(task: () => Promise<void>) {
    setMessage("")
    start(async () => {
      try {
        await task()
      } catch {
        setMessage("Save unconfirmed. Refresh and check your records before retrying.")
      }
      router.refresh()
    })
  }

  function submitHouseholdStep(data: FormData) {
    const name = String(data.get("name") ?? "").trim()
    const code = String(data.get("code") ?? "").trim()
    run(async () => {
      const result = code ? await joinHousehold(code, profile.id) : await submitHousehold(profile.id, name, {
        currency: profile.default_currency, zone: profile.timezone,
      })
      if ("error" in result) return setMessage(result.error)
      if (result.householdId) choose(result.householdId)
    })
  }

  function submitResource(data: FormData) {
    if (!ledger) return
    const code = ledger.currency_code
    const wallet = step === "Wallet"
    data.set("currency_code", code)
    try {
      const amount = parseAmountToMinor(String(data.get(wallet ? "balance" : "monthlyLimit")), decimalsFor(code))
      if (!wallet && amount <= 0) throw new Error()
    } catch {
      setMessage("Check the amount and decimal places for " + code + ". Envelope limits must be positive.")
      return
    }
    run(async () => {
      if (wallet) {
        const key = "ledgra:setup-wallet:v1:" + profile.id
        await navigator.locks.request(key, { ifAvailable: true }, async lock => {
          if (!lock) throw new Error()
          const id = z.uuid().parse(localStorage.getItem(key) ?? crypto.randomUUID())
          localStorage.setItem(key, id)
          if (localStorage.getItem(key) !== id) throw new Error()
          const result = await createWallet(data, { id, household: ledger.id, account: profile.id })
          if (result === "other-currency") {
            setMessage("Your previous wallet was saved in another currency. No new wallet was added. Review the details and submit again to create a separate wallet.")
          } else if (result === "existing") {
            setMessage("Previous wallet confirmed. Review it below before continuing.")
          } else {
            advance()
          }
          localStorage.removeItem(key)
        })
      } else {
        await createEnvelope(ledger.id, data, profile.id)
        advance()
      }
    })
  }

  const resources = ledger && step === "Wallet"
    ? wallets.filter(w => canUseWallet(w, ledger.id, ledger.currency_code))
    : envelopes.filter(e => e.household_id === household)
  return (
    <section className="mx-auto grid w-full max-w-xl gap-4">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Guided setup</h1>
        <p className="text-sm text-muted-foreground">Progress stays in this browser. Reopen setup from Settings.</p>
      </header>
      <MoneyHelp />
      {unavailable && <p role="alert">Browser storage unavailable. Progress may be lost and creation is disabled.</p>}
      <ol className="flex flex-wrap gap-2 text-xs">
        {steps.map((label, i) => <li key={label} aria-current={i === index ? "step" : undefined}
          className={i === index ? "rounded bg-brand px-2 py-1 font-bold text-brand-foreground" : "py-1"}>
          {i + 1}. {label}{current.skipped.some(item => item === label) && " · skipped"}
        </li>)}
      </ol>
      <div className="flex flex-wrap justify-between gap-2">
        {index > 0 && <Button disabled={pending} variant="outline" onClick={() =>
          move(index === 1 ? initial : { ...initial, step: "Household" })}>
          {index === 1 ? "Review preferences" : "Choose household again"}
        </Button>}
        <Button disabled={pending} variant="ghost" onClick={() => {
          save({ ...current, status: "dismissed" })
          router.push(scope ? origin : dashboard)
        }}>Dismiss setup</Button>
      </div>
      <fieldset disabled={pending} className="grid min-w-0 gap-4 rounded-2xl border-2 bg-card p-5 shadow-press">
        <h2 aria-live="polite" className="text-xl font-bold">{step}</h2>
        {ledger && <p className="break-words text-sm">{householdLabel(ledger, households)} · {ledger.currency_code} · {ledger.reporting_timezone}</p>}
        {step === "Preferences" && <>
          <p>Your defaults are {profile.default_currency} and {profile.timezone}. New households use these settings. Existing households keep their currency and reporting timezone.</p>
          <details><summary className="mb-3 cursor-pointer font-semibold">Edit profile defaults</summary>
            <ProfileForm profile={profile} />
          </details>
          <Button onClick={() => advance()}>Continue to households</Button>
        </>}
        {step === "Household" && <>
          <p>Choose where to record spending. Signup already creates a personal household.</p>
          {eligible.map(h => <Button key={h.id} variant="outline" className="h-auto whitespace-normal break-all"
            onClick={() => choose(h.id)}>
            Use {h.name} · {h.currency_code} · {h.reporting_timezone}
            {eligible.filter(other => other.name === h.name).length > 1 &&
              (" · " + (h.created_by === profile.id ? "Created by you" : "Joined") + " · " + h.id.slice(0, 8))}
          </Button>)}
          {scope !== undefined ? <Link href="/setup" className="underline">Show all households and invitations</Link> : <>
            <form className="grid gap-2" onSubmit={e => { e.preventDefault(); submitHouseholdStep(new FormData(e.currentTarget)) }}>
              <label>Invitation code<Input name="code" required autoComplete="off" /></label>
              <Button variant="outline">Join household</Button>
            </form>
            <details><summary className="cursor-pointer font-semibold">Create another household</summary>
              <form className="mt-3 grid gap-2" onSubmit={e => { e.preventDefault(); submitHouseholdStep(new FormData(e.currentTarget)) }}>
                <label>Household name<Input name="name" required minLength={2} /></label>
                <Button className="h-auto whitespace-normal" disabled={unavailable}>Create household · {profile.default_currency} · {profile.timezone}</Button>
              </form>
            </details>
          </>}
          <Button variant="ghost" onClick={() => move({ ...initial, step: "Dashboard" })}>Continue without a household</Button>
        </>}
        {ledger && (step === "Wallet" || step === "Envelopes") && <>
          <p>{step === "Wallet" ? "Wallets hold money. New cash wallets are private." : "A monthly spending limit does not move money."} Choose existing items when you record the expense.</p>
          {step === "Envelopes" && <StarterDialog key={ledger.id} ledger={ledger} account={profile.id} names={resources.map(e => e.name)} />}
          {resources.length > 0 && <ul className="list-inside list-disc">{resources.map(r => <li key={r.id}>{r.name}</li>)}</ul>}
          {resources.length > 0 && <Button onClick={() => advance()}>Use existing {step === "Wallet" ? "wallet" : "envelopes"}</Button>}
          {step === "Wallet" && ledger.currency_code !== profile.default_currency
            ? <p>New wallets use your profile currency. Review defaults in <Link className="underline" href="/settings">Settings</Link> or skip.</p>
            : <form key={step} className="grid gap-3" onSubmit={e => { e.preventDefault(); submitResource(new FormData(e.currentTarget)) }}>
              <label>{step === "Wallet" ? "Cash wallet name" : "Envelope name"}<Input name="name" required minLength={2} /></label>
              <label>{step === "Wallet" ? "Opening balance" : "Monthly limit"} ({ledger.currency_code})
                <Input name={step === "Wallet" ? "balance" : "monthlyLimit"} required inputMode="decimal" />
              </label>
              <Button disabled={unavailable}>{step === "Wallet" ? "Add cash wallet" : "Add spending envelope"}</Button>
            </form>}
        </>}
        {ledger && step === "Expense" && <>
          <p>This saves a real expense. Choose a wallet and envelope in the form, or leave them empty.</p>
          <TransactionDialog key={ledger.id} householdId={ledger.id} households={[ledger]}
            wallets={wallets} envelopes={envelopes} decimals={decimalsFor(ledger.currency_code)}
            currencyCode={ledger.currency_code} setup={{ account: profile.id, onExpenseSaved: () => advance() }}
            trigger={<Button>Record expense</Button>} />
          <Link className="text-sm underline" href={"/" + ledger.id + "/transactions"}>Unsure a save went through? Check Activity first.</Link>
        </>}
        {optional && <Button variant="ghost" onClick={() => advance(true)}>Skip this step</Button>}
        {step === "Dashboard" && <Button onClick={() => {
          save({ ...current, status: "complete" })
          router.push(dashboard)
        }}>Open dashboard</Button>}
        {message && <p role="alert">{message}</p>}
        {pending && <p role="status">Checking your records…</p>}
      </fieldset>
    </section>
  )
}
