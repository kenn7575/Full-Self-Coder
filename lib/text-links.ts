// Links in block text (client-safe). A link lives in the block's plain text
// as Markdown: [label](url).

const LINK = /\[([^[\]\n]+)\]\(([^\s()]+)\)/y
const SCHEME_URL = /^(?:https?:\/\/[^\s()/?#]+[^\s()]*|mailto:[^\s()]+)$/i
const BARE_DOMAIN = /^[\w-]+(?:\.[\w-]+)+(?:[/?#][^\s()]*)?$/

/**
 * The href a link to `url` opens, or null if it isn't a URL we follow. Only
 * http(s) and mailto links work (never javascript: and the like); a bare
 * domain such as example.com gets https:// in front.
 */
export function linkHref(url: string): string | null {
  if (SCHEME_URL.test(url)) return url
  if (BARE_DOMAIN.test(url)) return `https://${url}`
  return null
}

export type LinkMatch = { label: string; href: string; end: number }

/** The link starting at `index` in `text` (`end` is just past it), or null. */
export function matchLink(text: string, index: number): LinkMatch | null {
  LINK.lastIndex = index
  const match = LINK.exec(text)
  if (!match) return null
  const href = linkHref(match[2])
  if (!href) return null
  return { label: match[1], href, end: index + match[0].length }
}

/** Where the inline code span opened at `index` closes, or -1. */
function codeClose(text: string, index: number): number {
  if (text[index] !== "`") return -1
  const close = text.indexOf("`", index + 1)
  return close > index + 1 ? close : -1
}

/** The href of the link the caret is inside (not just before or after). */
export function linkAt(text: string, caret: number): string | null {
  let i = 0
  while (i < caret) {
    const code = codeClose(text, i)
    if (code !== -1) {
      i = code + 1
      continue
    }
    const link = matchLink(text, i)
    if (link) {
      if (caret < link.end) return link.href
      i = link.end
      continue
    }
    i++
  }
  return null
}

type Edit = { text: string; start: number; end: number }

/**
 * Pasting a full http(s) URL over selected text links the text to it, with
 * the caret after the link. Spaces at the selection's edges stay outside.
 * Null when the paste should go in as usual.
 */
export function pasteLink(
  text: string,
  start: number,
  end: number,
  pasted: string
): Edit | null {
  const url = pasted.trim()
  if (!/^https?:\/\//i.test(url)) return null
  return linkSelection(text, start, end, url)
}

/** The selected text's label span (edge spaces dropped), or null. */
function labelSpan(text: string, start: number, end: number) {
  let s = start
  let e = end
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  const label = text.slice(s, e)
  if (!label || /[[\]\n]/.test(label)) return null
  return { s, e, label }
}

/** Whether the selected text can become a link's label. */
export function canLinkSelection(
  text: string,
  start: number,
  end: number
): boolean {
  return labelSpan(text, start, end) !== null
}

/**
 * Links the selected text to `url` (any URL `linkHref` follows, so a bare
 * domain works), with the caret after the link. Spaces at the selection's
 * edges stay outside. Null when the URL or the selection won't do.
 */
export function linkSelection(
  text: string,
  start: number,
  end: number,
  url: string
): Edit | null {
  const target = url.trim()
  if (!/^[^\s()]+$/.test(target) || !linkHref(target)) return null
  const span = labelSpan(text, start, end)
  if (!span) return null
  const link = `[${span.label}](${target})`
  const caret = span.s + link.length
  return {
    text: text.slice(0, span.s) + link + text.slice(span.e),
    start: caret,
    end: caret,
  }
}

type Keystroke = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Ctrl/Cmd+K asks for a URL to link the selected text to. */
export function linkShortcut(e: Keystroke): boolean {
  return (
    e.key.toLowerCase() === "k" &&
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    !e.altKey
  )
}

/** Alt+Enter opens the link the caret is in. */
export function openLinkShortcut(e: Keystroke): boolean {
  return (
    e.key === "Enter" && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey
  )
}
