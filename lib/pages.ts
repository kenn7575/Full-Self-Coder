import "server-only"

import { pageDescendantIds } from "@/lib/page-tree"
import { prisma } from "@/lib/prisma"

export type PageSummary = {
  id: string
  title: string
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
    select: { id: true, workspaceId: true, title: true },
  })
}

/** Pages in a workspace the user belongs to, oldest first. */
export async function listPagesForWorkspace(
  userId: string,
  workspaceId: string
): Promise<PageSummary[]> {
  return prisma.page.findMany({
    where: { workspaceId, ...pageVisibleTo(userId) },
    select: { id: true, title: true, parentId: true },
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
