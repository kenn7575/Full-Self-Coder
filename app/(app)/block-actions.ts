"use server"

import { isId } from "@/lib/action-input"
import {
  type BlockSummary,
  type BlockType,
  isBlockType,
  parseBlockText,
} from "@/lib/block-content"
import { type DropPlacement, isDropPlacement } from "@/lib/block-move"
import {
  createTextBlock,
  deleteBlock,
  moveBlock,
  setBlockChecked,
  turnBlockInto,
  updateBlockText,
} from "@/lib/blocks"
import { requireUser } from "@/lib/session"

// The block editor keeps its own state, so these actions return data instead
// of refreshing the route (a refresh would reset text being typed).

/**
 * Creates an empty block on a page, after `afterBlockId` or at the end when
 * it is null. It is a text block unless `type` is given (e.g. the next list
 * item). With `insideBlockId` it is instead the first block nested inside
 * that one (a toggle's first child). With `content` it starts with that
 * text (the end of a block split by Enter). Visibility is enforced by
 * `createTextBlock`.
 */
export async function createTextBlockAction(
  pageId: string,
  afterBlockId: string | null,
  type: BlockType = "text",
  insideBlockId: string | null = null,
  content = ""
): Promise<BlockSummary> {
  const user = await requireUser()
  if (!isId(pageId)) throw new Error("Page not found")
  if (afterBlockId !== null && !isId(afterBlockId)) {
    throw new Error("Block not found")
  }
  if (insideBlockId !== null && !isId(insideBlockId)) {
    throw new Error("Block not found")
  }
  if (!isBlockType(type)) throw new Error("Invalid block type")
  const parsed = parseBlockText(content)
  if ("error" in parsed) throw new Error("Invalid text")
  const block = await createTextBlock(
    user.id,
    pageId,
    afterBlockId,
    type,
    insideBlockId,
    parsed.text
  )
  if (!block) throw new Error("Page not found")
  return block
}

export type UpdateBlockTextResult = { error?: string }

/** Saves a text block's content. */
export async function updateBlockTextAction(
  blockId: string,
  text: string
): Promise<UpdateBlockTextResult> {
  const user = await requireUser()
  if (!isId(blockId)) throw new Error("Block not found")
  const parsed = parseBlockText(text)
  if ("error" in parsed) return { error: parsed.error }
  const updated = await updateBlockText(user.id, blockId, parsed.text)
  if (!updated) throw new Error("Block not found")
  return {}
}

/** Turns a block into another type (e.g. a heading), saving its text too. */
export async function turnBlockIntoAction(
  blockId: string,
  type: string,
  text: string
): Promise<UpdateBlockTextResult> {
  const user = await requireUser()
  if (!isId(blockId)) throw new Error("Block not found")
  if (!isBlockType(type)) throw new Error("Invalid block type")
  const parsed = parseBlockText(text)
  if ("error" in parsed) return { error: parsed.error }
  const updated = await turnBlockInto(user.id, blockId, type, parsed.text)
  if (!updated) throw new Error("Block not found")
  return {}
}

/** Ticks or unticks a to-do block. */
export async function setBlockCheckedAction(blockId: string, checked: boolean) {
  const user = await requireUser()
  if (!isId(blockId)) throw new Error("Block not found")
  if (typeof checked !== "boolean") throw new Error("Invalid checked state")
  const updated = await setBlockChecked(user.id, blockId, checked)
  if (!updated) throw new Error("Block not found")
}

/**
 * Moves a block (with what's nested in it) directly before or after another
 * block on its page, at that block's nesting level.
 */
export async function moveBlockAction(
  blockId: string,
  targetId: string,
  placement: DropPlacement
) {
  const user = await requireUser()
  if (!isId(blockId) || !isId(targetId)) throw new Error("Block not found")
  if (!isDropPlacement(placement)) throw new Error("Invalid placement")
  const moved = await moveBlock(user.id, blockId, targetId, placement)
  if (!moved) throw new Error("Block not found")
}

/** Deletes a block. */
export async function deleteBlockAction(blockId: string) {
  const user = await requireUser()
  if (!isId(blockId)) throw new Error("Block not found")
  const deleted = await deleteBlock(user.id, blockId)
  if (!deleted) throw new Error("Block not found")
}
