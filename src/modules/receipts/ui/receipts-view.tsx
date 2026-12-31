import { canUseWallet } from "@/lib/wallet-access"
import { decimalsFor } from "@/lib/money"
import { ReceiptCard } from "@/modules/receipts/ui/receipt-card"
import { ReceiptUploader } from "@/modules/receipts/ui/receipt-uploader"
import { ReceiptsRealtime } from "@/modules/receipts/ui/receipts-realtime"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getHouseholds } from "@/modules/households/queries"
import { readScope, soleLedger } from "@/modules/households/scope"
import { getPendingReceipts } from "@/modules/receipts/queries"
import { getWallets } from "@/modules/wallets/queries"
import { requireUser } from "@/modules/identity/queries"

export async function ReceiptsView({
  householdId,
}: {
  householdId?: string
}) {
  const { user } = await requireUser()
  const [receipts, envelopes, wallets, households] =
    await Promise.all([
      getPendingReceipts(readScope(householdId)),
      getEnvelopes({ kind: "all" }),
      getWallets(),
      getHouseholds(),
    ])

  if (!households.length) return <p>No household receipts yet.</p>

  const defaultHouseholdId = householdId ?? soleLedger(households)?.id ?? ""

  const active = receipts.filter((r) => r.status !== "approved")
  const approved = receipts.filter((r) => r.status === "approved")

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <ReceiptsRealtime userId={user.id} />
      <div>
        <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">Receipts</h1>
        <p className="text-muted-foreground text-sm">
          Receipts awaiting review need your approval before spending is recorded.
        </p>
      </div>

      <ReceiptUploader
        key={defaultHouseholdId}
        householdId={defaultHouseholdId}
        households={households}
        userId={user.id}
      />

      {active.length > 0 ? (
        <section className="grid gap-4">
          <h2 className="text-sm font-medium">Awaiting review</h2>
          {active.map((r) => (
            <ReceiptCard
              key={r.id}
              receipt={r}
              envelopes={envelopes.filter(e => e.household_id === r.household_id)}
              wallets={wallets.filter(w => canUseWallet(w, r.household_id, r.currency_code))}
              zone={households.find(h => h.id === r.household_id)?.reporting_timezone ?? "UTC"}
              decimals={decimalsFor(r.currency_code!)}
              currencyCode={r.currency_code!}
              householdId={r.household_id}
            />
          ))}
        </section>
      ) : null}

      {approved.length > 0 ? (
        <section className="grid gap-4">
          <h2 className="text-muted-foreground text-sm font-medium">
            Recently approved
          </h2>
          {approved.slice(0, 5).map((r) => (
            <ReceiptCard
              key={r.id}
              receipt={r}
              envelopes={envelopes.filter(e => e.household_id === r.household_id)}
              wallets={wallets.filter(w => canUseWallet(w, r.household_id, r.currency_code))}
              zone={households.find(h => h.id === r.household_id)?.reporting_timezone ?? "UTC"}
              decimals={decimalsFor(r.currency_code!)}
              currencyCode={r.currency_code!}
              householdId={r.household_id}
            />
          ))}
        </section>
      ) : null}

      {receipts.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">
          No receipts yet. Capture your first one above.
        </p>
      ) : null}
    </div>
  )
}
