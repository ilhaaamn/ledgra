import Link from "next/link"
import { Settings, Smartphone } from "lucide-react"

import { InstallPrompt } from "@/components/pwa/install-prompt"
import { ProfileForm } from "@/components/settings/profile-form"
import { ThemeToggle } from "@/components/settings/theme-toggle"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getProfile } from "@/modules/identity/queries"

export default async function SettingsPage() {
  const profile = await getProfile()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-2.5">
        <span className="bg-brand text-brand-foreground border-2 shadow-press flex size-9 items-center justify-center rounded-2xl">
          <Settings className="size-5" />
        </span>
        <h1 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">
          Settings
        </h1>
      </div>

      <Link className="font-semibold underline" href="/setup">Open guided setup</Link>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            These defaults apply to new households. Existing households keep their currency and reporting timezone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Install app</CardTitle>
          <CardDescription>
            Add Aledgra to your home screen for a faster, offline-capable
            experience.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <InstallPrompt className="w-full" label="Install Aledgra" />
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <Smartphone className="mt-0.5 size-4 shrink-0" />
            On iOS Safari, tap the Share menu and choose “Add to Home Screen”.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Pick a theme. System matches your device automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>
    </div>
  )
}
