"use client"

import { CalendarRange } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { parseDateRange, dateKey, rangeLabel, type DateRange } from "@/lib/dates"

type Preset = { label: string; getRange: (today: Date) => DateRange }

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate())

const PRESETS: Preset[] = [
  {
    label: "Last 7 days",
    getRange: (today) => {
      const to = startOfDay(today)
      const from = new Date(to)
      from.setDate(from.getDate() - 6)
      return { from, to }
    },
  },
  {
    label: "Last 30 days",
    getRange: (today) => {
      const to = startOfDay(today)
      const from = new Date(to)
      from.setDate(from.getDate() - 29)
      return { from, to }
    },
  },
  {
    label: "This month",
    getRange: (today) => {
      const now = today
      return {
        from: new Date(now.getFullYear(), now.getMonth(), 1),
        to: startOfDay(now),
      }
    },
  },
  {
    label: "Last month",
    getRange: (today) => {
      const now = today
      return {
        from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        to: new Date(now.getFullYear(), now.getMonth(), 0),
      }
    },
  },
  {
    label: "Year to date",
    getRange: (today) => {
      const now = today
      return {
        from: new Date(now.getFullYear(), 0, 1),
        to: startOfDay(now),
      }
    },
  },
]

export function DateRangePicker({ selected: keys, zone }: { selected: { from: string; to: string }; zone?: string }) {
  const selected = parseDateRange(keys.from, keys.to, zone)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(dateKey(selected.from))
  const [to, setTo] = useState(dateKey(selected.to))

  function apply(range: DateRange) {
      const params = new URLSearchParams(searchParams.toString())
      params.set("from", dateKey(range.from))
      params.set("to", dateKey(range.to))
      router.push(`${pathname}?${params.toString()}`)
      setOpen(false)
  }

  const applyManual = () => {
    const fromDate = new Date(from + "T00:00:00")
    const toDate = new Date(to + "T00:00:00")
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return
    const ordered =
      fromDate.getTime() <= toDate.getTime()
        ? { from: fromDate, to: toDate }
        : { from: toDate, to: fromDate }
    apply(ordered)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-2">
          <CalendarRange className="size-4" />
          {rangeLabel(selected)}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px]" align="end">
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((preset) => (
              <Button
                key={preset.label}
                variant="secondary"
                size="sm"
                onClick={() => apply(preset.getRange(parseDateRange(undefined, undefined, zone).to))}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="range-from">From</Label>
              <Input
                id="range-from"
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="range-to">To</Label>
              <Input
                id="range-to"
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <Button onClick={applyManual} className="mt-1">
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
