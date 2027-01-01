import "server-only"

import { pageVisibleTo } from "@/lib/pages"
import { prisma } from "@/lib/prisma"
import {
  type ContentMatch,
  contentMatches,
  QUICK_FIND_LIMIT,
  queryWords,
} from "@/lib/quick-find"

/** The most blocks one search reads from the database. */
export const BLOCK_SEARCH_SCAN_LIMIT = 200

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
  const blocks = await prisma.block.findMany({
    where: {
      page: { workspaceId, ...pageVisibleTo(userId) },
      AND: words.map((word) => ({
        content: { contains: word, mode: "insensitive" as const },
      })),
    },
    select: { pageId: true, content: true },
    orderBy: [
      { page: { createdAt: "asc" } },
      { position: "asc" },
      { createdAt: "asc" },
    ],
    take: BLOCK_SEARCH_SCAN_LIMIT,
  })
  // The database matched the raw text; this re-checks what's visible (no
  // mark or link syntax) and builds the snippets.
  return contentMatches(blocks, query).slice(0, QUICK_FIND_LIMIT)
}
