// Pure block-content helpers, safe to import from client components.

export const BLOCK_TEXT_MAX_LENGTH = 10000

export type BlockSummary = {
  id: string
  type: string
  content: string
}

/** Every block kind the editor knows. Stored as-is in `Block.type`. */
export const BLOCK_TYPES = [
  "text",
  "heading_1",
  "heading_2",
  "heading_3",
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
