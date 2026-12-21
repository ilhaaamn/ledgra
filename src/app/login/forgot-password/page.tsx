"use client"

import Link from "next/link"
import { useActionState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { recoverPassword } from "./actions"

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(recoverPassword, { step: "request" })
  const resetting = state.step === "reset"
  const done = state.step === "done"

  return (
    <>
      <div aria-live="polite">
        <h1 className="text-3xl font-extrabold tracking-[-0.05em] text-balance sm:text-4xl">
          {done ? "Password updated" : resetting ? "Reset password" : "Forgot password?"}
        </h1>
        <p className="mt-2 mb-6 text-sm font-medium text-pretty">
          {done
            ? "You can now sign in with your new password."
            : resetting
              ? "If this email belongs to an account, check your inbox for a reset code. Use the latest code you received."
              : "Enter your account email to get a one-time reset code."}
        </p>
      </div>
      {!done && (
        <form key={state.step} action={action} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input className="h-11 rounded-xl px-3" id="email" name="email" type="email"
              defaultValue={state.email} autoComplete="email" placeholder="you@example.com" required />
          </div>
          {resetting && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="code">Reset code</Label>
                <Input className="h-11 rounded-xl px-3 tabular-nums" id="code" name="code"
                  inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">New password</Label>
                <Input className="h-11 rounded-xl px-3" id="password" name="password" type="password"
                  autoComplete="new-password" minLength={6} placeholder="At least 6 characters" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm">Confirm new password</Label>
                <Input className="h-11 rounded-xl px-3" id="confirm" name="confirm" type="password"
                  autoComplete="new-password" minLength={6} required />
              </div>
            </>
          )}
          {state.error && <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p>}
          <Button type="submit" name="intent" value={resetting ? "reset" : "request"}
            disabled={pending} variant="brand" className="h-12 w-full text-base">
            {pending ? "Please wait…" : resetting ? "Update password" : "Send reset code"}
          </Button>
          <Button
            type="submit"
            name="intent"
            value={resetting ? "request" : "enter"}
            formNoValidate={resetting}
            disabled={pending}
            variant="outline"
          >
            {resetting ? "Send another code" : "I already have a code"}
          </Button>
        </form>
      )}
      <Button asChild variant={done ? "brand" : "link"} className="mt-2 w-full text-foreground">
        <Link href="/login">Back to sign in</Link>
      </Button>
    </>
  )
}
