import { DebtsScreen } from "@/components/debts/debts-screen"

export default async function DebtsPage({
  searchParams,
}: {
  searchParams: Promise<{ household?: string }>
}) {
  const { household } = await searchParams
  return <DebtsScreen selectedHouseholdId={household} showHouseholdFilter />
}
