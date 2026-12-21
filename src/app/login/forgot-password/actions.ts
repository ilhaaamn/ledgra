"use server"

import { createClient } from "@supabase/supabase-js"
import { z } from "zod"

// Keep recovery credentials separate from any account signed in on this device.
function recoveryAuth() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  ).auth
}

type RecoveryState = {
  step: "request" | "reset" | "done"
  email?: string
  error?: string
}

export async function recoverPassword(
  _previous: RecoveryState,
  form: FormData,
): Promise<RecoveryState> {
  const parsed = z.string().trim().email().safeParse(form.get("email"))
  if (!parsed.success) {
    return { step: "request", error: "Enter a valid email address." }
  }
  const email = parsed.data
  const intent = form.get("intent")
  if (intent === "enter") return { step: "reset", email }
  if (intent === "request") {
    const { error } = await recoveryAuth().resetPasswordForEmail(email)
    // Keep the response identical for unknown and registered addresses.
    if (error && error.status !== 429 && error.code !== "user_not_found") {
      return { step: "request", email, error: "Couldn’t send a code. Try again later." }
    }
    return { step: "reset", email }
  }

  const token = String(form.get("code") ?? "").trim()
  const password = form.get("password")
  if (!/^\d{6,10}$/.test(token)) {
    return { step: "reset", email, error: "Enter the numeric code from your email." }
  }
  if (typeof password !== "string" || password.length < 6) {
    return { step: "reset", email, error: "Use at least 6 characters." }
  }
  if (password !== form.get("confirm")) {
    return { step: "reset", email, error: "Passwords don’t match. Enter them again." }
  }

  const auth = recoveryAuth()
  const { data, error } = await auth.verifyOtp({ email, token, type: "recovery" })
  if (error || !data.session) {
    return { step: "reset", email, error: "Invalid or expired code. Try again or request a new code." }
  }

  const result = await auth.updateUser({ password })
  await auth.signOut({ scope: result.error ? "local" : "global" })
  if (result.error) {
    // Verification consumed the code even though the password didn't change.
    return {
      step: "request",
      email,
      error: "Couldn’t update your password. Request a new code and choose a different, stronger password.",
    }
  }
  return { step: "done" }
}
