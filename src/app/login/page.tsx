import { LoginForm } from "./login-form"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  const { error, message } = await searchParams

  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-[-0.05em] sm:text-4xl">
        Welcome back
      </h1>
      <p className="mt-2 mb-6 text-sm font-medium">
        Sign in to manage your budget envelopes.
      </p>
      <LoginForm error={error} message={message} />
    </>
  )
}
