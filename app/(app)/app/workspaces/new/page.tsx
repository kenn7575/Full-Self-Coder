import type { Metadata } from "next"

import { NewWorkspaceForm } from "@/app/(app)/app/workspaces/new/new-workspace-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireUser } from "@/lib/session"

export const metadata: Metadata = {
  title: "New workspace",
}

export default async function NewWorkspacePage() {
  await requireUser("/app/workspaces/new")

  return (
    <div className="max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>New workspace</h1>
          </CardTitle>
          <CardDescription>
            A separate space for a team or project. You&apos;ll be its owner.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NewWorkspaceForm />
        </CardContent>
      </Card>
    </div>
  )
}
