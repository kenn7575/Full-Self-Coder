import "server-only"

import { pageVisibleTo } from "@/lib/pages"
import { prisma } from "@/lib/prisma"
import {
  type ContentMatch,
  contentMatches,
  QUICK_FIND_LIMIT,
  queryWords,
} from "@/lib/quick-find"

/**
 * The most pages one search reads blocks from. Pages are picked one row per
 * page, so a long page with many matching blocks takes a single slot. A page
 * whose text matches only through mark or link syntax still takes a slot and
 * is then dropped, so this is twice QUICK_FIND_LIMIT to leave room for those.
 */
export const BLOCK_SEARCH_PAGE_LIMIT = QUICK_FIND_LIMIT * 2

/**
 * Pages in `workspaceId` with a block whose text contains every word of
 * `query` (case-insensitive), oldest page first, one snippet per page.
 * Only the user's live (not trashed) pages are searched, so a workspace the
 * user isn't a member of yields nothing.
 */
export async function searchBlockContent(
  userId: string,
  workspaceId: string,
  query: string
): Promise<ContentMatch[]> {
  const words = queryWords(query)
  if (words.length === 0) return []
  const blockMatches = words.map((word) => ({
    content: { contains: word, mode: "insensitive" as const },
  }))
  const pages = await prisma.page.findMany({
    where: {
      workspaceId,
      ...pageVisibleTo(userId),
      blocks: { some: { AND: blockMatches } },
    },
    select: { id: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: BLOCK_SEARCH_PAGE_LIMIT,
  })
  if (pages.length === 0) return []
  const blocks = await prisma.block.findMany({
    where: { pageId: { in: pages.map((p) => p.id) }, AND: blockMatches },
    select: { pageId: true, content: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  })
  // Group by page, in page order, so the first match of each page wins.
  const order = new Map(pages.map((p, index) => [p.id, index]))
  const sorted = blocks.toSorted(
    (a, b) => (order.get(a.pageId) ?? 0) - (order.get(b.pageId) ?? 0)
  )
  // The database matched the raw text; this re-checks what's visible (no
  // mark or link syntax) and builds the snippets.
  return contentMatches(sorted, query).slice(0, QUICK_FIND_LIMIT)
}
