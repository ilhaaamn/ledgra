"use client"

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
            Google
          </Button>
        </form>
        <form action={signInWithOAuth.bind(null, "apple")}>
          <Button type="submit" variant="outline" className="w-full">
            Apple
          </Button>
        </form>
      </div>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-muted-foreground text-xs">or</span>
        <Separator className="flex-1" />
      </div>

      <Tabs defaultValue="password">
        <TabsList className="w-full">
          <TabsTrigger value="password" className="flex-1">
            Password
          </TabsTrigger>
          <TabsTrigger value="magic" className="flex-1">
            Magic link
          </TabsTrigger>
        </TabsList>

        <TabsContent value="password">
          <form className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                minLength={6}
                required
              />
            </div>
            <Button type="submit" formAction={signInWithPassword} className="w-full">
              Sign in
            </Button>
            <Button
              type="submit"
              formAction={signUpWithPassword}
              variant="ghost"
              className="w-full"
            >
              Create an account
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="magic">
          <form action={signInWithMagicLink} className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="magic-email">Email</Label>
              <Input
                id="magic-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <Button type="submit" className="w-full">
              Send magic link
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
