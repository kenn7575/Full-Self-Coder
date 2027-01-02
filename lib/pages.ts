import "server-only"

import { pageDescendantIds } from "@/lib/page-tree"
import { prisma } from "@/lib/prisma"
import { trashBatchIds, trashRoots, type TrashedPageInput } from "@/lib/trash"

export type PageSummary = {
  id: string
  title: string
  // A single emoji, or null for no icon.
  icon: string | null
  parentId: string | null
}

/**
 * Restricts a page query to live (not trashed) pages in workspaces the user
 * is a member of.
 */
export function pageVisibleTo(userId: string) {
  return { trashedAt: null, workspace: { members: { some: { userId } } } }
}

/**
 * Creates an untitled page in `workspaceId`. Returns null (and creates
 * nothing) if the user is not a member of that workspace.
 */
export async function createPage(userId: string, workspaceId: string) {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { id: true },
  })
  if (!membership) return null
  return prisma.page.create({
    data: { workspaceId, createdById: userId, title: "" },
  })
}

/**
 * Creates an untitled sub-page under `parentId`, in the parent's workspace.
 * Returns null (and creates nothing) if the parent isn't visible to the user.
 */
export async function createSubPage(userId: string, parentId: string) {
  const parent = await prisma.page.findFirst({
    where: { id: parentId, ...pageVisibleTo(userId) },
    select: { id: true, workspaceId: true },
  })
  if (!parent) return null
  return prisma.page.create({
    data: {
      workspaceId: parent.workspaceId,
      parentId: parent.id,
      createdById: userId,
      title: "",
    },
  })
}

/** The page, if it exists in one of the user's workspaces; otherwise null. */
export async function getPageForUser(userId: string, pageId: string) {
  return prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true, workspaceId: true, title: true, icon: true },
  })
}

/** Pages in a workspace the user belongs to, oldest first. */
export async function listPagesForWorkspace(
  userId: string,
  workspaceId: string
): Promise<PageSummary[]> {
  return prisma.page.findMany({
    where: { workspaceId, ...pageVisibleTo(userId) },
    select: { id: true, title: true, icon: true, parentId: true },
    orderBy: { createdAt: "asc" },
  })
}

/** Renames a page the user can see. Returns false if it isn't visible. */
export async function renamePage(
  userId: string,
  pageId: string,
  title: string
): Promise<boolean> {
  const { count } = await prisma.page.updateMany({
    where: { id: pageId, ...pageVisibleTo(userId) },
    data: { title },
  })
  return count > 0
}

/**
 * Sets (or, with null, removes) the emoji icon of a page the user can see.
 * Returns false if it isn't visible. Validate with `parsePageIcon` first.
 */
export async function setPageIcon(
  userId: string,
  pageId: string,
  icon: string | null
): Promise<boolean> {
  const { count } = await prisma.page.updateMany({
    where: { id: pageId, ...pageVisibleTo(userId) },
    data: { icon },
  })
  return count > 0
}

export type MovePageResult = "moved" | "not-found" | "invalid-parent"

/**
 * Moves a page the user can see under `parentId`, or to the top level when
 * `parentId` is null. The new parent must be in the page's workspace and must
 * not be the page itself or one of its descendants (that would make a cycle).
 */
export async function movePage(
  userId: string,
  pageId: string,
  parentId: string | null
): Promise<MovePageResult> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true, workspaceId: true },
  })
  if (!page) return "not-found"
  if (parentId !== null) {
    if (parentId === page.id) return "invalid-parent"
    // The user can see the page, so they are a member of its workspace.
    const workspacePages = await liveWorkspacePages(page.workspaceId)
    if (!workspacePages.some((p) => p.id === parentId)) return "invalid-parent"
    if (pageDescendantIds(workspacePages, page.id).has(parentId)) {
      return "invalid-parent"
    }
  }
  const { count } = await prisma.page.updateMany({
    where: { id: pageId, ...pageVisibleTo(userId) },
    data: { parentId },
  })
  return count > 0 ? "moved" : "not-found"
}

/** Ids and parents of every live page in a workspace. */
function liveWorkspacePages(workspaceId: string) {
  return prisma.page.findMany({
    where: { workspaceId, trashedAt: null },
    select: { id: true, parentId: true },
  })
}

/**
 * Moves a page the user can see, and every live page nested under it, to
 * trash. They all share one `trashedAt` so they can be restored together.
 * Nothing is deleted. Returns false if the page isn't visible.
 */
export async function trashPage(
  userId: string,
  pageId: string
): Promise<boolean> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true, workspaceId: true },
  })
  if (!page) return false
  const workspacePages = await liveWorkspacePages(page.workspaceId)
  const ids = [page.id, ...pageDescendantIds(workspacePages, page.id)]
  const { count } = await prisma.page.updateMany({
    where: { id: { in: ids }, trashedAt: null },
    data: { trashedAt: new Date() },
  })
  return count > 0
}

/** Restricts a page query to trashed pages in the user's workspaces. */
function trashVisibleTo(userId: string) {
  return {
    trashedAt: { not: null },
    workspace: { members: { some: { userId } } },
  }
}

/** Ids, parents and trash times of every trashed page in a workspace. */
async function trashedWorkspacePages(
  workspaceId: string
): Promise<TrashedPageInput[]> {
  const pages = await prisma.page.findMany({
    where: { workspaceId, trashedAt: { not: null } },
    select: { id: true, parentId: true, trashedAt: true },
  })
  return pages.flatMap(({ trashedAt, ...page }) =>
    trashedAt ? [{ ...page, trashedAt }] : []
  )
}

export type TrashedPage = { id: string; title: string; trashedAt: Date }

/**
 * The pages moved to trash in a workspace the user belongs to, most recently
 * trashed first. Sub-pages that went to trash with their parent are left
 * out: they come back (or go) with it.
 */
export async function listTrashedPages(
  userId: string,
  workspaceId: string
): Promise<TrashedPage[]> {
  const pages = await prisma.page.findMany({
    where: { workspaceId, ...trashVisibleTo(userId) },
    select: { id: true, title: true, parentId: true, trashedAt: true },
    orderBy: { trashedAt: "desc" },
  })
  const trashed = pages.flatMap(({ trashedAt, ...page }) =>
    trashedAt ? [{ ...page, trashedAt }] : []
  )
  return trashRoots(trashed).map(({ id, title, trashedAt }) => ({
    id,
    title,
    trashedAt,
  }))
}

/**
 * Brings a trashed page back, with the sub-pages that went to trash with it.
 * If its parent is still in trash (or gone), it comes back at the top level.
 * Returns false if the page isn't in the user's trash.
 */
export async function restorePage(
  userId: string,
  pageId: string
): Promise<boolean> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...trashVisibleTo(userId) },
    select: { id: true, workspaceId: true, parentId: true },
  })
  if (!page) return false
  const ids = trashBatchIds(
    await trashedWorkspacePages(page.workspaceId),
    page.id
  )
  const parentIsLive =
    page.parentId === null ||
    (await prisma.page.count({
      where: { id: page.parentId, trashedAt: null },
    })) > 0
  const [{ count }] = await prisma.$transaction([
    prisma.page.updateMany({
      where: { id: { in: ids }, trashedAt: { not: null } },
      data: { trashedAt: null },
    }),
    ...(parentIsLive
      ? []
      : [
          prisma.page.updateMany({
            where: { id: page.id },
            data: { parentId: null },
          }),
        ]),
  ])
  return count > 0
}

/**
 * Permanently deletes a trashed page, the sub-pages trashed with it and all
 * their blocks. Sub-pages trashed separately stay in trash, moved to the top
 * level. Returns false if the page isn't in the user's trash.
 */
export async function deletePageForever(
  userId: string,
  pageId: string
): Promise<boolean> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...trashVisibleTo(userId) },
    select: { id: true, workspaceId: true },
  })
  if (!page) return false
  const ids = trashBatchIds(
    await trashedWorkspacePages(page.workspaceId),
    page.id
  )
  // Deleting a page cascades to its children, so detach the ones that
  // aren't part of this deletion first.
  const [, { count }] = await prisma.$transaction([
    prisma.page.updateMany({
      where: { parentId: { in: ids }, id: { notIn: ids } },
      data: { parentId: null },
    }),
    prisma.page.deleteMany({
      where: { id: { in: ids }, trashedAt: { not: null } },
    }),
  ])
  return count > 0
}
