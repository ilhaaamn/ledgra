"use client"

import { createContext, startTransition, useContext, useOptimistic, useState } from "react"
import {
  LayoutDashboard,
  Wallet,
  WalletCards,
  ReceiptText,
  ArrowLeftRight,
  HandCoins,
  Settings,
  MoreHorizontal,
} from "lucide-react"
import Link from "next/link"
import { useViewHousehold } from "@/modules/households/ui/use-view-household"
import { usePathname } from "next/navigation"

import DashboardLoading from "@/app/(app)/dashboard/loading"
import DebtsLoading from "@/app/(app)/debts/loading"
import EnvelopesLoading from "@/app/(app)/envelopes/loading"
import ReceiptsLoading from "@/app/(app)/receipts/loading"
import SettingsLoading from "@/app/(app)/settings/loading"
import TransactionsLoading from "@/app/(app)/transactions/loading"
import WalletsLoading from "@/app/(app)/wallets/loading"
import { cn } from "@/lib/utils"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"

const HOUSEHOLD_NAV = [
  { href: "/dashboard", Loading: DashboardLoading, label: "Dashboard", icon: LayoutDashboard },
  { href: "/envelopes", Loading: EnvelopesLoading, label: "Envelopes", icon: Wallet },
  { href: "/transactions", Loading: TransactionsLoading, label: "Activity", icon: ArrowLeftRight },
  { href: "/debts", Loading: DebtsLoading, label: "Debts", icon: HandCoins },
  { href: "/receipts", Loading: ReceiptsLoading, label: "Receipts", icon: ReceiptText },
] as const

const PERSONAL_NAV = [
  { href: "/wallets", Loading: WalletsLoading, label: "Wallets", icon: WalletCards },
] as const

const SETTINGS_NAV = [
  { href: "/settings", Loading: SettingsLoading, label: "Settings", icon: Settings },
] as const

const HOUSEHOLD_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function extractHouseholdId(pathname: string): string | null {
  const segments = pathname.split("/").filter(Boolean)
  const first = segments[0]
  return first && HOUSEHOLD_UUID_PATTERN.test(first) ? first : null
}

function isActive(pathname: string, href: string) {
  const householdId = extractHouseholdId(pathname)
  const basePath = householdId ? pathname.replace(`/${householdId}`, "") : pathname
  return basePath === href || basePath.startsWith(`${href}/`)
}

type NavItem = (typeof HOUSEHOLD_NAV | typeof PERSONAL_NAV | typeof SETTINGS_NAV)[number]

const NavigationContext = createContext<{
  scope: string | null | undefined
  pending: NavItem | null
  navigate: (item: NavItem) => void
} | null>(null)

export function NavigationProvider({ children, householdIds }: { children: React.ReactNode; householdIds: string[] }) {
  const scope = useViewHousehold(householdIds.map(id => ({ id })))
  const [pending, navigate] = useOptimistic<NavItem | null>(null)
  return (
    <NavigationContext value={{ scope, pending, navigate }}>
      {children}
    </NavigationContext>
  )
}

export function NavigationContent({ children }: { children: React.ReactNode }) {
  const { pending } = useContext(NavigationContext)!
  const pathname = usePathname()
  const loading = pending !== null && !isActive(pathname, pending.href)

  return (
    <>
      {loading && (
        <div role="status" aria-label={`Loading ${pending.label}`}>
          <pending.Loading />
        </div>
      )}
      <div hidden={loading}>{children}</div>
    </>
  )
}

export function DesktopNav({ onNavigate }: { onNavigate?: () => void }) {
  const { scope } = useContext(NavigationContext)!

  return (
    <nav className={cn("grid gap-2 px-3", onNavigate && "overflow-y-auto pb-2")}>
      <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">
        {scope ? "Household" : scope === null ? "All finances" : "Select household"}
      </p>
      {HOUSEHOLD_NAV.map((item) => (
        <NavLink key={item.href} item={item} onNavigate={onNavigate} />
      ))}
      <div className="my-1 h-px bg-foreground/5" />
      <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">Personal money</p>
      {PERSONAL_NAV.map((item) => (
        <NavLink key={item.href} item={item} isPersonal onNavigate={onNavigate} />
      ))}
      <div className="my-1 h-px bg-foreground/5" />
      <p className="px-3.5 text-xs uppercase tracking-widest font-bold text-muted-foreground">Workspace</p>
      {SETTINGS_NAV.map((item) => (
        <NavLink key={item.href} item={item} isPersonal onNavigate={onNavigate} />
      ))}
    </nav>
  )
}

function NavLink({
  item,
  isPersonal,
  mobile,
  onNavigate,
}: {
  item: NavItem
  isPersonal?: boolean
  mobile?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const { pending, navigate, scope } = useContext(NavigationContext)!
  const { href, label, icon: Icon } = item
  const householdId = isPersonal ? null : scope
  const active = pending ? pending.href === href : isActive(pathname, href)
  const selected = "bg-sun text-ink border-2 border-ink shadow-press"

  return (
    <Link
      href={householdId ? `/${householdId}${href}` : href}
      aria-current={active ? "page" : undefined}
      onNavigate={() => {
        onNavigate?.()
        startTransition(() => navigate(item))
      }}
      className={mobile
        ? cn(
            "flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
            active ? "text-primary" : "text-muted-foreground",
          )
        : cn(
            "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold transition-colors",
            active ? selected : "border-2 border-transparent hover:bg-sidebar-accent hover:text-ink",
          )
      }
    >
      {mobile ? (
        <span className={cn("flex size-9 items-center justify-center rounded-2xl transition-colors", active && selected)}>
          <Icon className="size-5" />
        </span>
      ) : (
        <Icon className="size-4" />
      )}
      <span>{label}
        {!mobile && href === "/transactions" && <span className="block text-xs font-normal">Transaction history</span>}
        {!mobile && href === "/envelopes" && <span className="block text-xs font-normal">Spending budgets</span>}
      </span>
    </Link>
  )
}

export function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pending } = useContext(NavigationContext)!
  const pathname = usePathname()
  const bottomItems = HOUSEHOLD_NAV.slice(0, 3)
  const moreActive = !bottomItems.some(({ href }) =>
    pending ? pending.href === href : isActive(pathname, href),
  )

  return (
    <>
      <nav className="bg-sidebar fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t-[3px] md:hidden">
        {bottomItems.slice(0, 2).map((item) => (
          <NavLink key={item.href} item={item} mobile />
        ))}
        <div className="flex-1" />
        <NavLink item={bottomItems[2]} mobile />
        <button
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
            moreActive ? "text-primary" : "text-muted-foreground",
          )}
          aria-label="Open more menu"
        >
          <span className={cn(
            "flex size-9 items-center justify-center rounded-2xl transition-colors",
            moreActive && "bg-sun text-ink border-2 border-ink shadow-press",
          )}>
            <MoreHorizontal className="size-5" />
          </span>
          More
        </button>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="right" className="flex h-full w-full flex-col sm:max-w-md !w-full">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <DesktopNav onNavigate={() => setMoreOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  )
}
