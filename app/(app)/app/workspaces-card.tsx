import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { WorkspaceSummary } from "@/lib/workspaces"

const roleLabels: Record<WorkspaceSummary["role"], string> = {
  OWNER: "Owner",
  MEMBER: "Member",
}

/** Lists the workspaces the signed-in user belongs to. */
export function WorkspacesCard({
  workspaces,
}: {
  workspaces: WorkspaceSummary[]
}) {
  return (
    <section aria-labelledby="workspaces-title" className="max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="workspaces-title">Workspaces</h2>
          </CardTitle>
          <CardDescription>Workspaces you belong to.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y">
            {workspaces.map((workspace) => (
              <li
                key={workspace.id}
                className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
              >
                <span className="truncate text-sm font-medium">
                  {workspace.name}
                </span>
                <Badge variant="secondary">{roleLabels[workspace.role]}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
