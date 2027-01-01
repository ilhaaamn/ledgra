import type { ActivityParams } from "@/modules/ledger/activity"
import { ActivityScreen } from "@/modules/ledger/ui/activity-screen"

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<ActivityParams> }) {
  return <ActivityScreen params={await searchParams} scope={{ kind: "all" }} />
}
