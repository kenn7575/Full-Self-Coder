// Pure quick-find helpers, safe to import from client components.

import type { Keystroke } from "@/lib/keystroke"
import { pageAncestors, type PageTreeInput } from "@/lib/page-tree"
import { displayPageTitle } from "@/lib/page-title"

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

/** A quick-find hit: the page's display title and its ancestors' titles. */
export type QuickFindResult = { id: string; title: string; path: string[] }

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
  const words = needle.split(/\s+/).filter(Boolean)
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

/** The next highlighted result index after an arrow key, wrapping around. */
export function moveQuickFindSelection(
  index: number,
  count: number,
  delta: 1 | -1
): number {
  if (count === 0) return 0
  return (index + delta + count) % count
}
