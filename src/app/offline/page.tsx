export const metadata = {
  title: "Offline — Aledgra",
}

export default function OfflinePage() {
  return (
    <main className="paper-grid bg-sun text-ink flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl tracking-tighter font-extrabold">You&apos;re offline</h1>
      <p className="max-w-sm font-medium">
        Aledgra will reconnect and sync your budget as soon as you&apos;re back
        online.
      </p>
    </main>
  )
}
