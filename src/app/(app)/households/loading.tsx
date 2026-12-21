import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="mt-1 h-4 w-56" />
      </div>
      <Skeleton className="h-40 rounded-xl" />
    </div>
  )
}
