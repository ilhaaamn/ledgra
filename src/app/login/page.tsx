import { ShieldCheck } from "lucide-react"

import { LoginForm } from "./login-form"
import { WalletArt } from "./wallet-art"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  const { error, message } = await searchParams

  return (
    <main className="paper-grid flex min-h-dvh items-center justify-center bg-sun px-5 py-7 md:px-10">
      <div className="grid w-full max-w-[990px] items-center justify-items-center gap-5 md:grid-cols-[1fr_minmax(380px,440px)] md:gap-[7vw]">
        <div className="flex items-center justify-center text-ink md:w-full md:flex-col">
          <WalletArt />
          <div className="text-5xl leading-none font-extrabold tracking-[-0.055em] md:text-[clamp(4rem,8.8vw,7rem)]">
            Aledgra
          </div>
        </div>

        <section className="w-full max-w-[440px] rounded-[28px] border-[3px] border-ink bg-background px-5 py-6 shadow-[7px_8px_0_var(--color-ink)] sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-[-0.05em] sm:text-4xl">
            Welcome back
          </h1>
          <p className="mt-2 mb-6 text-sm font-medium">
            Sign in to manage your budget envelopes.
          </p>
          <LoginForm error={error} message={message} />
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0" />
            Your financial data stays private to your account.
          </p>
        </section>
      </div>
    </main>
  )
}
