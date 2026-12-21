"use client"

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { fromMinor } from "@/lib/money"

const config = {
  income: { label: "Income", color: "var(--chart-1)" },
  expense: { label: "Spending", color: "var(--chart-2)" },
} satisfies ChartConfig

export function TrendChart({
  data,
  decimals,
}: {
  data: { label: string; income: number; expense: number }[]
  decimals: number
}) {
  const chartData = data.map((d) => ({
    label: d.label,
    income: fromMinor(d.income, decimals),
    expense: fromMinor(d.expense, decimals),
  }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Spending trend</CardTitle>
        <CardDescription>Income vs spending over the selected range</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="min-h-[320px] w-full">
          <LineChart data={chartData} margin={{ left: 4, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              tick={{ fill: "var(--muted-foreground)" }}
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <YAxis tick={{ fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={44} />
            <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line
              dataKey="income"
              type="monotone"
              stroke="var(--color-income)"
              strokeWidth={3}
              dot={false}
            />
            <Line
              dataKey="expense"
              type="monotone"
              stroke="var(--color-expense)"
              strokeWidth={3}
              dot={false}
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
