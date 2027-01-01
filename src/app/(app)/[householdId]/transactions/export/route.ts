import { exportActivity } from "@/modules/ledger/export"

export async function POST(request: Request, { params }: { params: Promise<{ householdId: string }> }) {
  const { householdId } = await params
  return exportActivity(request, { kind: "household", householdId })
}
