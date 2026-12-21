"use client"

import { useEffect, useState } from "react"
import {
  LayoutDashboard,
  Wallet,
  WalletCards,
  ReceiptText,
  ArrowLeftRight,
  HandCoins,
  Settings,
  MoreHorizontal,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { cn } from "@/lib/utils"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"

const HOUSEHOLD_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/envelopes", label: "Envelopes", icon: Wallet },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight },
  { href: "/debts", label: "Debts", icon: HandCoins },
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
    <nav className="grid gap-2 px-3">
      <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">
        {householdId ? "Household" : "All finances"}
      </p>
      {HOUSEHOLD_NAV.map(({ href, label, icon: Icon }) => (
        <NavLink key={href} href={href} pathname={pathname}>
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
      <div className="my-1 h-px bg-foreground/5" />
      <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">Personal</p>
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
        "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold transition-colors",
        isActive(pathname, href)
          ? "bg-sun text-ink border-2 border-ink shadow-press"
          : "border-2 border-transparent hover:bg-sidebar-accent hover:text-ink",
      )}
    >
      {children}
    </Link>
  )
}

const BOTTOM_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, isPersonal: false },
  { href: "/envelopes", label: "Envelopes", icon: Wallet, isPersonal: false },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight, isPersonal: false },
] as const

export function MobileNav() {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const [loadingHref, setLoadingHref] = useState<string | null>(null)

  useEffect(() => {
    if (loadingHref) {
      setLoadingHref(null)
      setMoreOpen(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const leftItems = BOTTOM_NAV_ITEMS.slice(0, 2)
  const rightItems = BOTTOM_NAV_ITEMS.slice(2)
  return (
    <>
      <nav className="bg-sidebar fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t-[3px] md:hidden">
        {leftItems.map(({ href, label, icon: Icon, isPersonal }) => (
          <MobileNavLink key={href} href={href} pathname={pathname} label={label} isPersonal={isPersonal}>
            <Icon className="size-5" />
          </MobileNavLink>
        ))}
        <div className="flex-1" />
        {rightItems.map(({ href, label, icon: Icon, isPersonal }) => (
          <MobileNavLink key={href} href={href} pathname={pathname} label={label} isPersonal={isPersonal}>
            <Icon className="size-5" />
          </MobileNavLink>
        ))}
        <button
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors text-muted-foreground",
          )}
          aria-label="Open more menu"
        >
          <span className="flex size-9 items-center justify-center rounded-2xl transition-all">
            <MoreHorizontal className="size-5" />
          </span>
          More
        </button>
      </nav>
      <MorePanel
        open={moreOpen}
        onOpenChange={(open) => {
          setMoreOpen(open)
          if (!open) setLoadingHref(null)
        }}
        pathname={pathname}
        loadingHref={loadingHref}
        onLoadingHrefChange={setLoadingHref}
      />
    </>
  )
}

function MorePanel({
  open,
  onOpenChange,
  pathname,
  loadingHref,
  onLoadingHrefChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pathname: string
  loadingHref: string | null
  onLoadingHrefChange: (href: string | null) => void
}) {
  const router = useRouter()

  function handleNavigate(href: string, isPersonal: boolean) {
    if (loadingHref) return
    const householdId = extractHouseholdId(pathname)
    const resolvedHref = isPersonal ? href : householdId ? `/${householdId}${href}` : href
    onLoadingHrefChange(href)
    router.push(resolvedHref)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex h-full w-full flex-col sm:max-w-md !w-full">
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav className="grid gap-2 overflow-y-auto px-3">
          <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">
            Household
          </p>
          {HOUSEHOLD_NAV.map(({ href, label, icon: Icon }) => (
            <MoreNavLink
              key={href}
              href={href}
              pathname={pathname}
              label={label}
              isLoading={loadingHref === href}
              disabled={loadingHref !== null}
              onClick={() => handleNavigate(href, false)}
              icon={<Icon className="size-4" />}
            />
          ))}
          <div className="my-1 h-px bg-foreground/5" />
          <p className="px-3.5 pt-2 pb-1 text-xs uppercase tracking-widest font-bold text-muted-foreground">
            Personal
          </p>
          {PERSONAL_NAV.map(({ href, label, icon: Icon }) => (
            <MoreNavLink
              key={href}
              href={href}
              pathname={pathname}
              label={label}
              isLoading={loadingHref === href}
              disabled={loadingHref !== null}
              onClick={() => handleNavigate(href, true)}
              icon={<Icon className="size-4" />}
            />
          ))}
          <div className="my-1 h-px bg-foreground/5" />
          {SETTINGS_NAV.map(({ href, label, icon: Icon }) => (
            <MoreNavLink
              key={href}
              href={href}
              pathname={pathname}
              label={label}
              isLoading={loadingHref === href}
              disabled={loadingHref !== null}
              onClick={() => handleNavigate(href, true)}
              icon={<Icon className="size-4" />}
            />
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  )
}

function MoreNavLink({
  href,
  pathname,
  label,
  isLoading,
  disabled,
  onClick,
  icon,
}: {
  href: string
  pathname: string
  label: string
  isLoading: boolean
  disabled: boolean
  onClick: () => void
  icon: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold transition-colors",
        isActive(pathname, href)
          ? "bg-sun text-ink border-2 border-ink shadow-press"
          : "border-2 border-transparent hover:bg-sidebar-accent hover:text-ink",
        isLoading && "opacity-70",
      )}
    >
      {isLoading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {label}
    </button>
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
        "flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
        isActive(pathname, href)
          ? "text-primary"
          : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-2xl transition-all",
          isActive(pathname, href) &&
            "bg-sun text-ink border-2 border-ink shadow-press",
        )}
      >
        {children}
      </span>
      {label}
    </Link>
  )
}
