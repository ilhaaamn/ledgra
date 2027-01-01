import { Transfers } from "./transfers"
import { MoneyHelp } from "@/components/money-help"
import {
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  WalletCards,
} from "lucide-react"

import { DeleteWalletDialog } from "@/modules/wallets/ui/delete-wallet-dialog"
import { WalletDialog } from "@/modules/wallets/ui/wallet-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { decimalsFor, formatMoney } from "@/lib/money"
import { getProfile } from "@/modules/identity/queries"
import { getWalletOverview, type WalletBalance } from "@/modules/wallets/queries"
import type { WalletKind } from "@/lib/supabase/types"
import { cn } from "@/lib/utils"

const KIND_META: Record<
  WalletKind,
  { label: string; icon: typeof Banknote }
> = {
  cash: { label: "Cash", icon: Banknote },
  bank: { label: "Bank", icon: Landmark },
  credit_card: { label: "Credit card", icon: CreditCard },
}

function formatDueDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export async function WalletsScreen() {
  const [{ wallets, history, enabled }, profile] = await Promise.all([
    getWalletOverview(),
    getProfile(),
  ])

  const code = profile.default_currency
  const decimals = profile.currency_decimals

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
            Wallets
          </h1>
          <p className="text-muted-foreground text-sm">
            Cash, bank accounts, and credit cards you own or share.
          </p>
        </div>
        <WalletDialog
          mode="create"
          decimals={decimals}
          currencyCode={code}
          trigger={
            <Button size="lg">
              <Plus /> New wallet
            </Button>
          }
        />
      </div>

      {(enabled || history.length > 0) && (
        <Transfers key={profile.id} account={profile.id} enabled={enabled} history={history}
          wallets={wallets.filter(w => w.user_id === profile.id && w.kind !== "credit_card")
            .map(w => ({ id: w.id, name: w.name, currency: w.currency_code! }))} />
      )}
      <MoneyHelp />

      {wallets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="bg-mint border-2 shadow-press text-ink flex size-12 items-center justify-center rounded-full">
              <WalletCards className="size-6" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">No wallets yet</p>
              <p className="text-muted-foreground text-sm">
                Start with the balance of a bank account or the cash you have on hand.
              </p>
            </div>
            <WalletDialog
              mode="create"
              decimals={decimals}
              currencyCode={code}
              trigger={
                <Button size="lg" className="mt-1">
                  <Plus /> Create your first wallet
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {wallets.map((wallet) => (
            <WalletCard
              key={wallet.id}
              wallet={wallet}
              owned={wallet.user_id === profile.id}
              code={wallet.currency_code!}
              decimals={decimalsFor(wallet.currency_code!)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function WalletCard({
  owned,
  wallet,
  code,
  decimals,
}: {
  owned: boolean
  wallet: WalletBalance
  code: string
  decimals: number
}) {
  const meta = KIND_META[wallet.kind]
  const Icon = meta.icon
  const isCredit = wallet.kind === "credit_card"
  const utilization =
    isCredit && wallet.credit_limit_minor > 0
      ? Math.min(
          100,
          Math.round(
            (wallet.outstanding_minor / wallet.credit_limit_minor) * 100,
          ),
        )
      : 0
  const negative = !isCredit && wallet.available_minor < 0

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: wallet.color
                ? `var(--${wallet.color})`
                : "var(--muted)",
              color: wallet.color ? "white" : undefined,
            }}
          >
            <Icon className="size-4" />
          </span>
          <span className="truncate">{wallet.name}</span>
          <Badge variant="secondary" className="shrink-0">
            {meta.label}
          </Badge>
        </CardTitle>
        {owned && <CardAction>
          <div className="flex gap-0.5">
            <WalletDialog
              mode="edit"
              wallet={wallet}
              decimals={decimals}
              currencyCode={code}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Pencil />
                  <span className="sr-only">Edit</span>
                </Button>
              }
            />
            <DeleteWalletDialog
              wallet={wallet}
              trigger={
                <Button variant="ghost" size="icon-sm">
                  <Trash2 />
                  <span className="sr-only">Delete</span>
                </Button>
              }
            />
          </div>
        </CardAction>}
      </CardHeader>
      <CardContent className="space-y-2">
        {isCredit ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(wallet.available_minor, code, decimals)}
              </span>
              <span className="text-muted-foreground text-sm tabular-nums">
                available of {formatMoney(wallet.credit_limit_minor, code, decimals)}
              </span>
            </div>
            <Progress
              value={utilization}
              className={cn(utilization >= 90 && "[&>div]:bg-destructive")}
            />
            <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
              <span>
                Outstanding{" "}
                <span className="text-foreground font-medium tabular-nums">
                  {formatMoney(wallet.outstanding_minor, code, decimals)}
                </span>
              </span>
              {wallet.due_date ? (
                <span>Due {formatDueDate(wallet.due_date)}</span>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "text-2xl font-semibold tabular-nums",
                negative && "text-destructive",
              )}
            >
              {formatMoney(wallet.available_minor, code, decimals)}
            </span>
            <span className="text-muted-foreground text-xs">balance</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
