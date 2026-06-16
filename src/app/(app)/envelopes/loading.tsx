import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Skeleton className="h-9 w-28" />
          <Skeleton className="mt-1 h-4 w-52" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>

      {Array.from({ length: 2 }).map((_, sectionIdx) => (
        <section key={sectionIdx} className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
            <div className="flex items-baseline gap-2">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-4 w-6" />
            </div>
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, cardIdx) => (
              <div
                key={cardIdx}
                className="rounded-xl bg-card p-5 ring-1 ring-foreground/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Skeleton className="size-7 rounded-lg" />
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <div className="flex gap-0.5">
                    <Skeleton className="h-8 w-8 rounded-md" />
                    <Skeleton className="h-8 w-8 rounded-md" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
