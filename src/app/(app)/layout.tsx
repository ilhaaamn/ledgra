import { CircleUser, Wallet } from "lucide-react"
import Link from "next/link"

import { DesktopNav, MobileNav } from "@/components/app-nav"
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
      <aside className="glass text-sidebar-foreground hidden w-64 shrink-0 flex-col border-r border-foreground/5 py-5 md:flex md:h-dvh md:overflow-y-auto">
        <Link
          href="/dashboard"
          className="mb-4 flex items-center gap-2.5 px-5 text-xl font-bold tracking-tight"
        >
          <span className="bg-gradient-brand text-brand-foreground shadow-glow flex size-9 items-center justify-center rounded-2xl">
            <Wallet className="size-5" />
          </span>
          <span className="text-gradient-brand">Ledgra</span>
        </Link>
        <div className="mb-4 px-3">
          <HouseholdSwitcherWrapper households={households} />
        </div>
        <DesktopNav />
        <SidebarFooter />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:h-dvh md:overflow-y-auto">
        <header className="glass sticky top-0 z-30 flex h-16 items-center justify-between border-b border-foreground/5 px-4 md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <span className="bg-gradient-brand text-brand-foreground shadow-soft flex size-8 items-center justify-center rounded-xl">
              <Wallet className="size-4" />
            </span>
            <span className="text-gradient-brand">Ledgra</span>
          </Link>
          <div className="flex items-center gap-2">
            <HouseholdSwitcherWrapper households={households} />
            <Link
              href="/settings"
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Settings"
            >
              <CircleUser className="size-6" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">{children}</main>
      </div>

      <MobileNav />
      <MobileFab
        householdId={households[0]?.id ?? ""}
        envelopes={envelopes}
        wallets={wallets}
        decimals={profile.currency_decimals}
        currencyCode={profile.default_currency}
      />
      {households[0]?.id ? (
        <ChatPanel householdId={households[0].id} />
      ) : (
        <div className="fixed left-4 bottom-24 z-50 bg-orange-500 text-white px-4 py-2 rounded-full text-sm">
          No household - create one at /households/create
        </div>
      )}
    </div>
  )
}
