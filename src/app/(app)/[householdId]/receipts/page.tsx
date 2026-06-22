import { ReceiptsView } from "@/components/receipts/receipts-view"

export default async function Page({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params
  return <ReceiptsView householdId={householdId} />
}
