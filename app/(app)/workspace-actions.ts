"use server"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"

import { isId } from "@/lib/action-input"
import { requireUser } from "@/lib/session"
import {
  createWorkspace,
  parseWorkspaceName,
  switchWorkspace,
} from "@/lib/workspaces"

/**
 * Makes one of the signed-in user's workspaces the active one. Membership is
 * enforced by `switchWorkspace`, which only updates the caller's own row.
 */
export async function switchWorkspaceAction(workspaceId: string) {
  const user = await requireUser()
  if (!isId(workspaceId)) throw new Error("Workspace not found")
  const switched = await switchWorkspace(user.id, workspaceId)
  if (!switched) throw new Error("Workspace not found")
  refresh()
}

export type CreateWorkspaceState = { error?: string; name?: string }

/** `useActionState` action behind the "New workspace" form. */
export async function createWorkspaceAction(
  _prev: CreateWorkspaceState,
  formData: FormData
): Promise<CreateWorkspaceState> {
  const user = await requireUser("/app/workspaces/new")
  const raw = formData.get("name")
  const parsed = parseWorkspaceName(raw)
  if ("error" in parsed) {
    return { error: parsed.error, name: typeof raw === "string" ? raw : "" }
  }
  await createWorkspace(user.id, parsed.name)
  // The switcher lives in the shared (app) layout, which a redirect alone
  // would keep as-is; refresh so it shows the new active workspace.
  refresh()
  redirect("/app")
}
