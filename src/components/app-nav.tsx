"use client"

import {
  LayoutDashboard,
  Wallet,
  WalletCards,
  ReceiptText,
  ArrowLeftRight,
  Settings,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"

const HOUSEHOLD_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/envelopes", label: "Envelopes", icon: Wallet },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight },
  { href: "/receipts", label: "Receipts", icon: ReceiptText },
] as const

const PERSONAL_NAV = [
  { href: "/wallets", label: "Wallets", icon: WalletCards },
] as const

const SETTINGS_NAV = [
  { href: "/settings", label: "Settings", icon: Settings },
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

function useHouseholdHref(href: string, isPersonal = false) {
  const pathname = usePathname()
  const householdId = extractHouseholdId(pathname)
  if (isPersonal) return href
  return householdId ? `/${householdId}${href}` : href
}

export function DesktopNav() {
  const pathname = usePathname()
  const householdId = extractHouseholdId(pathname)

  return (
    <nav className="grid gap-1 px-3">
      <p className="px-3.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">
        {householdId ? "Household" : "All finances"}
      </p>
      {HOUSEHOLD_NAV.map(({ href, label, icon: Icon }) => (
        <NavLink key={href} href={href} pathname={pathname}>
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
      <div className="my-1 h-px bg-foreground/5" />
      <p className="px-3.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">Personal</p>
      {PERSONAL_NAV.map(({ href, label, icon: Icon }) => (
        <NavLink key={href} href={href} pathname={pathname} isPersonal>
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
      <div className="my-1 h-px bg-foreground/5" />
      {SETTINGS_NAV.map(({ href, label, icon: Icon }) => (
        <NavLink key={href} href={href} pathname={pathname} isPersonal>
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function NavLink({
  href,
  pathname,
  isPersonal,
  children,
}: {
  href: string
  pathname: string
  isPersonal?: boolean
  children: React.ReactNode
}) {
  const resolvedHref = useHouseholdHref(href, isPersonal)
  return (
    <Link
      href={resolvedHref}
      className={cn(
        "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all",
        isActive(pathname, href)
          ? "bg-gradient-brand text-brand-foreground shadow-soft"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  )
}

const MOBILE_NAV = [
  ...HOUSEHOLD_NAV.map((item) => ({ ...item, isPersonal: false })),
  ...PERSONAL_NAV.map((item) => ({ ...item, isPersonal: true })),
]

export function MobileNav() {
  const pathname = usePathname()
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-foreground/5 md:hidden">
      {MOBILE_NAV.map(({ href, label, icon: Icon, isPersonal }) => (
        <MobileNavLink key={href} href={href} pathname={pathname} label={label} isPersonal={isPersonal}>
          <Icon className="size-5" />
        </MobileNavLink>
      ))}
    </nav>
  )
}

function MobileNavLink({
  href,
  pathname,
  label,
  isPersonal,
  children,
}: {
  href: string
  pathname: string
  label: string
  isPersonal?: boolean
  children: React.ReactNode
}) {
  const resolvedHref = useHouseholdHref(href, isPersonal)
  return (
    <Link
      href={resolvedHref}
      className={cn(
        "flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
        isActive(pathname, href)
          ? "text-primary"
          : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-2xl transition-all",
          isActive(pathname, href) &&
            "bg-gradient-brand text-brand-foreground shadow-soft",
        )}
      >
        {children}
      </span>
      {label}
    </Link>
  )
}
