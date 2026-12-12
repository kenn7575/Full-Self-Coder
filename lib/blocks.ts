import "server-only"

import type { BlockSummary, BlockType } from "@/lib/block-content"
import { positionBetween } from "@/lib/block-position"
import { prisma } from "@/lib/prisma"

/** Restricts a page query to workspaces the user is a member of. */
function pageVisibleTo(userId: string) {
  return { workspace: { members: { some: { userId } } } }
}

const blockSummary = {
  id: true,
  type: true,
  content: true,
  checked: true,
} as const
// createdAt breaks ties if two blocks ever land on the same position.
const blockOrder = [{ position: "asc" as const }, { createdAt: "asc" as const }]

/** A visible page's blocks in display order; empty if it isn't visible. */
export async function listBlocksForPage(
  userId: string,
  pageId: string
): Promise<BlockSummary[]> {
  return prisma.block.findMany({
    where: { pageId, page: pageVisibleTo(userId) },
    select: blockSummary,
    orderBy: blockOrder,
  })
}

/**
 * Creates an empty block (text unless `type` says otherwise, e.g. the next
 * list item) on a page the user can see, directly after `afterBlockId`, or
 * at the end of the page when it is null. Returns null (and creates nothing)
 * if the page isn't visible or the block isn't on it.
 */
export async function createTextBlock(
  userId: string,
  pageId: string,
  afterBlockId: string | null,
  type: BlockType = "text"
): Promise<BlockSummary | null> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true },
  })
  if (!page) return null
  const blocks = await prisma.block.findMany({
    where: { pageId },
    select: { id: true, position: true },
    orderBy: blockOrder,
  })
  let index = blocks.length - 1
  if (afterBlockId !== null) {
    index = blocks.findIndex((b) => b.id === afterBlockId)
    if (index === -1) return null
  }
  const position = positionBetween(
    blocks[index]?.position ?? null,
    blocks[index + 1]?.position ?? null
  )
  return prisma.block.create({
    data: { pageId, type, content: "", position },
    select: blockSummary,
  })
}

/** Sets a visible block's text. Returns false if it isn't visible. */
export async function updateBlockText(
  userId: string,
  blockId: string,
  content: string
): Promise<boolean> {
  const { count } = await prisma.block.updateMany({
    where: { id: blockId, page: pageVisibleTo(userId) },
    data: { content },
  })
  return count > 0
}

/**
 * Changes a visible block's type, saving its text in the same write so the
 * two never disagree. Clears the checkmark, so a block that becomes a to-do
 * starts unticked. Returns false if it isn't visible.
 */
export async function turnBlockInto(
  userId: string,
  blockId: string,
  type: BlockType,
  content: string
): Promise<boolean> {
  const { count } = await prisma.block.updateMany({
    where: { id: blockId, page: pageVisibleTo(userId) },
    data: { type, content, checked: false },
  })
  return count > 0
}

/** Ticks or unticks a visible to-do block. Returns false if there is none. */
export async function setBlockChecked(
  userId: string,
  blockId: string,
  checked: boolean
): Promise<boolean> {
  const { count } = await prisma.block.updateMany({
    where: { id: blockId, type: "to_do", page: pageVisibleTo(userId) },
    data: { checked },
  })
  return count > 0
}

/** Deletes a visible block. Returns false if it isn't visible. */
export async function deleteBlock(
  userId: string,
  blockId: string
): Promise<boolean> {
  const { count } = await prisma.block.deleteMany({
    where: { id: blockId, page: pageVisibleTo(userId) },
  })
  return count > 0
}
