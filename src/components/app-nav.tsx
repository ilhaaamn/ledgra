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

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/wallets", label: "Wallets", icon: WalletCards },
  { href: "/envelopes", label: "Envelopes", icon: Wallet },
  { href: "/transactions", label: "Activity", icon: ArrowLeftRight },
  { href: "/receipts", label: "Receipts", icon: ReceiptText },
  { href: "/settings", label: "Settings", icon: Settings },
] as const

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function DesktopNav() {
  const pathname = usePathname()
  return (
    <nav className="grid gap-1 px-3">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all",
            isActive(pathname, href)
              ? "bg-gradient-brand text-brand-foreground shadow-soft"
              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

export function MobileNav() {
  const pathname = usePathname()
  const items = NAV_ITEMS.filter((i) => i.href !== "/settings")
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-foreground/5 md:hidden">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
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
            <Icon className="size-5" />
          </span>
          {label}
        </Link>
      ))}
    </nav>
  )
}
