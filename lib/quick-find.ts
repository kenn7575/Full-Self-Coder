// Pure quick-find helpers, safe to import from client components.

import type { Keystroke } from "@/lib/keystroke"
import { pageAncestors, type PageTreeInput } from "@/lib/page-tree"
import { displayPageTitle } from "@/lib/page-title"
import { parseMarks } from "@/lib/text-marks"

/** Ctrl+K (Cmd+K on macOS) opens quick find. */
export function isQuickFindShortcut(e: Keystroke): boolean {
  return (
    e.key.toLowerCase() === "k" &&
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    !e.altKey
  )
}

/** Shown in the search button's tooltip and announced via aria-keyshortcuts. */
export const QUICK_FIND_KEYSHORTCUTS = "Control+K Meta+K"

/** The most results quick find lists at once. */
export const QUICK_FIND_LIMIT = 50

/**
 * A quick-find hit: the page's display title and its ancestors' titles.
 * `snippet` is set when the page matched on its block text, not its title.
 */
export type QuickFindResult = {
  id: string
  title: string
  path: string[]
  snippet?: string
}

/** A page whose block text matched, with the matching text around the hit. */
export type ContentMatch = { pageId: string; snippet: string }

/** The longest search query the server looks at. */
export const QUICK_FIND_QUERY_MAX_LENGTH = 200

/** The lowercased words of a search query. */
export function queryWords(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

/**
 * Pages whose title contains every word of `query` (case-insensitive),
 * titles that start with the query first, then in input order. A blank
 * query lists every page. Untitled pages match as "Untitled".
 */
export function searchPages(
  pages: PageTreeInput[],
  query: string
): QuickFindResult[] {
  const needle = query.trim().toLowerCase()
  const words = queryWords(query)
  const matches = pages
    .map((page) => ({ page, title: displayPageTitle(page.title) }))
    .filter(({ title }) => {
      const haystack = title.toLowerCase()
      return words.every((word) => haystack.includes(word))
    })
  const startsWith = ({ title }: { title: string }) =>
    needle !== "" && title.toLowerCase().startsWith(needle)
  const ranked = [
    ...matches.filter(startsWith),
    ...matches.filter((m) => !startsWith(m)),
  ]
  return ranked.slice(0, QUICK_FIND_LIMIT).map(({ page, title }) => ({
    id: page.id,
    title,
    path: pageAncestors(pages, page.id).map((a) => displayPageTitle(a.title)),
  }))
}

const SNIPPET_LENGTH = 90
const SNIPPET_LEAD = 30

/** What a block's text reads as on screen: marks and link syntax dropped. */
function visibleText(content: string): string {
  return parseMarks(content)
    .map((segment) => segment.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Up to ~90 characters of `text` around the first of `words` it contains,
 * with "…" where it was cut. Whitespace runs (line breaks too) become one
 * space.
 */
export function contentSnippet(text: string, words: string[]): string {
  const flat = text.replace(/\s+/g, " ").trim()
  if (flat.length <= SNIPPET_LENGTH) return flat
  const lower = flat.toLowerCase()
  const hits = words.map((w) => lower.indexOf(w)).filter((i) => i >= 0)
  const hit = hits.length > 0 ? Math.min(...hits) : 0
  const start = Math.min(
    Math.max(hit - SNIPPET_LEAD, 0),
    flat.length - SNIPPET_LENGTH
  )
  const end = start + SNIPPET_LENGTH
  return `${start > 0 ? "…" : ""}${flat.slice(start, end).trim()}${
    end < flat.length ? "…" : ""
  }`
}

/**
 * For blocks in reading order, the pages with a block whose visible text
 * contains every word of `query` (case-insensitive): one match per page,
 * from its first matching block, in the order the pages first match.
 */
export function contentMatches(
  blocks: { pageId: string; content: string }[],
  query: string
): ContentMatch[] {
  const words = queryWords(query)
  if (words.length === 0) return []
  const matches = new Map<string, string>()
  for (const { pageId, content } of blocks) {
    if (matches.has(pageId)) continue
    const text = visibleText(content)
    const lower = text.toLowerCase()
    if (!words.every((word) => lower.includes(word))) continue
    matches.set(pageId, contentSnippet(text, words))
  }
  return [...matches].map(([pageId, snippet]) => ({ pageId, snippet }))
}

/**
 * Title results followed by pages that matched only on their block text,
 * each with its snippet. Pages not in `pages` (e.g. moved to trash since the
 * sidebar loaded) are skipped. Capped at QUICK_FIND_LIMIT.
 */
export function mergeContentResults(
  pages: PageTreeInput[],
  titleResults: QuickFindResult[],
  matches: ContentMatch[]
): QuickFindResult[] {
  const byId = new Map(pages.map((page) => [page.id, page]))
  const seen = new Set(titleResults.map((r) => r.id))
  const merged = [...titleResults]
  for (const { pageId, snippet } of matches) {
    const page = byId.get(pageId)
    if (!page || seen.has(pageId)) continue
    seen.add(pageId)
    merged.push({
      id: pageId,
      title: displayPageTitle(page.title),
      path: pageAncestors(pages, pageId).map((a) => displayPageTitle(a.title)),
      snippet,
    })
  }
  return merged.slice(0, QUICK_FIND_LIMIT)
}

/** The next highlighted result index after an arrow key, wrapping around. */
export function moveQuickFindSelection(
  index: number,
  count: number,
  delta: 1 | -1
): number {
  if (count === 0) return 0
  return (index + delta + count) % count
}
