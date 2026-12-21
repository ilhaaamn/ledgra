"use client"

import { ArrowRight, KeyRound, WandSparkles } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"
import { toast } from "sonner"

import {
  signInWithMagicLink,
  signInWithOAuth,
  signInWithPassword,
  signUpWithPassword,
} from "@/app/login/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function LoginForm({
  error,
  message,
}: {
  error?: string
  message?: string
}) {
  useEffect(() => {
    if (error) toast.error(error)
    if (message) toast.success(message)
  }, [error, message])

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <form action={signInWithOAuth.bind(null, "google")}>
          <Button type="submit" variant="outline" className="w-full">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
              <path fill="#4285f4" d="M22.6 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.94a5.08 5.08 0 0 1-2.2 3.33v2.77h3.57c2.09-1.92 3.29-4.75 3.29-8.11Z"/>
              <path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.31-2.64l-3.57-2.77c-.98.66-2.23 1.05-3.74 1.05-2.86 0-5.29-1.93-6.16-4.53H2.16v2.85A11 11 0 0 0 12 23Z"/>
              <path fill="#fbbc05" d="M5.84 14.11a6.67 6.67 0 0 1 0-4.22V7.04H2.16a11 11 0 0 0 0 9.92Z"/>
              <path fill="#ea4335" d="M12 5.36c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.58 10.58 0 0 0 12 1a11 11 0 0 0-9.84 6.04l3.68 2.85C6.71 7.29 9.14 5.36 12 5.36Z"/>
            </svg>
            Google
          </Button>
        </form>
        <form action={signInWithOAuth.bind(null, "apple")}>
          <Button type="submit" variant="outline" className="w-full">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
              <path d="M17.1 1c.1 2.7-2.1 5.2-4.8 5.1C12.2 3.5 14.6 1.2 17.1 1ZM20.7 8.4c-4 2.4-3.2 7.6.8 9-1 2.6-2.9 5.6-4.9 5.6-1.5 0-2.2-.9-4.1-.9s-2.9.9-4.2.9C5.6 23 2.5 17.3 2.5 13c0-4.1 2.5-6.8 5.9-6.8 1.7 0 3 1 4.1 1s2.7-1.1 4.5-1.1c1.4 0 2.8.7 3.7 2.3Z"/>
            </svg>
            Apple
          </Button>
        </form>
      </div>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-muted-foreground text-xs">or</span>
        <Separator className="flex-1" />
      </div>

      <Tabs defaultValue="password" className="gap-5">
        <TabsList className="w-full">
          <TabsTrigger value="password" className="flex-1">
            <KeyRound /> Password
          </TabsTrigger>
          <TabsTrigger value="magic" className="flex-1">
            <WandSparkles /> Magic link
          </TabsTrigger>
        </TabsList>

        <TabsContent value="password">
          <form className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                className="h-11 rounded-xl px-3"
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  href="/login/forgot-password"
                  className="-my-2.5 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                className="h-11 rounded-xl px-3"
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                minLength={6}
                required
              />
            </div>
            <Button type="submit" formAction={signInWithPassword} variant="brand" className="mt-1 h-12 w-full text-base">
              Sign in <ArrowRight strokeWidth={3} />
            </Button>
            <Button
              type="submit"
              formAction={signUpWithPassword}
              variant="link"
              className="h-8 w-full text-foreground underline underline-offset-4"
            >
              Create an account
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="magic">
          <form action={signInWithMagicLink} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="magic-email">Email</Label>
              <Input
                className="h-11 rounded-xl px-3"
                id="magic-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <Button type="submit" variant="brand" className="mt-1 h-12 w-full text-base">
              Send magic link
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
