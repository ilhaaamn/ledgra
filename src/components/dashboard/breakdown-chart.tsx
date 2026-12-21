"use client"

import * as React from "react"
import { ArrowLeft } from "lucide-react"
import { Cell, Label, Pie, PieChart } from "recharts"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { EnvelopeMainCategory } from "@/lib/supabase/types"
import { formatMoney, fromMinor } from "@/lib/money"

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

const MAIN_CATEGORY_LABELS: Record<EnvelopeMainCategory, string> = {
  income: "Income",
  spending: "Spending",
  bills: "Bills",
  savings: "Savings",
  debt: "Debt",
  investments: "Investments",
}

type BreakdownItem = {
  name: string
  main_category: EnvelopeMainCategory
  amount_minor: number
}

type Slice = {
  name: string
  value: number
  amount_minor: number
  share: number
  fill: string
}

export function BreakdownChart({
  data,
  decimals,
  currency = "BHD",
}: {
  data: BreakdownItem[]
  decimals: number
  currency?: string
}) {
  const [selected, setSelected] =
    React.useState<EnvelopeMainCategory | null>(null)

  const groups = React.useMemo(() => {
    const map = new Map<string, { main: EnvelopeMainCategory; amount: number }>()
    for (const d of data) {
      const key =
        d.main_category === "income" ? `income:${d.name}` : d.main_category
      const existing = map.get(key)
      if (existing) existing.amount += d.amount_minor
      else map.set(key, { main: d.main_category, amount: d.amount_minor })
    }
    return map
  }, [data])

  const buildSlices = React.useCallback(
    (rows: { name: string; amount_minor: number }[]): Slice[] => {
      const sum = rows.reduce((s, r) => s + r.amount_minor, 0)
      return rows
        .slice()
        .sort((a, b) => b.amount_minor - a.amount_minor)
        .map((r, i) => ({
          name: r.name,
          value: fromMinor(r.amount_minor, decimals),
          amount_minor: r.amount_minor,
          share: sum > 0 ? r.amount_minor / sum : 0,
          fill: CHART_COLORS[i % CHART_COLORS.length],
        }))
    },
    [decimals],
  )

  const mainSlices = React.useMemo(() => {
    const rows = Array.from(groups.entries()).map(([key, g]) => ({
      name:
        g.main === "income"
          ? key.slice("income:".length)
          : MAIN_CATEGORY_LABELS[g.main],
      amount_minor: g.amount,
    }))
    return buildSlices(rows)
  }, [groups, buildSlices])

  const mainByName = React.useMemo(() => {
    const m = new Map<string, EnvelopeMainCategory>()
    for (const [key, g] of groups.entries()) {
      const name =
        g.main === "income"
          ? key.slice("income:".length)
          : MAIN_CATEGORY_LABELS[g.main]
      m.set(name, g.main)
    }
    return m
  }, [groups])

  const subSlices = React.useMemo(() => {
    if (!selected) return []
    const rows = data
      .filter((d) => d.main_category === selected)
      .map((d) => ({ name: d.name, amount_minor: d.amount_minor }))
    return buildSlices(rows)
  }, [selected, data, buildSlices])

  const isDrilled = selected != null && selected !== "income"
  const chartData = isDrilled ? subSlices : mainSlices
  const chartTotal = chartData.reduce((s, d) => s + d.amount_minor, 0)

  const config: ChartConfig = Object.fromEntries(
    chartData.map((d, i) => [
      d.name,
      { label: d.name, color: CHART_COLORS[i % CHART_COLORS.length] },
    ]),
  )

  const top = chartData[0]

  const handleSliceClick = (slice: Slice) => {
    if (isDrilled) return
    const main = mainByName.get(slice.name)
    if (main && main !== "income") setSelected(main)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>
              {isDrilled && selected
                ? MAIN_CATEGORY_LABELS[selected]
                : "Category breakdown"}
            </CardTitle>
            <CardDescription>
              {isDrilled
                ? "Sub-category share of this category"
                : top
                  ? `${top.name} leads at ${(top.share * 100).toFixed(0)}% of spending`
                  : "Spending per category this month"}
            </CardDescription>
          </div>
          {isDrilled ? (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1"
              onClick={() => setSelected(null)}
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={config}
          className="mx-auto h-[320px] w-full max-w-[360px]"
        >
          <PieChart>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name, item) => {
                    const share = (item?.payload?.share ?? 0) as number
                    return (
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="size-2.5 shrink-0 rounded-[2px]"
                            style={{
                              backgroundColor: item?.payload?.fill,
                            }}
                          />
                          {name}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {formatMoney(
                            (item?.payload?.amount_minor ?? 0) as number,
                            currency,
                            decimals,
                          )}
                          <span className="ml-1.5 font-medium">
                            {(share * 100).toFixed(0)}%
                          </span>
                        </span>
                      </div>
                    )
                  }}
                />
              }
            />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius="60%"
              outerRadius="90%"
              paddingAngle={4}
              cornerRadius={8}
              stroke="var(--color-ink)"
              strokeWidth={2}
              onClick={(_, index) => handleSliceClick(chartData[index])}
              className={isDrilled ? undefined : "cursor-pointer"}
            >
              {chartData.map((d) => (
                <Cell key={d.name} fill={d.fill} />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (!viewBox || !("cx" in viewBox)) return null
                  const cx = viewBox.cx ?? 0
                  const cy = viewBox.cy ?? 0
                  return (
                    <text x={cx} y={cy} textAnchor="middle">
                      <tspan
                        x={cx}
                        y={cy - 6}
                        className="fill-foreground text-sm sm:text-base font-bold tabular-nums"
                      >
                        {formatMoney(chartTotal, currency, decimals)}
                      </tspan>
                      <tspan
                        x={cx}
                        y={cy + 14}
                        className="fill-muted-foreground text-xs"
                      >
                        {isDrilled ? "Category total" : "Total spent"}
                      </tspan>
                    </text>
                  )
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>

        <ul className="mt-4 grid gap-2 text-sm">
          {chartData.map((d) => {
            const clickable = !isDrilled && mainByName.get(d.name) !== "income"
            return (
              <li
                key={d.name}
                className={
                  clickable
                    ? "hover:bg-muted/50 -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1"
                    : "flex items-center justify-between gap-3"
                }
                onClick={clickable ? () => handleSliceClick(d) : undefined}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: d.fill }}
                  />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {formatMoney(d.amount_minor, currency, decimals)}
                  <span className="text-foreground ml-2 font-medium">
                    {(d.share * 100).toFixed(0)}%
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
