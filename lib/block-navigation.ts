// Pure keyboard-navigation helpers for the block editor (client-safe).

import { BLOCK_TEXT_MAX_LENGTH } from "@/lib/block-content"

export type Direction = "previous" | "next"

type Caret = { value: string; selectionStart: number; selectionEnd: number }

type Modifiers = {
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

/** Modified arrows (selecting, word or line jumps) keep their usual meaning. */
export function hasModifier(e: Modifiers): boolean {
  return e.shiftKey || e.altKey || e.ctrlKey || e.metaKey
}

/**
 * Which way an arrow key moves focus from a divider, which holds no text:
 * Up or Left to the previous block, Down or Right to the next.
 */
export function dividerArrowDirection(key: string): Direction | null {
  switch (key) {
    case "ArrowUp":
    case "ArrowLeft":
      return "previous"
    case "ArrowDown":
    case "ArrowRight":
      return "next"
    default:
      return null
  }
}

/**
 * Whether an arrow key should move focus out of a text field, and which
 * way: Up from its first line, Down from its last, Left from its very start
 * and Right from its very end. Never while text is selected.
 */
export function arrowDirection(key: string, field: Caret): Direction | null {
  const { value, selectionStart, selectionEnd } = field
  if (selectionStart !== selectionEnd) return null
  switch (key) {
    case "ArrowUp":
      return value.lastIndexOf("\n", selectionStart - 1) === -1
        ? "previous"
        : null
    case "ArrowDown":
      return value.indexOf("\n", selectionStart) === -1 ? "next" : null
    case "ArrowLeft":
      return selectionStart === 0 ? "previous" : null
    case "ArrowRight":
      return selectionStart === value.length ? "next" : null
    default:
      return null
  }
}

/** The block just before or after `id` in a list, if any. */
export function blockBeside<T extends { id: string }>(
  blocks: readonly T[],
  id: string,
  direction: Direction
): T | undefined {
  const index = blocks.findIndex((b) => b.id === id)
  if (index === -1) return undefined
  return blocks[direction === "previous" ? index - 1 : index + 1]
}

/** The text either side of the caret (a selection is dropped) for Enter. */
export function splitText(field: Caret): { before: string; after: string } {
  return {
    before: field.value.slice(0, field.selectionStart),
    after: field.value.slice(field.selectionEnd),
  }
}

/**
 * One block's text appended to the one above it, with the caret where they
 * meet; null if the result would be longer than a block may hold.
 */
export function mergeTexts(
  above: string,
  below: string
): { text: string; caret: number } | null {
  const text = above + below
  if (text.length > BLOCK_TEXT_MAX_LENGTH) return null
  return { text, caret: above.length }
}
