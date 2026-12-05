import type { Metadata } from "next"

import { AccountCard } from "@/app/(app)/app/account-card"
import { PagesCard } from "@/app/(app)/app/pages-card"
import { WorkspacesCard } from "@/app/(app)/app/workspaces-card"
import { listPagesForWorkspace } from "@/lib/pages"
import { requireUser } from "@/lib/session"
import {
  ensurePersonalWorkspace,
  getWorkspaceSwitcherState,
} from "@/lib/workspaces"

export const metadata: Metadata = {
  title: "Dashboard",
}

export default async function DashboardPage() {
  // Re-checked here (cached per request) rather than trusting the layout.
  const user = await requireUser("/app")
  const firstName = user.name.split(" ")[0] || user.name

  // Sign-up creates the personal workspace; this backfills users who signed
  // up before workspaces existed or whose sign-up hook failed.
  await ensurePersonalWorkspace(user)
  const { workspaces, activeWorkspaceId } = await getWorkspaceSwitcherState(
    user.id
  )
  const pages = activeWorkspaceId
    ? await listPagesForWorkspace(user.id, activeWorkspaceId)
    : []

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-medium tracking-tight">Hi, {firstName}</h1>
        <p className="text-sm text-muted-foreground">
          You&apos;re signed in with GitHub.
        </p>
      </div>
      <PagesCard pages={pages} />
      <WorkspacesCard workspaces={workspaces} />
      <AccountCard />
    </div>
  )
}
