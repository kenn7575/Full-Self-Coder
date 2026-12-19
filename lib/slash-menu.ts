// Pure slash menu helpers, safe to import from client components.

import type { BlockType } from "@/lib/block-content"

export type SlashMenuItem = {
  type: BlockType
  label: string
  description: string
  /** The markdown shortcut that does the same, shown as a hint. */
  shortcut: string
}

/** What the slash menu offers, in the order it lists them. */
export const SLASH_MENU_ITEMS: readonly SlashMenuItem[] = [
  {
    type: "text",
    label: "Text",
    description: "Plain writing.",
    shortcut: "",
  },
  {
    type: "heading_1",
    label: "Heading 1",
    description: "Big section heading.",
    shortcut: "#",
  },
  {
    type: "heading_2",
    label: "Heading 2",
    description: "Medium section heading.",
    shortcut: "##",
  },
  {
    type: "heading_3",
    label: "Heading 3",
    description: "Small section heading.",
    shortcut: "###",
  },
  {
    type: "bulleted_list",
    label: "Bulleted list",
    description: "A simple bulleted list.",
    shortcut: "-",
  },
  {
    type: "numbered_list",
    label: "Numbered list",
    description: "A list with numbering.",
    shortcut: "1.",
  },
  {
    type: "to_do",
    label: "To-do list",
    description: "Track tasks with a checkbox.",
    shortcut: "[]",
  },
  {
    type: "toggle",
    label: "Toggle",
    description: "Show or hide what's inside.",
    shortcut: ">",
  },
  {
    type: "quote",
    label: "Quote",
    description: "Capture a quote.",
    shortcut: '"',
  },
  {
    type: "callout",
    label: "Callout",
    description: "Make writing stand out.",
    shortcut: "!",
  },
  {
    type: "divider",
    label: "Divider",
    description: "Visually divide blocks.",
    shortcut: "---",
  },
]

/**
 * If the character just before the caret is a slash that starts a word (at
 * the start of the text, or after a space or line break), its index; else
 * null. A slash inside a word ("and/or", "12/05") doesn't open the menu.
 */
export function slashJustTyped(value: string, caret: number): number | null {
  const index = caret - 1
  if (index < 0 || value[index] !== "/") return null
  if (index > 0 && !/\s/.test(value[index - 1])) return null
  return index
}

/**
 * Whether a menu opened by the slash at `slashIndex` stays open after an
 * edit: the slash is still there and the caret sits right after it.
 * Anything else (deleting the slash, moving away, typing more) closes it.
 */
export function slashMenuStillOpen(
  value: string,
  slashIndex: number,
  caret: number
): boolean {
  return value[slashIndex] === "/" && caret === slashIndex + 1
}

/** The text without the slash at `slashIndex`, and where the caret goes. */
export function removeSlash(
  value: string,
  slashIndex: number
): { text: string; caret: number } {
  if (value[slashIndex] !== "/") return { text: value, caret: slashIndex }
  return {
    text: value.slice(0, slashIndex) + value.slice(slashIndex + 1),
    caret: slashIndex,
  }
}

/** The highlighted item after moving by `delta`, wrapping at either end. */
export function moveHighlight(
  index: number,
  delta: number,
  count: number
): number {
  if (count <= 0) return 0
  return (((index + delta) % count) + count) % count
}
