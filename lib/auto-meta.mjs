// Hidden `<!-- auto-meta: {json} -->` marker carried in pipeline issue/PR bodies.
// Plain ESM JS so both Next.js code and `node scripts/ci/*.mjs` can import it.

const MARKER = /<!--\s*auto-meta:\s*([\s\S]*?)\s*-->/g

/**
 * Extract the auto-meta object from an issue/PR body. If several markers are
 * present the last one wins.
 * @param {string | null | undefined} body
 * @returns {Record<string, unknown> | null} null when absent, malformed, or not a plain object
 */
export function parseAutoMeta(body) {
  if (!body) return null
  const matches = [...body.matchAll(MARKER)]
  const last = matches.at(-1)
  if (!last) return null
  try {
    const value = JSON.parse(last[1])
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return null
    }
    return value
  } catch {
    return null
  }
}

/**
 * Serialise meta into the hidden marker comment.
 * @param {Record<string, unknown>} meta
 * @returns {string}
 */
export function formatAutoMeta(meta) {
  return `<!-- auto-meta: ${JSON.stringify(meta)} -->`
}
