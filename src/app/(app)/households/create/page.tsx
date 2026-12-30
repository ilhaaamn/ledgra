import { requireUser } from "@/modules/identity/queries"
import { CreateHouseholdForm } from "@/components/households/create-household-form"

export default async function CreateHouseholdPage() {
  const { user } = await requireUser()
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">Create Household</h1>
        <p className="text-muted-foreground">
          Share finances with family or friends
        </p>
      </div>

      <CreateHouseholdForm account={user.id} />
    </div>
  )
}
