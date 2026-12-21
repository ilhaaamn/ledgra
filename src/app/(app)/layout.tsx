import { Wallet } from "lucide-react"
import Link from "next/link"

import { DesktopNav, MobileNav, NavigationContent, NavigationProvider } from "@/components/app-nav"
import { ChatPanel } from "@/components/chat/chat-panel"
import { HouseholdSwitcherWrapper } from "@/components/household-switcher-wrapper"
import { MobileFab } from "@/components/mobile-fab"
import { SidebarFooter } from "@/components/sidebar-footer"
import {
  getEnvelopes,
  getHouseholds,
  getProfile,
  getWallets,
  requireUser,
} from "@/lib/queries"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireUser()
  const [profile, envelopes, wallets, households] = await Promise.all([
    getProfile(),
    getEnvelopes(),
    getWallets(),
    getHouseholds(),
  ])

  return (
    <div className="flex min-h-dvh md:h-dvh md:overflow-hidden">
      <NavigationProvider>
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
            <HouseholdSwitcherWrapper households={households} />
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
              <HouseholdSwitcherWrapper households={households} />
            </div>
          </header>

          <main className="flex-1 p-4 pb-24 md:p-7 md:pb-20">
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
      <MobileFab
        householdId={households[0]?.id ?? ""}
        households={households}
        envelopes={envelopes}
        wallets={wallets}
        decimals={profile.currency_decimals}
        currencyCode={profile.default_currency}
      />
      {households[0]?.id && (
        <ChatPanel
          householdId={households[0].id}
          households={households}
          envelopes={envelopes}
          wallets={wallets}
          decimals={profile.currency_decimals}
          currencyCode={profile.default_currency}
        />
      )}
    </div>
  )
}
