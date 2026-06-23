import { Wallet } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { LoginForm } from "@/app/login/login-form"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  const { error, message } = await searchParams

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-7 overflow-hidden p-6">
      <div
        aria-hidden
        className="bg-gradient-brand pointer-events-none absolute -top-32 left-1/2 size-[34rem] -translate-x-1/2 rounded-full opacity-20 blur-3xl"
      />

      <div className="relative flex items-center gap-2.5 text-2xl font-bold tracking-tight">
        <span className="bg-gradient-brand text-brand-foreground shadow-glow flex size-11 items-center justify-center rounded-2xl">
          <Wallet className="size-6" />
        </span>
        <span className="text-gradient-brand">Aledgra</span>
      </div>

      <Card className="glass shadow-soft w-full max-w-sm rounded-3xl border-white/40 dark:border-white/10">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>
            Sign in to manage your budget envelopes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm error={error} message={message} />
        </CardContent>
      </Card>

      <p className="text-muted-foreground relative max-w-sm text-center text-xs">
        Your financial data is isolated per account with database-level Row-Level
        Security.
      </p>
    </main>
  )
}
