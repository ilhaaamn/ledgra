"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useProgress } from "./use-progress"

export function SetupPrompt({ userId, scope }: { userId: string; scope?: string }) {
  const { ready, progress, save, unavailable } = useProgress(userId)
  if (unavailable && progress.status === "dismissed") return <p>Dismissed for this visit. Browser storage unavailable.</p>
  if (!ready || progress.status !== "active") return null
  return (
    <aside className="flex flex-wrap items-center gap-3 rounded-2xl border-2 bg-card p-4">
      <div className="mr-auto">
        <h2 className="font-bold">Guided setup</h2>
        <p className="text-sm">Review your defaults and record a first expense. Resume here or in Settings.</p>
      </div>
      <Button asChild><Link href={scope ? "/setup?household=" + encodeURIComponent(scope) : "/setup"}>
        {progress.step === "Preferences" ? "Start setup" : "Resume setup"}
      </Link></Button>
      <Button variant="ghost" onClick={() => save({ ...progress, status: "dismissed" })}>Dismiss</Button>
    </aside>
  )
}
