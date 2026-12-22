// Pure helpers for moving a block (with everything nested in it) next to
// another block, safe to import from client components.

import { insertionIndexAfter } from "@/lib/block-content"
import type { Direction } from "@/lib/block-navigation"
import { positionBetween } from "@/lib/block-position"

/** Where a dragged block lands relative to the block it is dropped on. */
export type DropPlacement = "before" | "after"

export function isDropPlacement(value: unknown): value is DropPlacement {
  return value === "before" || value === "after"
}

type TreeBlock = { id: string; parentId: string | null }

/**
 * Whether `targetId` is the block `id` itself or nested anywhere inside it,
 * so dropping `id` there would put it inside itself.
 */
export function wouldMoveInsideItself(
  blocks: readonly TreeBlock[],
  id: string,
  targetId: string
): boolean {
  const parentOf = new Map(blocks.map((b) => [b.id, b.parentId]))
  const seen = new Set<string>()
  let current: string | null | undefined = targetId
  while (current && !seen.has(current)) {
    if (current === id) return true
    seen.add(current)
    current = parentOf.get(current)
  }
  return false
}

/**
 * A `treeOrder` list with block `id` and its nested blocks moved before or
 * after `targetId`, at the target's nesting level (the moved block takes
 * the target's parent). "after" means past the target's own nested blocks.
 * Null when there is nothing to move: a block is missing, the target is the
 * block or inside it, or the block is already there.
 */
export function moveBlockInList<T extends TreeBlock>(
  blocks: readonly T[],
  id: string,
  targetId: string,
  placement: DropPlacement
): T[] | null {
  const start = blocks.findIndex((b) => b.id === id)
  const target = blocks.find((b) => b.id === targetId)
  if (start === -1 || !target) return null
  if (wouldMoveInsideItself(blocks, id, targetId)) return null

  const end = insertionIndexAfter(blocks, id)
  const [moved, ...nested] = blocks.slice(start, end)
  const rest = [...blocks.slice(0, start), ...blocks.slice(end)]
  const index =
    placement === "before"
      ? rest.findIndex((b) => b.id === targetId)
      : insertionIndexAfter(rest, targetId)
  const result = [
    ...rest.slice(0, index),
    { ...moved, parentId: target.parentId },
    ...nested,
    ...rest.slice(index),
  ]
  const unchanged = result.every(
    (b, i) => b.id === blocks[i].id && b.parentId === blocks[i].parentId
  )
  return unchanged ? null : result
}

/**
 * Where block `id` goes when moved one step up ("previous") or down
 * ("next") among its siblings: before the sibling above it, or after the
 * sibling below it (past that sibling's nested blocks). Null at either end
 * or when the block is missing.
 */
export function siblingMoveTarget(
  blocks: readonly TreeBlock[],
  id: string,
  direction: Direction
): { targetId: string; placement: DropPlacement } | null {
  const block = blocks.find((b) => b.id === id)
  if (!block) return null
  const siblings = blocks.filter((b) => b.parentId === block.parentId)
  const index = siblings.indexOf(block)
  const target = siblings[direction === "previous" ? index - 1 : index + 1]
  if (!target) return null
  return {
    targetId: target.id,
    placement: direction === "previous" ? "before" : "after",
  }
}

type Keystroke = {
  key: string
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

/**
 * Which way Ctrl/Cmd+Shift+Up or Down moves the focused block; null for
 * any other keystroke.
 */
export function moveStepKey(e: Keystroke): Direction | null {
  if (!e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey)) return null
  if (e.key === "ArrowUp") return "previous"
  if (e.key === "ArrowDown") return "next"
  return null
}

/**
 * The parent and position block `id` gets when dropped before or after
 * `targetId`. `blocks` are a page's blocks sorted by position. Null when a
 * block is missing or the target is the block or inside it.
 */
export function movedBlockPlace(
  blocks: readonly (TreeBlock & { position: number })[],
  id: string,
  targetId: string,
  placement: DropPlacement
): { parentId: string | null; position: number } | null {
  const target = blocks.find((b) => b.id === targetId)
  if (!blocks.some((b) => b.id === id) || !target) return null
  if (wouldMoveInsideItself(blocks, id, targetId)) return null

  const parentId = target.parentId
  const siblings = blocks.filter((b) => b.parentId === parentId && b.id !== id)
  const index = siblings.indexOf(target)
  const [before, after] =
    placement === "before"
      ? [siblings[index - 1]?.position ?? null, target.position]
      : [target.position, siblings[index + 1]?.position ?? null]
  return { parentId, position: positionBetween(before, after) }
}
