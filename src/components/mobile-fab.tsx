"use client"

import { useEffect, useState } from "react"
import { Camera, Plus } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { TransactionDialog } from "@/components/transactions/transaction-dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Envelope, Household, Wallet } from "@/lib/supabase/types"

interface MobileFabProps {
  householdId: string
  households: Household[]
  envelopes: Envelope[]
  wallets: Wallet[]
  decimals: number
  currencyCode: string
}

export function MobileFab({
  householdId,
  households,
  envelopes,
  wallets,
  decimals,
  currencyCode,
}: MobileFabProps) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  const segments = pathname.split("/").filter(Boolean)
  const potentialHouseholdId = segments[0]
  const currentHouseholdId =
    households.some((h) => h.id === potentialHouseholdId)
      ? potentialHouseholdId
      : null
  const activeHouseholdId = currentHouseholdId ?? householdId
  const scanReceiptHref = currentHouseholdId
    ? `/${currentHouseholdId}/receipts`
    : "/receipts"

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px] transition-opacity duration-200 md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setOpen(false)}
        aria-hidden
      />

      <div className="fixed left-1/2 -translate-x-1/2 bottom-8 z-50 md:hidden">
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 flex flex-col gap-2 items-center">
          <TransactionDialog
            householdId={activeHouseholdId}
            households={households}
            envelopes={envelopes}
            wallets={wallets}
            decimals={decimals}
            currencyCode={currencyCode}
            trigger={
              <Button
                size="sm"
                className={cn(
                  "rounded-2xl gap-2 shadow-lg transition-all duration-200",
                  open
                    ? "translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none translate-y-4 scale-95 opacity-0",
                )}
                style={{ transitionDelay: open ? "0ms" : "75ms" }}
                onClick={() => setOpen(false)}
              >
                <Plus className="size-4" />
                Add transaction
              </Button>
            }
          />

          <Button
            asChild
            size="sm"
            variant="outline"
            className={cn(
              "rounded-2xl gap-2 shadow-lg bg-background/90 backdrop-blur-sm transition-all duration-200",
              open
                ? "translate-y-0 scale-100 opacity-100"
                : "pointer-events-none translate-y-4 scale-95 opacity-0",
            )}
            style={{ transitionDelay: open ? "75ms" : "0ms" }}
          >
            <Link href={scanReceiptHref} onClick={() => setOpen(false)}>
              <Camera className="size-4" />
              Scan receipt
            </Link>
          </Button>
        </div>

        <Button
          size="icon"
          className={cn(
            "size-14 rounded-full shadow-glow ring-4 ring-background transition-transform duration-200",
            open && "rotate-45",
          )}
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close actions" : "Open actions"}
        >
          <Plus className="size-6" />
        </Button>
      </div>
    </>
  )
}