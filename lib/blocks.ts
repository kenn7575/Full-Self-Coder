import "server-only"

import {
  type BlockSummary,
  type BlockType,
  treeOrder,
} from "@/lib/block-content"
import { type DropPlacement, movedBlockPlace } from "@/lib/block-move"
import { positionBetween } from "@/lib/block-position"
import { pageVisibleTo } from "@/lib/pages"
import { prisma } from "@/lib/prisma"

const blockSummary = {
  id: true,
  type: true,
  content: true,
  checked: true,
  parentId: true,
} as const
// createdAt breaks ties if two blocks ever land on the same position.
const blockOrder = [{ position: "asc" as const }, { createdAt: "asc" as const }]

/**
 * A visible page's blocks in reading order (each block followed by the
 * blocks nested inside it); empty if the page isn't visible.
 */
export async function listBlocksForPage(
  userId: string,
  pageId: string
): Promise<BlockSummary[]> {
  const blocks = await prisma.block.findMany({
    where: { pageId, page: pageVisibleTo(userId) },
    select: blockSummary,
    orderBy: blockOrder,
  })
  return treeOrder(blocks)
}

/**
 * Creates an empty block (text unless `type` says otherwise, e.g. the next
 * list item) on a page the user can see. With `insideBlockId` it becomes the
 * first block nested inside that block (a toggle's first child). Otherwise
 * it goes directly after `afterBlockId`, at the same nesting level, or at
 * the end of the page when that is null. It holds `content` (empty unless
 * given). Returns null (and creates nothing) if the page isn't visible or a
 * given block isn't on it.
 */
export async function createTextBlock(
  userId: string,
  pageId: string,
  afterBlockId: string | null,
  type: BlockType = "text",
  insideBlockId: string | null = null,
  content = ""
): Promise<BlockSummary | null> {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...pageVisibleTo(userId) },
    select: { id: true },
  })
  if (!page) return null
  const blocks = await prisma.block.findMany({
    where: { pageId },
    select: { id: true, position: true, parentId: true },
    orderBy: blockOrder,
  })
  const childrenOf = (parentId: string | null) =>
    blocks.filter((b) => (b.parentId ?? null) === parentId)

  let parentId: string | null = null
  let before: number | null
  let after: number | null
  if (insideBlockId !== null) {
    if (!blocks.some((b) => b.id === insideBlockId)) return null
    parentId = insideBlockId
    before = null
    after = childrenOf(parentId)[0]?.position ?? null
  } else if (afterBlockId !== null) {
    const anchor = blocks.find((b) => b.id === afterBlockId)
    if (!anchor) return null
    parentId = anchor.parentId ?? null
    const siblings = childrenOf(parentId)
    const index = siblings.indexOf(anchor)
    before = anchor.position
    after = siblings[index + 1]?.position ?? null
  } else {
    before = childrenOf(null).at(-1)?.position ?? null
    after = null
  }
  return prisma.block.create({
    data: {
      pageId,
      parentId,
      type,
      content,
      position: positionBetween(before, after),
    },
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

/**
 * Moves a visible block (and everything nested in it) directly before or
 * after `targetId` on the same page, at the target's nesting level.
 * Returns false (and moves nothing) if the block isn't visible, the target
 * isn't on its page, or the target is the block or inside it.
 */
export async function moveBlock(
  userId: string,
  blockId: string,
  targetId: string,
  placement: DropPlacement
): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: { id: blockId, page: pageVisibleTo(userId) },
    select: { pageId: true },
  })
  if (!block) return false
  const blocks = await prisma.block.findMany({
    where: { pageId: block.pageId },
    select: { id: true, position: true, parentId: true },
    orderBy: blockOrder,
  })
  const place = movedBlockPlace(blocks, blockId, targetId, placement)
  if (!place) return false
  const { count } = await prisma.block.updateMany({
    where: { id: blockId, pageId: block.pageId },
    data: place,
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
