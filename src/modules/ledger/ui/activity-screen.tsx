import Form from "next/form"
import { decimalsFor } from "@/lib/money"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { ActivityFilters } from "@/modules/ledger/ui/activity-filters"
import { TransactionDialogButton } from "@/modules/ledger/ui/transaction-dialog"
import { TransactionSheetOpener } from "@/modules/ledger/ui/transaction-sheet-opener"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getHousehold, getHouseholdMembersWithProfiles, getHouseholds } from "@/modules/households/queries"
import { type FinancialScope, soleLedger } from "@/modules/households/scope"
import { activityReferences, searchActivity, type ActivityParams } from "@/modules/ledger/activity"
import { getWallets } from "@/modules/wallets/queries"

export async function ActivityScreen({ scope, params }: { scope: FinancialScope; params: ActivityParams }) {
  const [result, history, envelopes, wallets, households, household] =
    await Promise.all([
      searchActivity(scope, params),
      activityReferences(scope),
      getEnvelopes(scope),
      getWallets(),
      getHouseholds(),
      scope.kind === "household" ? getHousehold(scope.householdId) : null,
    ])

  if (scope.kind === "household" && !household) return null
  if (scope.kind === "all" && !households.length) return <p>No household activity yet.</p>

  const path = household ? `/${household.id}/transactions` : "/transactions"
  if (!result) return <p role="alert">Invalid search or page. <Link className="underline" href={path}>Reset Activity</Link></p>
  const { transactions, filters, first, next, linked } = result
  const groups = await Promise.all((household ? [household] : households)
    .map(h => getHouseholdMembersWithProfiles(h.id)))
  const members = [...new Map(groups.flat().map(m => [m.user_id, m])).values()]
  const options = [
    ...(!household ? [{ name: "household" as const, label: "Households", items: households }] : []),
    { name: "member", label: "Members", items: members.map(m => ({ id: m.user_id, name: m.display_name ?? m.user_id })) },
    { name: "type", label: "Types", items: [{ id: "income", name: "Income" }, { id: "expense", name: "Expense" }] },
    { name: "envelope", label: "Envelopes", items: history.envelopes },
    { name: "wallet", label: "Wallets", items: history.wallets },
  ] as const

  const defaultHouseholdId = scope.kind === "household"
    ? scope.householdId
    : soleLedger(households)?.id ?? ""

  const envelopeMap = new Map(history.envelopes.map((e) => [e.id, e.name]))
  const walletMap = new Map(history.wallets.map((w) => [w.id, w.name]))
  const householdMap = new Map(households.map((h) => [h.id, h.name]))
  const memberMap = new Map(members.map((m) => [m.user_id, m.display_name ?? "Unknown"]))
  const currencyCode = households.find(h => h.id === defaultHouseholdId)?.currency_code ?? ""
  const decimals = decimalsFor(currencyCode)

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      {linked ? (
        <TransactionSheetOpener
          key={linked.id}
          transaction={linked}
          envelopeMap={envelopeMap}
          walletMap={walletMap}
          envelopes={envelopes}
          wallets={wallets}
          currencyCode={currencyCode}
          decimals={decimals}
        />
      ) : (filters.transaction_id || filters.receipt_id) && <p role="status">Transaction unavailable.</p>}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            {household ? `${household.name} — Activity` : "Activity"}
          </h1>
          <p className="text-muted-foreground text-sm">
            {household ? `Transaction history for ${household.name}.` : "Transaction history across your households."}
          </p>
        </div>
        <div className="hidden md:block">
          <TransactionDialogButton
            key={defaultHouseholdId}
            householdId={defaultHouseholdId}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
          />
        </div>
      </div>

      <Form key={first} action={path} autoComplete="off" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Input name="q" aria-label="Search transactions" placeholder="Merchant, note or envelope" maxLength={160}
          defaultValue={filters.q} className="col-span-2" />
        {options.map(({ name, label, items }) => (
          <select className="bg-background min-w-0 rounded-lg border px-2 text-sm h-9" key={name}
            name={name} aria-label={label} defaultValue={filters[name] ?? ""}>
            <option value="">All {label.toLowerCase()}</option>
            {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        ))}
        {(["from", "to", "min", "max"] as const).map(name => {
          const date = name === "from" || name === "to"
          return <label key={name} className="min-w-0 text-xs capitalize">
            {name}{date ? "" : " amount"}
            <Input name={name} type={date ? "date" : "number"} min={date ? undefined : 0}
              step={date ? undefined : "0.001"} defaultValue={filters[name]} />
          </label>
        })}
        <div className="col-span-2 flex items-end gap-3 sm:col-span-1">
          <Button type="submit">Search</Button>
          <Link href={path} className="py-2 text-sm underline">Clear</Link>
        </div>
      </Form>
      <form action={path + "/export"} method="post" className="flex flex-wrap items-center gap-3">
        {Array.from(new URLSearchParams(first), ([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <Button type="submit" variant="outline">Export CSV</Button>
        <span className="text-sm text-muted-foreground">All pages using the applied filters</span>
      </form>
      <ActivityFilters
        searching={!!first || !!filters.after}
        transactions={transactions}
        households={scope.kind === "all" ? households : undefined}
        envelopeMap={envelopeMap}
        walletMap={walletMap}
        householdMap={householdMap}
        memberMap={memberMap}
        envelopes={envelopes}
        wallets={wallets}
        currencyCode={currencyCode}
        decimals={decimals}
      />
      <nav aria-label="Transaction pages" className="flex justify-between text-sm underline">
        {filters.after && <Link href={first ? path + "?" + first : path}>Newest results</Link>}
        {next && <Link className="ml-auto" href={path + "?" + next}>Older results</Link>}
      </nav>
    </div>
  )
}
