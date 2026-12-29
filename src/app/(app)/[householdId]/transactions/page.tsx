import { ActivityScreen } from "@/components/transactions/activity-screen"

export default async function HouseholdTransactionsPage({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params

  return <ActivityScreen scope={{ kind: "household", householdId }} />
}
