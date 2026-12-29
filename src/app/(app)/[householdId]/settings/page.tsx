import { HouseholdMembers } from "@/components/households/household-members"
import { HouseholdWallets } from "@/components/households/household-wallets"
import { HouseholdDangerZone } from "@/components/households/household-danger-zone"
import { getHousehold, getHouseholdMembers, getHouseholdWallets } from "@/modules/households/queries"
import { getWallets } from "@/modules/wallets/queries"
import { requireUser } from "@/modules/identity/queries"

export default async function HouseholdSettingsPage({
  params,
}: {
  params: Promise<{ householdId: string }>
}) {
  const { householdId } = await params
  const { user } = await requireUser()

  const [household, members, linkedWallets, allWallets] = await Promise.all([
    getHousehold(householdId),
    getHouseholdMembers(householdId),
    getHouseholdWallets(householdId),
    getWallets(),
  ])

  if (!household) return null

  const isCreator = household.created_by === user.id

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">{household.name}</h1>
        <p className="text-muted-foreground">Household Settings</p>
      </div>

      <div className="grid gap-6">
        <HouseholdMembers
          householdId={householdId}
          members={members}
          inviteCode={household.invite_code}
          isCreator={isCreator}
        />

        <HouseholdWallets
          householdId={householdId}
          linkedWallets={linkedWallets}
          allWallets={allWallets.filter(w => w.currency_code === household.currency_code)}
        />

        <HouseholdDangerZone
          householdId={householdId}
          isCreator={isCreator}
        />
      </div>
    </div>
  )
}
