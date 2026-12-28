"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Link2, Unlink2 } from "lucide-react"

import { linkWallet, unlinkWallet } from "@/app/(app)/households/actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { HouseholdWallet, Wallet } from "@/lib/supabase/types"

const KIND_LABELS: Record<string, string> = {
  cash: "Cash",
  bank: "Bank",
  credit_card: "Credit Card",
}

export function HouseholdWallets({
  householdId,
  linkedWallets,
  allWallets,
}: {
  householdId: string
  linkedWallets: HouseholdWallet[]
  allWallets: Wallet[]
}) {
  const [unlinkPending, startUnlinkTransition] = useTransition()
  const [linkPending, startLinkTransition] = useTransition()

  const linkedIds = new Set(linkedWallets.map((w) => w.wallet_id))
  const availableWallets = allWallets.filter((w) => w.ownedByViewer && !linkedIds.has(w.id))

  function handleUnlink(walletId: string) {
    startUnlinkTransition(async () => {
      const result = await unlinkWallet(householdId, walletId)
      if (result && "error" in result) {
        toast.error(result.error)
      } else {
        toast.success("Wallet unlinked")
      }
    })
  }

  function handleLink(walletId: string) {
    startLinkTransition(async () => {
      const result = await linkWallet(householdId, walletId)
      if (result && "error" in result) {
        toast.error(result.error)
      } else {
        toast.success("Wallet linked")
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Linked Wallets</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {linkedWallets.length > 0 ? (
          <ul className="grid gap-2">
            {linkedWallets.map((lw) => {
              const wallet = allWallets.find((w) => w.id === lw.wallet_id)
              return (
                <li
                  key={lw.wallet_id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Link2 className="size-4 text-muted-foreground" />
                    <span className="text-sm font-medium">
                      {wallet?.name ?? lw.wallet_id}
                    </span>
                    {wallet && (
                      <Badge variant="secondary">
                        {KIND_LABELS[wallet.kind] ?? wallet.kind}
                      </Badge>
                    )}
                  </div>
                  {wallet?.ownedByViewer && <Button
                    variant="destructive"
                    size="xs"
                    onClick={() => handleUnlink(lw.wallet_id)}
                    disabled={unlinkPending}
                  >
                    <Unlink2 className="size-3" />
                    Unlink
                  </Button>}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">
            No wallets linked to this household yet.
          </p>
        )}

        {availableWallets.length > 0 && (
          <div className="flex items-center gap-2">
            <Select onValueChange={handleLink}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Link a wallet…" />
              </SelectTrigger>
              <SelectContent>
                {availableWallets.map((wallet) => (
                  <SelectItem key={wallet.id} value={wallet.id}>
                    {wallet.name}
                    <Badge variant="secondary" className="ml-1.5">
                      {KIND_LABELS[wallet.kind] ?? wallet.kind}
                    </Badge>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" disabled={linkPending}>
              <Link2 className="size-4" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}