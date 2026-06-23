export const metadata = {
  title: "Offline — Aledgra",
}

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-semibold">You&apos;re offline</h1>
      <p className="text-muted-foreground max-w-sm">
        Aledgra will reconnect and sync your budget as soon as you&apos;re back
        online.
      </p>
    </main>
  )
}
