"use client"

import { ChevronsUpDownIcon, PlusIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useOptimistic, useTransition } from "react"

import { switchWorkspaceAction } from "@/app/(app)/workspace-actions"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { WorkspaceSummary } from "@/lib/workspaces"

/** Initial shown in the workspace's square avatar, e.g. "Ada's workspace" -> "A". */
function workspaceInitial(name: string) {
  return (name.trim()[0] ?? "?").toUpperCase()
}

/**
 * Sidebar-header dropdown showing the active workspace. Picking another
 * workspace persists it as the active one (optimistically updating the
 * label); "Create workspace" opens the new-workspace form.
 */
export function WorkspaceSwitcher({
  workspaces,
  activeWorkspaceId,
}: {
  workspaces: WorkspaceSummary[]
  activeWorkspaceId: string | null
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [optimisticId, setOptimisticId] = useOptimistic(activeWorkspaceId)
  const active =
    workspaces.find((w) => w.id === optimisticId) ?? workspaces[0] ?? null
  const activeName = active?.name ?? "No workspace"

  function onSelect(workspaceId: string) {
    if (workspaceId === active?.id) return
    startTransition(async () => {
      setOptimisticId(workspaceId)
      await switchWorkspaceAction(workspaceId)
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Switch workspace, current: ${activeName}`}
        aria-busy={isPending}
        className="flex w-full min-w-0 items-center gap-2 rounded-md p-1.5 text-left text-sm outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-popup-open:bg-sidebar-accent"
      >
        <span
          aria-hidden
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-xs font-medium text-sidebar-primary-foreground"
        >
          {workspaceInitial(activeName)}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">
          {activeName}
        </span>
        <ChevronsUpDownIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={active?.id} onValueChange={onSelect}>
            {workspaces.map((workspace) => (
              <DropdownMenuRadioItem
                key={workspace.id}
                value={workspace.id}
                closeOnClick
              >
                <span
                  aria-hidden
                  className="flex size-5 shrink-0 items-center justify-center rounded-sm border text-[0.625rem] font-medium"
                >
                  {workspaceInitial(workspace.name)}
                </span>
                <span className="truncate">{workspace.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => router.push("/app/workspaces/new")}
          >
            <PlusIcon />
            Create workspace
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
