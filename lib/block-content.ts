// Pure block-content helpers, safe to import from client components.

export const BLOCK_TEXT_MAX_LENGTH = 10000

export type BlockSummary = {
  id: string
  type: string
  content: string
  /** Whether a to-do is ticked; false for every other kind. */
  checked: boolean
  /** The block this one is nested inside (e.g. a toggle); null at the top. */
  parentId: string | null
}

/** Every block kind the editor knows. Stored as-is in `Block.type`. */
export const BLOCK_TYPES = [
  "text",
  "heading_1",
  "heading_2",
  "heading_3",
  "bulleted_list",
  "numbered_list",
  "to_do",
  "toggle",
  "quote",
  "callout",
  "divider",
  "code",
] as const

export type BlockType = (typeof BLOCK_TYPES)[number]

export function isBlockType(value: unknown): value is BlockType {
  return (BLOCK_TYPES as readonly unknown[]).includes(value)
}

/** 1, 2 or 3 for a heading block type; null for anything else. */
export function headingLevel(type: string): 1 | 2 | 3 | null {
  if (type === "heading_1") return 1
  if (type === "heading_2") return 2
  if (type === "heading_3") return 3
  return null
}

/**
 * Markdown heading shortcut: "# ", "## " or "### " at the very start of a
 * block turns it into a heading of that level, dropping the marker.
 */
export function headingShortcut(
  value: string
): { type: BlockType; text: string } | null {
  const match = /^(#{1,3}) /.exec(value)
  if (!match) return null
  const level = match[1].length as 1 | 2 | 3
  return { type: `heading_${level}`, text: value.slice(match[0].length) }
}

/**
 * Every markdown shortcut typed at the very start of a block: "#" to "###"
 * for headings, "-" or "*" for a bulleted list, "1." or "1)" for a numbered
 * list, "[]" or "[ ]" for a to-do, ">" for a toggle, '"' for a quote, "!"
 * for a callout, each followed by a space; "---" alone for a divider; and
 * "```" (no space needed) for a code block.
 * Returns the new type and the text without the marker, or null.
 */
export function markdownShortcut(
  value: string
): { type: BlockType; text: string } | null {
  const heading = headingShortcut(value)
  if (heading) return heading
  const bullet = /^[-*] /.exec(value)
  if (bullet) {
    return { type: "bulleted_list", text: value.slice(bullet[0].length) }
  }
  const numbered = /^\d+[.)] /.exec(value)
  if (numbered) {
    return { type: "numbered_list", text: value.slice(numbered[0].length) }
  }
  const toDo = /^\[ ?\] /.exec(value)
  if (toDo) {
    return { type: "to_do", text: value.slice(toDo[0].length) }
  }
  if (value.startsWith("> ")) return { type: "toggle", text: value.slice(2) }
  // A curly quote too, for keyboards that auto-correct the straight one.
  if (/^["“] /.test(value)) return { type: "quote", text: value.slice(2) }
  if (value.startsWith("! ")) return { type: "callout", text: value.slice(2) }
  if (value === "---") return { type: "divider", text: "" }
  if (value.startsWith("```")) return { type: "code", text: value.slice(3) }
  return null
}

/**
 * List-like blocks: bulleted, numbered and to-do items. Enter continues them
 * and Enter on an empty one ends the list.
 */
export function isListType(
  type: string
): type is "bulleted_list" | "numbered_list" | "to_do" {
  return (
    type === "bulleted_list" || type === "numbered_list" || type === "to_do"
  )
}

/** The type of the block Enter creates below: lists continue, else text. */
export function nextBlockType(type: string): BlockType {
  return isListType(type) ? type : "text"
}

type TreeBlock = { id: string; parentId?: string | null }

/**
 * The number shown for each numbered list item, by block id. A run of
 * consecutive numbered siblings counts from 1; any other sibling ends the
 * run. Nested children (listed right after their parent, see `treeOrder`)
 * neither join nor break their parent's run.
 */
export function listNumbers(
  blocks: readonly (TreeBlock & { type: string })[]
): Map<string, number> {
  const numbers = new Map<string, number>()
  // The running count of the latest sibling seen, per parent.
  const runs = new Map<string | null, number>()
  for (const block of blocks) {
    const parent = block.parentId ?? null
    const count =
      block.type === "numbered_list" ? (runs.get(parent) ?? 0) + 1 : 0
    runs.set(parent, count)
    if (count > 0) numbers.set(block.id, count)
  }
  return numbers
}

/**
 * Blocks grouped by parent id, each group in the given order. Top-level
 * blocks, and any whose parent isn't in the list, are under null.
 */
export function childrenByParent<T extends TreeBlock>(
  blocks: readonly T[]
): Map<string | null, T[]> {
  const ids = new Set(blocks.map((b) => b.id))
  const children = new Map<string | null, T[]>()
  for (const block of blocks) {
    const parent =
      block.parentId && ids.has(block.parentId) ? block.parentId : null
    const siblings = children.get(parent) ?? []
    siblings.push(block)
    children.set(parent, siblings)
  }
  return children
}

/**
 * Blocks in reading order: each block is followed by its children (and
 * theirs), siblings keep their given order. Input must already be sorted by
 * position. A block whose parent isn't in the list stays at the top level.
 */
export function treeOrder<T extends TreeBlock>(blocks: readonly T[]): T[] {
  const children = childrenByParent(blocks)
  const ordered: T[] = []
  const visit = (parent: string | null) => {
    for (const block of children.get(parent) ?? []) {
      ordered.push(block)
      visit(block.id)
    }
  }
  visit(null)
  return ordered
}

/**
 * Where a new sibling placed after `id` goes in a `treeOrder` list: past
 * the block and all of its descendants. The end if `id` isn't there.
 */
export function insertionIndexAfter(
  blocks: readonly TreeBlock[],
  id: string
): number {
  const index = blocks.findIndex((b) => b.id === id)
  if (index === -1) return blocks.length
  const inside = new Set([id])
  let end = index + 1
  while (end < blocks.length && inside.has(blocks[end].parentId ?? "")) {
    inside.add(blocks[end].id)
    end++
  }
  return end
}

/**
 * The blocks of a `treeOrder` list that are on screen: everything except
 * what sits inside a toggle that `isOpen` says is closed.
 */
export function visibleBlocks<T extends TreeBlock & { type: string }>(
  blocks: readonly T[],
  isOpen: (id: string) => boolean
): T[] {
  // Blocks whose children are off screen: closed toggles and hidden blocks.
  const hidesChildren = new Set<string>()
  return blocks.filter((block) => {
    const isHidden = hidesChildren.has(block.parentId ?? "")
    if (isHidden || (block.type === "toggle" && !isOpen(block.id))) {
      hidesChildren.add(block.id)
    }
    return !isHidden
  })
}

/**
 * Validates a text block's content. Text is kept exactly as typed (no
 * trimming) so spacing and line breaks survive. Empty is allowed.
 */
export function parseBlockText(
  raw: unknown
): { text: string } | { error: string } {
  if (typeof raw !== "string") return { error: "Invalid block text." }
  if (raw.length > BLOCK_TEXT_MAX_LENGTH) {
    return { error: `Use ${BLOCK_TEXT_MAX_LENGTH} characters or fewer.` }
  }
  return { text: raw }
}
