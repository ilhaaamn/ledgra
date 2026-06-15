import { Wallet } from "lucide-react"
import Link from "next/link"

import { DesktopNav, MobileNav } from "@/components/app-nav"
import { InstallPrompt } from "@/components/pwa/install-prompt"
import { UserMenu } from "@/components/user-menu"
import { requireUser } from "@/lib/queries"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user } = await requireUser()

  return (
    <div className="flex min-h-dvh">
      <aside className="glass text-sidebar-foreground hidden w-64 shrink-0 flex-col border-r border-foreground/5 py-5 md:flex">
        <Link
          href="/dashboard"
          className="mb-7 flex items-center gap-2.5 px-5 text-xl font-bold tracking-tight"
        >
          <span className="bg-gradient-brand text-brand-foreground shadow-glow flex size-9 items-center justify-center rounded-2xl">
            <Wallet className="size-5" />
          </span>
          <span className="text-gradient-brand">Ledgra</span>
        </Link>
        <DesktopNav />
        <div className="mt-auto px-3">
          <InstallPrompt className="w-full" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-foreground/5 px-4 md:px-6">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold tracking-tight md:hidden">
            <span className="bg-gradient-brand text-brand-foreground shadow-soft flex size-8 items-center justify-center rounded-xl">
              <Wallet className="size-4" />
            </span>
            <span className="text-gradient-brand">Ledgra</span>
          </Link>
          <div className="flex-1" />
          <UserMenu email={user.email ?? ""} />
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">{children}</main>
      </div>

      <MobileNav />
    </div>
  )
}
