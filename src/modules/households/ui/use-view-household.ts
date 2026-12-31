"use client"

import { useParams, usePathname, useSearchParams } from "next/navigation"

// Only these global pages actually consume a household query. Never turn an
// unknown selection into a default write destination.
const filtered = new Set(["/dashboard", "/debts", "/envelopes", "/setup"])

export function useViewHousehold(households: { id: string }[]) {
  const { householdId } = useParams<{ householdId?: string }>()
  const path = usePathname()
  const search = useSearchParams()
  const ids = householdId ? [householdId] : filtered.has(path) ? search.getAll("household") : []
  if (!ids.length) return null
  if (ids.length !== 1 || !households.some(h => h.id === ids[0])) return undefined
  return ids[0]
}
