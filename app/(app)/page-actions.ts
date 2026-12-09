"use server"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"

import { parsePageTitle } from "@/lib/page-title"
import {
  createPage,
  createSubPage,
  deletePage,
  movePage,
  renamePage,
} from "@/lib/pages"
import { requireUser } from "@/lib/session"
import { getWorkspaceSwitcherState } from "@/lib/workspaces"

/** Creates an untitled page in the user's active workspace and opens it. */
export async function createPageAction() {
  const user = await requireUser()
  const { activeWorkspaceId } = await getWorkspaceSwitcherState(user.id)
  const page = activeWorkspaceId
    ? await createPage(user.id, activeWorkspaceId)
    : null
  if (!page) throw new Error("Workspace not found")
  // The sidebar page tree lives in the shared (app) layout, which a redirect
  // alone would keep as-is; refresh so it lists the new page.
  refresh()
  redirect(`/app/p/${page.id}`)
}

/** Creates an untitled sub-page under a page the user can see and opens it. */
export async function createSubPageAction(parentId: string) {
  const user = await requireUser()
  if (typeof parentId !== "string" || !parentId) {
    throw new Error("Page not found")
  }
  const page = await createSubPage(user.id, parentId)
  if (!page) throw new Error("Page not found")
  // Refresh the shared layout so the sidebar page tree nests the new page.
  refresh()
  redirect(`/app/p/${page.id}`)
}

export type RenamePageResult = { error?: string }

/**
 * Renames a page. Visibility is enforced by `renamePage`, which only matches
 * pages in the caller's workspaces.
 */
export async function renamePageAction(
  pageId: string,
  title: string
): Promise<RenamePageResult> {
  const user = await requireUser()
  if (typeof pageId !== "string" || !pageId) throw new Error("Page not found")
  const parsed = parsePageTitle(title)
  if ("error" in parsed) return { error: parsed.error }
  const renamed = await renamePage(user.id, pageId, parsed.title)
  if (!renamed) throw new Error("Page not found")
  refresh()
  return {}
}

export type MovePageActionResult = { error?: string }

/**
 * Moves a page under `parentId`, or to the top level when it is null.
 * Visibility and cycle checks are enforced by `movePage`.
 */
export async function movePageAction(
  pageId: string,
  parentId: string | null
): Promise<MovePageActionResult> {
  const user = await requireUser()
  if (typeof pageId !== "string" || !pageId) throw new Error("Page not found")
  if (parentId !== null && (typeof parentId !== "string" || !parentId)) {
    throw new Error("Page not found")
  }
  const result = await movePage(user.id, pageId, parentId)
  if (result === "not-found") throw new Error("Page not found")
  if (result === "invalid-parent") {
    return { error: "The page can't be moved there." }
  }
  // Refresh the shared layout so the sidebar tree and breadcrumbs update.
  refresh()
  return {}
}

/** Deletes a page the user can see and returns to the dashboard. */
export async function deletePageAction(pageId: string) {
  const user = await requireUser()
  if (typeof pageId !== "string" || !pageId) throw new Error("Page not found")
  const deleted = await deletePage(user.id, pageId)
  if (!deleted) throw new Error("Page not found")
  // Refresh the shared layout so the sidebar page tree drops the page.
  refresh()
  redirect("/app")
}
