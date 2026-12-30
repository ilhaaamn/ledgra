import { DebtsScreen } from "@/modules/debts/ui/debts-screen"

export default async function HouseholdDebtsPage({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params
  return <DebtsScreen selectedHouseholdId={householdId} showHouseholdFilter={false} />
}
