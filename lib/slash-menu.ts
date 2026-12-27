// Pure slash menu helpers, safe to import from client components.

import type { BlockType } from "@/lib/block-content"

export type SlashMenuItem = {
  type: BlockType
  label: string
  description: string
  /** The markdown shortcut that does the same, shown as a hint. */
  shortcut: string
  /** Other words that find it when filtering, e.g. "h1" or "todo". */
  keywords: readonly string[]
}

/** What the slash menu offers, in the order it lists them. */
export const SLASH_MENU_ITEMS: readonly SlashMenuItem[] = [
  {
    type: "text",
    label: "Text",
    description: "Plain writing.",
    shortcut: "",
    keywords: ["plain", "paragraph"],
  },
  {
    type: "heading_1",
    label: "Heading 1",
    description: "Big section heading.",
    shortcut: "#",
    keywords: ["h1", "title"],
  },
  {
    type: "heading_2",
    label: "Heading 2",
    description: "Medium section heading.",
    shortcut: "##",
    keywords: ["h2", "subtitle"],
  },
  {
    type: "heading_3",
    label: "Heading 3",
    description: "Small section heading.",
    shortcut: "###",
    keywords: ["h3", "subheading"],
  },
  {
    type: "bulleted_list",
    label: "Bulleted list",
    description: "A simple bulleted list.",
    shortcut: "-",
    keywords: ["ul", "bullet", "unordered"],
  },
  {
    type: "numbered_list",
    label: "Numbered list",
    description: "A list with numbering.",
    shortcut: "1.",
    keywords: ["ol", "ordered", "number"],
  },
  {
    type: "to_do",
    label: "To-do list",
    description: "Track tasks with a checkbox.",
    shortcut: "[]",
    keywords: ["todo", "task", "checkbox"],
  },
  {
    type: "toggle",
    label: "Toggle",
    description: "Show or hide what's inside.",
    shortcut: ">",
    keywords: ["collapse", "expand", "details"],
  },
  {
    type: "quote",
    label: "Quote",
    description: "Capture a quote.",
    shortcut: '"',
    keywords: ["blockquote", "citation"],
  },
  {
    type: "callout",
    label: "Callout",
    description: "Make writing stand out.",
    shortcut: "!",
    keywords: ["note", "tip", "info"],
  },
  {
    type: "code",
    label: "Code",
    description: "Write a code snippet.",
    shortcut: "```",
    keywords: ["snippet", "monospace", "pre"],
  },
  {
    type: "divider",
    label: "Divider",
    description: "Visually divide blocks.",
    shortcut: "---",
    keywords: ["hr", "line", "separator"],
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

/** Lowercase words, split on anything that isn't a letter or digit. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Lowercase, with spaces and punctuation gone: "To-do list" → "todolist". */
function compact(text: string): string {
  return words(text).join("")
}

/**
 * The items matching what was typed after the slash, ignoring case, spaces
 * and punctuation. An item matches when the query starts its label, one of
 * the label's words or one of its keywords. Items whose label starts with
 * the query come first; otherwise the menu order is kept.
 */
export function filterSlashMenuItems(query: string): SlashMenuItem[] {
  const q = compact(query)
  if (q === "") return [...SLASH_MENU_ITEMS]
  const ranked: { item: SlashMenuItem; rank: number }[] = []
  for (const item of SLASH_MENU_ITEMS) {
    if (compact(item.label).startsWith(q)) {
      ranked.push({ item, rank: 0 })
      continue
    }
    const candidates = [...words(item.label), ...item.keywords.map(compact)]
    if (candidates.some((word) => word.startsWith(q))) {
      ranked.push({ item, rank: 1 })
    }
  }
  // Array.prototype.sort is stable, so ties keep the menu order.
  return ranked.sort((a, b) => a.rank - b.rank).map(({ item }) => item)
}

/**
 * What was typed after the slash at `slashIndex` that opened the menu (""
 * right after the slash), or null when the menu should close: the slash is
 * gone, the caret moved before it, the query starts with a space or holds a
 * line break, or a space was typed after a query that matches nothing (it
 * reads as prose, like "/xyz ").
 */
export function slashQuery(
  value: string,
  slashIndex: number,
  caret: number
): string | null {
  if (value[slashIndex] !== "/" || caret <= slashIndex) return null
  const query = value.slice(slashIndex + 1, caret)
  if (/^\s/.test(query) || /[\r\n]/.test(query)) return null
  if (/\s$/.test(query) && filterSlashMenuItems(query).length === 0) {
    return null
  }
  return query
}

/**
 * The text without the slash at `slashIndex` and whatever was typed after
 * it up to `end` (the caret), and where the caret goes.
 */
export function removeSlash(
  value: string,
  slashIndex: number,
  end: number = slashIndex + 1
): { text: string; caret: number } {
  if (value[slashIndex] !== "/") return { text: value, caret: slashIndex }
  return {
    text:
      value.slice(0, slashIndex) + value.slice(Math.max(end, slashIndex + 1)),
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
