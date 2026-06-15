"use client"

import { Check } from "lucide-react"
import { useTheme } from "next-themes"

import {
  COLOR_THEMES,
  useColorTheme,
  type ColorTheme,
} from "@/components/color-theme-provider"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

const COLOR_OPTIONS: Record<ColorTheme, { label: string; swatch: string }> = {
  emerald: { label: "Emerald", swatch: "oklch(0.66 0.15 165)" },
  orange: { label: "Orange", swatch: "oklch(0.667 0.219 37.8)" },
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const { colorTheme, setColorTheme } = useColorTheme()

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor="theme">Mode</Label>
        <Select value={theme} onValueChange={setTheme}>
          <SelectTrigger id="theme" className="w-full">
            <SelectValue placeholder="System" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="system">System</SelectItem>
            <SelectItem value="light">Light</SelectItem>
            <SelectItem value="dark">Dark</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-2">
        <Label>Accent color</Label>
        <div className="grid grid-cols-2 gap-3">
          {COLOR_THEMES.map((value) => {
            const option = COLOR_OPTIONS[value]
            const isActive = colorTheme === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => setColorTheme(value)}
                aria-pressed={isActive}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                  isActive
                    ? "border-primary ring-primary/30 ring-2"
                    : "border-border hover:bg-accent/40"
                )}
              >
                <span
                  className="size-7 shrink-0 rounded-full shadow-soft"
                  style={{ backgroundColor: option.swatch }}
                />
                <span className="flex-1 text-sm font-medium">
                  {option.label}
                </span>
                {isActive && <Check className="text-primary size-4" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
