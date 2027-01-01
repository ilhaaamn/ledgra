import type { ActivityParams } from "@/modules/ledger/activity"
import { ActivityScreen } from "@/modules/ledger/ui/activity-screen"

export default async function HouseholdTransactionsPage({
  params, searchParams,
}: {
  searchParams: Promise<ActivityParams>
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params

  return <ActivityScreen params={await searchParams} scope={{ kind: "household", householdId }} />
}
