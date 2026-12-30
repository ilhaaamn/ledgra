import { getEnvelopes } from "@/modules/budgeting/queries"
import { getHouseholds } from "@/modules/households/queries"
import { getProfile } from "@/modules/identity/queries"
import { Setup } from "@/modules/setup/checklist"
import { getWallets } from "@/modules/wallets/queries"

export default async function SetupPage({ searchParams }: {
  searchParams: Promise<{ household?: string }>
}) {
  const [{ household }, profile, households, wallets, envelopes] = await Promise.all([
    searchParams, getProfile(), getHouseholds(), getWallets(), getEnvelopes({ kind: "all" }),
  ])
  return <Setup key={profile.id} scope={household} profile={profile}
    households={households} wallets={wallets} envelopes={envelopes} />
}
