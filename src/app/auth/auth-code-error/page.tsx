import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function AuthCodeErrorPage() {
  return (
    <main className="paper-grid bg-sun text-ink flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl tracking-tighter font-extrabold">Sign-in link expired</h1>
      <p className="max-w-sm font-medium">
        That authentication link is invalid or has already been used. Request a
        new one to continue.
      </p>
      <Button variant="brand" asChild>
        <Link href="/login">Back to sign in</Link>
      </Button>
    </main>
  )
}
