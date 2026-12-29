import { Plus, UserPlus, Users } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { JoinHouseholdButton } from "@/components/households/join-household-button"
import { getHouseholds } from "@/modules/households/queries"
import { requireUser } from "@/modules/identity/queries"

export default async function HouseholdsPage() {
  const { user } = await requireUser()
  const households = await getHouseholds()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">Households</h1>
          <p className="text-muted-foreground">Manage your shared finances</p>
        </div>
        <div className="flex gap-2">
          <JoinHouseholdButton />
          <Button asChild>
            <Link href="/households/create">
              <Plus className="mr-2 size-4" />
              Create Household
            </Link>
          </Button>
        </div>
      </div>

      {households.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Users className="mb-4 size-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-semibold">No households yet</h3>
            <p className="mb-4 text-center text-muted-foreground">
              Create a household to share finances with family or friends
            </p>
            <Button asChild>
              <Link href="/households/create">Create Your First Household</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {households.map((household) => (
            <Link key={household.id} href={`/${household.id}/dashboard`}>
              <Card className="transition-shadow hover:shadow-press">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="size-5" />
                    {household.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Created {new Date(household.created_at).toLocaleDateString()}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
