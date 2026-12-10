// Pure block-content helpers, safe to import from client components.

export const BLOCK_TEXT_MAX_LENGTH = 10000

export type BlockSummary = {
  id: string
  type: string
  content: string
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
