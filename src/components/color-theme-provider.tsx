"use client"

import { createContext, useCallback, useContext, useState } from "react"

export const COLOR_THEMES = ["emerald", "orange"] as const

export type ColorTheme = (typeof COLOR_THEMES)[number]

export const COLOR_THEME_STORAGE_KEY = "ledgra-color-theme"

const DEFAULT_COLOR_THEME: ColorTheme = "emerald"

type ColorThemeContextValue = {
  colorTheme: ColorTheme
  setColorTheme: (theme: ColorTheme) => void
}

const ColorThemeContext = createContext<ColorThemeContextValue | null>(null)

function applyColorTheme(theme: ColorTheme) {
  const root = document.documentElement
  if (theme === DEFAULT_COLOR_THEME) {
    root.removeAttribute("data-color-theme")
  } else {
    root.setAttribute("data-color-theme", theme)
  }
}

function readStoredColorTheme(): ColorTheme {
  if (typeof window === "undefined") return DEFAULT_COLOR_THEME
  const stored = localStorage.getItem(
    COLOR_THEME_STORAGE_KEY
  ) as ColorTheme | null
  return stored && COLOR_THEMES.includes(stored) ? stored : DEFAULT_COLOR_THEME
}

export function ColorThemeProvider({ children }: { children: React.ReactNode }) {
  const [colorTheme, setColorThemeState] =
    useState<ColorTheme>(readStoredColorTheme)

  const setColorTheme = useCallback((theme: ColorTheme) => {
    setColorThemeState(theme)
    localStorage.setItem(COLOR_THEME_STORAGE_KEY, theme)
    applyColorTheme(theme)
  }, [])

  return (
    <ColorThemeContext.Provider value={{ colorTheme, setColorTheme }}>
      {children}
    </ColorThemeContext.Provider>
  )
}

export function useColorTheme() {
  const ctx = useContext(ColorThemeContext)
  if (!ctx) {
    throw new Error("useColorTheme must be used within ColorThemeProvider")
  }
  return ctx
}

export function ColorThemeScript() {
  const script = `(function(){try{var t=localStorage.getItem('${COLOR_THEME_STORAGE_KEY}');if(t&&t!=='${DEFAULT_COLOR_THEME}'){document.documentElement.setAttribute('data-color-theme',t)}}catch(e){}})()`
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
