// Pure trash helpers, safe to import from client components.

import { pageDescendantIds } from "@/lib/page-tree"

export type TrashedPageInput = {
  id: string
  parentId: string | null
  trashedAt: Date
}

/** Whether two trashed pages went to trash in the same "Move to trash". */
function sameBatch(a: TrashedPageInput, b: TrashedPageInput) {
  return a.trashedAt.getTime() === b.trashedAt.getTime()
}

/**
 * The pages a user moved to trash, keeping input order: every trashed page
 * except the sub-pages that went to trash along with their parent (they
 * share its `trashedAt`). A sub-page trashed on its own earlier is listed too.
 */
export function trashRoots<T extends TrashedPageInput>(pages: T[]): T[] {
  const byId = new Map(pages.map((page) => [page.id, page]))
  return pages.filter((page) => {
    const parent = page.parentId ? byId.get(page.parentId) : undefined
    return !parent || !sameBatch(parent, page)
  })
}

/**
 * Ids of a trashed page and the sub-pages trashed together with it, so they
 * can be restored or deleted as one. Sub-pages trashed separately (and
 * everything under them) are left out. Empty if the page isn't listed.
 */
export function trashBatchIds(
  pages: TrashedPageInput[],
  pageId: string
): string[] {
  const page = pages.find((p) => p.id === pageId)
  if (!page) return []
  const batch = pages.filter((p) => sameBatch(p, page))
  return [page.id, ...pageDescendantIds(batch, page.id)]
}
