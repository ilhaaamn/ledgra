"use client"

import { createHousehold } from "@/app/(app)/households/actions"
import { z } from "zod"

export async function submitHousehold(account: string, name: string, preview?: { currency: string; zone: string }):
  Promise<{ error: string } | { householdId: string }> {
  const key = "ledgra:create-household:v1:" + account
  if (name.trim().length < 2) return { error: "Enter at least two characters." }
  try {
    return await navigator.locks.request(key, { ifAvailable: true }, async lock => {
      if (!lock) return { error: "Creation already in progress. Check Households." }
      const pending = localStorage.getItem(key)
      const request = pending === null ? crypto.randomUUID() : z.uuid().parse(pending)
      localStorage.setItem(key, request)
      if (localStorage.getItem(key) !== request) throw new Error()

      if (pending) {
        const status = await createHousehold(null, request, account)
        if (status.error) return { error: status.error }
        if (!status.missing) {
          localStorage.removeItem(key)
          return { error: status.householdId
            ? "Previous creation confirmed. Select it from your households."
            : "Previous household no longer available. No replacement was created." }
        }
      }
      const result = await createHousehold(name, request, account, preview)
      if (!result.householdId) return { error: result.error ?? "Check Households before retrying." }
      localStorage.removeItem(key)
      return { householdId: result.householdId }
    })
  } catch {
    return { error: "Unable to confirm creation. Check Households and browser storage before retrying." }
  }
}
