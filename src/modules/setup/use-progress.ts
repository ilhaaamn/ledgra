"use client"

import { useState, useSyncExternalStore } from "react"
import { progressKey, restore, type Progress } from "./progress"

function subscribe(update: () => void) {
  window.addEventListener("storage", update)
  window.addEventListener("setup-change", update)
  return () => {
    window.removeEventListener("storage", update)
    window.removeEventListener("setup-change", update)
  }
}

export function useProgress(userId: string) {
  const key = progressKey(userId)
  const [fallback, setFallback] = useState<Progress>()
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) } catch { return false as const }
  }, () => undefined)
  function save(progress: Progress) {
    try {
      localStorage.setItem(key, JSON.stringify(progress))
      setFallback(undefined)
      window.dispatchEvent(new Event("setup-change"))
    } catch {
      setFallback(progress)
    }
  }
  return {
    ready: raw !== undefined,
    unavailable: raw === false || !!fallback,
    progress: fallback ?? restore(typeof raw === "string" ? raw : null),
    save,
  }
}
