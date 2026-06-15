import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function AuthCodeErrorPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Sign-in link expired</h1>
      <p className="text-muted-foreground max-w-sm">
        That authentication link is invalid or has already been used. Request a
        new one to continue.
      </p>
      <Button asChild>
        <Link href="/login">Back to sign in</Link>
      </Button>
    </main>
  )
}
