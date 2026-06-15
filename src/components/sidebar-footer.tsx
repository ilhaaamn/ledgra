"use client"

import { LogOut, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

import { signOut } from "@/app/login/actions"
import { InstallPrompt } from "@/components/pwa/install-prompt"
import { Button } from "@/components/ui/button"

function DarkModeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  const isDark = resolvedTheme === "dark"

  return (
    <Button
      type="button"
      variant="ghost"
      className="w-full justify-start gap-3 px-3.5 text-muted-foreground hover:text-foreground"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label="Toggle dark mode"
    >
      {mounted && isDark ? (
        <Sun className="size-4" />
      ) : (
        <Moon className="size-4" />
      )}
      {mounted && isDark ? "Light mode" : "Dark mode"}
    </Button>
  )
}

export function SidebarFooter() {
  return (
    <div className="mt-auto grid gap-1 px-3">
      <DarkModeToggle />
      <form action={signOut} className="w-full">
        <Button
          type="submit"
          variant="ghost"
          className="w-full justify-start gap-3 px-3.5 text-muted-foreground hover:text-foreground"
        >
          <LogOut className="size-4" />
          Sign out
        </Button>
      </form>
      <InstallPrompt className="w-full" />
    </div>
  )
}
