import "server-only"

import { prisma } from "@/lib/prisma"

export type PageSummary = { id: string; title: string }

export const PAGE_TITLE_MAX_LENGTH = 200

/** Title shown in the UI; an empty title reads "Untitled". */
export function displayPageTitle(title: string) {
  return title.trim() || "Untitled"
}

/** Validates a user-entered page title. Empty is allowed (untitled). */
export function parsePageTitle(
  raw: unknown
): { title: string } | { error: string } {
  if (typeof raw !== "string") return { error: "Invalid page title." }
  const title = raw.trim()
  if (title.length > PAGE_TITLE_MAX_LENGTH) {
    return { error: `Use ${PAGE_TITLE_MAX_LENGTH} characters or fewer.` }
  }
  return { title }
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
    select: { id: true, title: true },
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
