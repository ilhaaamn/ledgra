import { ActivityScreen } from "@/components/transactions/activity-screen"

export default function TransactionsPage() {
  return <ActivityScreen scope={{ kind: "all" }} />
}
