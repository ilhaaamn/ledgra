import { EnvelopesScreen } from "@/components/envelopes/envelopes-screen"

export default async function HouseholdEnvelopesPage({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params
  return <EnvelopesScreen selectedHouseholdId={householdId} showHouseholdFilter={false} />
}
