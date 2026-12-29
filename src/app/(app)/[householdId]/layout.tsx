import { notFound, redirect } from "next/navigation"

import { getHousehold } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"

export default async function HouseholdLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ householdId: string }>
}) {
  await requireUser()
  const { householdId } = await params
  const household = await getHousehold(householdId)

  if (!household) {
    redirect("/households")
  }

  return <>{children}</>
}
