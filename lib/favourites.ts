import "server-only"

import { pageVisibleTo } from "@/lib/pages"
import { prisma } from "@/lib/prisma"

export type FavouritePage = {
  id: string
  title: string
}

/**
 * Adds a page the user can see to their favourites, or removes it. Both are
 * idempotent. Returns false (and changes nothing) if the page isn't visible.
 */
export async function setPageFavourite(
  userId: string,
  pageId: string,
  favourite: boolean
): Promise<boolean> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true },
  })
  if (!page) return false
  if (favourite) {
    await prisma.pageFavourite.upsert({
      where: { userId_pageId: { userId, pageId } },
      create: { userId, pageId },
      update: {},
    })
  } else {
    await prisma.pageFavourite.deleteMany({ where: { userId, pageId } })
  }
  return true
}

/** Whether the user has favourited the page. */
export async function isPageFavourite(
  userId: string,
  pageId: string
): Promise<boolean> {
  const favourite = await prisma.pageFavourite.findUnique({
    where: { userId_pageId: { userId, pageId } },
    select: { id: true },
  })
  return favourite !== null
}

/**
 * The user's favourite pages in a workspace, in the order they were
 * favourited. Pages the user can no longer see are left out.
 */
export async function listFavouritePages(
  userId: string,
  workspaceId: string
): Promise<FavouritePage[]> {
  const favourites = await prisma.pageFavourite.findMany({
    where: { userId, page: { workspaceId, ...pageVisibleTo(userId) } },
    select: { page: { select: { id: true, title: true } } },
    orderBy: { createdAt: "asc" },
  })
  return favourites.map((f) => f.page)
}
