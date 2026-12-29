import { EnvelopesScreen } from "@/components/envelopes/envelopes-screen"

export default async function EnvelopesPage({
  searchParams,
}: {
  searchParams: Promise<{ household?: string }>
}) {
  const { household } = await searchParams
  return <EnvelopesScreen selectedHouseholdId={household} showHouseholdFilter />
}
