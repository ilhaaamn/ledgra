import { ReceiptsView } from "@/modules/receipts/ui/receipts-view"

export default async function Page({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params
  return <ReceiptsView householdId={householdId} />
}
