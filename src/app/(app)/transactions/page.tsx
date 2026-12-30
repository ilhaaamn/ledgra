import { ActivityScreen } from "@/modules/ledger/ui/activity-screen"

export default function TransactionsPage() {
  return <ActivityScreen scope={{ kind: "all" }} />
}
