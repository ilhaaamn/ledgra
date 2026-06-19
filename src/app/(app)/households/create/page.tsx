import { CreateHouseholdForm } from "@/components/households/create-household-form"

export default function CreateHouseholdPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Create Household</h1>
        <p className="text-muted-foreground">
          Share finances with family or friends
        </p>
      </div>

      <CreateHouseholdForm />
    </div>
  )
}
