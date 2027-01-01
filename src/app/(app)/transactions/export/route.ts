import { exportActivity } from "@/modules/ledger/export"

export function POST(request: Request) {
  return exportActivity(request, { kind: "all" })
}
