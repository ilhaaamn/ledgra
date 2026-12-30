import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react"

import { Card, CardHeader, CardTitle } from "@/components/ui/card"

export function BalanceSummary({
  net,
  income,
  expense,
}: {
  net: string
  income: string
  expense: string
}) {
  const balances = [
    { label: "Net for this period", value: net, icon: Wallet, style: "col-span-2 bg-sun lg:col-span-1" },
    { label: "Income", value: income, icon: ArrowUpRight, style: "bg-mint" },
    { label: "Spending", value: expense, icon: ArrowDownRight, style: "bg-bubblegum" },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      {balances.map(({ label, value, icon: Icon, style }) => (
        <Card key={label} className={`text-ink [--card-spacing:14px] sm:[--card-spacing:20px] ${style}`}>
          <CardHeader className="gap-3">
            <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
              <span className="grid size-7 place-items-center rounded-lg border-2 bg-white">
                <Icon className="size-4" strokeWidth={2.5} />
              </span>
              {label}
            </div>
            <CardTitle className="text-lg tracking-tighter wrap-anywhere sm:text-2xl xl:text-3xl">
              {value}
            </CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  )
}
