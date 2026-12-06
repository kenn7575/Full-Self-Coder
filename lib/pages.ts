import "server-only"

import { prisma } from "@/lib/prisma"

export type PageSummary = {
  id: string
  title: string
  parentId: string | null
}

/** Restricts a page query to workspaces the user is a member of. */
function visibleTo(userId: string) {
  return { workspace: { members: { some: { userId } } } }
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
    where: { id: parentId, ...visibleTo(userId) },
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
    where: { id: pageId, ...visibleTo(userId) },
    select: { id: true, workspaceId: true, title: true },
  })
}

/** Pages in a workspace the user belongs to, oldest first. */
export async function listPagesForWorkspace(
  userId: string,
  workspaceId: string
): Promise<PageSummary[]> {
  return prisma.page.findMany({
    where: { workspaceId, ...visibleTo(userId) },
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
    where: { id: pageId, ...visibleTo(userId) },
    data: { title },
  })
  return count > 0
}

/** Deletes a page the user can see. Returns false if it isn't visible. */
export async function deletePage(
  userId: string,
  pageId: string
): Promise<boolean> {
  const { count } = await prisma.page.deleteMany({
    where: { id: pageId, ...visibleTo(userId) },
  })
  return count > 0
}
