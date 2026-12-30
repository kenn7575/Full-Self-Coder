import type { Metadata } from "next"
import { Trash2Icon } from "lucide-react"

import { TrashItem } from "@/components/pages/trash-item"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { listTrashedPages } from "@/lib/pages"
import { requireUser } from "@/lib/session"
import { getWorkspaceSwitcherState } from "@/lib/workspaces"

export const metadata: Metadata = {
  title: "Trash",
}

// Fixed locale and zone so the label is the same wherever it's rendered.
const trashedFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
})

/** Pages moved to trash in the active workspace. */
export default async function TrashPage() {
  // Re-checked here (cached per request) rather than trusting the layout.
  const user = await requireUser("/app/trash")
  const { activeWorkspaceId } = await getWorkspaceSwitcherState(user.id)
  const pages = activeWorkspaceId
    ? await listTrashedPages(user.id, activeWorkspaceId)
    : []

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-medium tracking-tight">Trash</h1>
        <p className="text-sm text-muted-foreground">
          Restore a page to bring it back with its sub-pages, or delete it
          forever.
        </p>
      </div>
      {pages.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trash2Icon />
            </EmptyMedia>
            <EmptyTitle>Trash is empty</EmptyTitle>
            <EmptyDescription>
              Pages you move to trash show up here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul aria-label="Trashed pages" className="flex flex-col">
          {pages.map((page) => (
            <TrashItem
              key={page.id}
              pageId={page.id}
              title={page.title}
              trashedAt={page.trashedAt.toISOString()}
              trashedLabel={`${trashedFormat.format(page.trashedAt)} UTC`}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
