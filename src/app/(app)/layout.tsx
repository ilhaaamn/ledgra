import { decimalsFor } from "@/lib/money"
import { Wallet } from "lucide-react"
import Link from "next/link"

import { DesktopNav, MobileNav, NavigationContent, NavigationProvider } from "@/components/app-nav"
import { ChatPanel } from "@/modules/assistant/ui/chat-panel"
import { HouseholdSwitcherWrapper } from "@/modules/households/ui/household-switcher-wrapper"
import { MobileFab } from "@/components/mobile-fab"
import { SidebarFooter } from "@/components/sidebar-footer"
import { getEnvelopes } from "@/modules/budgeting/queries"
import { getAllHouseholds } from "@/modules/households/queries"
import { soleLedger, isLedger } from "@/modules/households/scope"
import { getAllWallets } from "@/modules/wallets/queries"
import { requireUser } from "@/modules/identity/queries"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user } = await requireUser()
  const [envelopes, allWallets, allHouseholds] = await Promise.all([
    getEnvelopes({ kind: "all" }),
    getAllWallets(),
    getAllHouseholds(),
  ])

  const households = allHouseholds.filter(isLedger)
  const wallets = allWallets.filter(w => w.currency_code)
  const unresolved = [
    ...allHouseholds.filter(h => !isLedger(h)),
    ...allWallets.filter(w => !w.currency_code),
  ]
  const destination = soleLedger(households)
  const code = destination?.currency_code ?? ""

  return (
    <div className="flex min-h-dvh md:h-dvh md:overflow-hidden">
      <NavigationProvider householdIds={households.map(h => h.id)}>
        <aside className="bg-sidebar text-sidebar-foreground hidden w-64 shrink-0 flex-col border-r-[3px] py-5 md:flex md:h-dvh md:overflow-y-auto">
          <Link
            href="/dashboard"
            className="mb-4 flex items-center gap-2.5 px-5 text-2xl font-bold tracking-tight"
          >
            <span className="border-2 bg-bubblegum text-ink shadow-block flex size-9 items-center justify-center rounded-2xl">
              <Wallet className="size-5" />
            </span>
            <span className="font-extrabold tracking-tighter">Aledgra</span>
          </Link>
          <div className="mb-4 px-3">
            <HouseholdSwitcherWrapper account={user.id} households={households} />
          </div>
          <DesktopNav />
          <SidebarFooter />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col md:h-dvh md:overflow-y-auto">
          <header className="bg-sidebar sticky top-0 z-30 flex h-16 items-center justify-between border-b-[3px] px-4 md:hidden">
            <Link href="/dashboard" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight">
              <span className="border-2 bg-bubblegum text-ink shadow-press flex size-8 items-center justify-center rounded-xl">
                <Wallet className="size-4" />
              </span>
              <span className="font-extrabold tracking-tighter">Aledgra</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <HouseholdSwitcherWrapper account={user.id} households={households} />
            </div>
          </header>

          <main className="flex-1 p-4 pb-24 md:p-7 md:pb-20">
            {unresolved.length > 0 && (
              <p role="status" className="mx-auto mb-4 max-w-6xl rounded-lg border p-3">
                Currency verification required for {unresolved.map(row => row.name).join(", ")}.
                These records are excluded from totals and cannot be edited until verified.
              </p>
            )}
            {!households.length && (
              <Link
                href="/households/create"
                className="mx-auto mb-6 block w-fit rounded-xl border-2 bg-sun px-4 py-2 text-sm font-bold text-ink shadow-press"
              >
                Create a household
              </Link>
            )}
            <NavigationContent>{children}</NavigationContent>
          </main>
        </div>

        <MobileNav />
      </NavigationProvider>
      {households.length > 0 && (
        <>
          <MobileFab
            householdId={destination?.id ?? ""}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimalsFor(code)}
            currencyCode={code}
          />
          <ChatPanel
            householdId={destination?.id ?? ""}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
          />
        </>
      )}
    </div>
  )
}
