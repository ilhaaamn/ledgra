"use client"

import * as React from "react"
import { Cell, Label, Pie, PieChart } from "recharts"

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
import { formatMoney, fromMinor } from "@/lib/money"

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

export function BreakdownChart({
  data,
  decimals,
  currency = "BHD",
}: {
  data: { name: string; amount_minor: number }[]
  decimals: number
  currency?: string
}) {
  const total = data.reduce((sum, d) => sum + d.amount_minor, 0)

  const chartData = data
    .slice()
    .sort((a, b) => b.amount_minor - a.amount_minor)
    .map((d, i) => ({
      name: d.name,
      value: fromMinor(d.amount_minor, decimals),
      amount_minor: d.amount_minor,
      share: total > 0 ? d.amount_minor / total : 0,
      fill: CHART_COLORS[i % CHART_COLORS.length],
    }))

  const config: ChartConfig = Object.fromEntries(
    chartData.map((d, i) => [
      d.name,
      { label: d.name, color: CHART_COLORS[i % CHART_COLORS.length] },
    ]),
  )

  const top = chartData[0]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Category breakdown</CardTitle>
        <CardDescription>
          {top
            ? `${top.name} leads at ${(top.share * 100).toFixed(0)}% of spending`
            : "Spending per envelope this month"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={config}
          className="mx-auto aspect-square min-h-[220px] w-full max-w-[280px]"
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
              innerRadius={62}
              outerRadius={92}
              paddingAngle={2}
              strokeWidth={2}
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
                        className="fill-foreground text-lg font-bold tabular-nums"
                      >
                        {formatMoney(total, currency, decimals)}
                      </tspan>
                      <tspan
                        x={cx}
                        y={cy + 14}
                        className="fill-muted-foreground text-xs"
                      >
                        Total spent
                      </tspan>
                    </text>
                  )
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>

        <ul className="mt-4 grid gap-2 text-sm">
          {chartData.map((d) => (
            <li key={d.name} className="flex items-center justify-between gap-3">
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
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
