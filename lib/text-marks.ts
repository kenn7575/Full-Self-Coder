// Inline marks in block text (client-safe). Marks live in the block's plain
// text as Markdown-style markers: **bold**, _italic_ and `code`. Links are
// [label](url) (see lib/text-links.ts).

import type { Keystroke } from "@/lib/keystroke"
import { type TextEdit, trimSelection } from "@/lib/text-edit"
import { matchLink } from "@/lib/text-links"

export type Mark = "bold" | "italic" | "code"

export type MarkedSegment = {
  text: string
  bold: boolean
  italic: boolean
  code: boolean
  /** Set when the text is a link's label. */
  href?: string
}

type Style = Omit<MarkedSegment, "text">

const MARKERS: Record<Mark, string> = { bold: "**", italic: "_", code: "`" }

const isText = (c: string | undefined) => c !== undefined && !/\s/.test(c)
const isWordChar = (c: string | undefined) =>
  c !== undefined && /[\p{L}\p{N}]/u.test(c)

/**
 * Where the closing marker of a span opened at `open` is, or -1. The text
 * just inside both markers must not be whitespace, and an `_` can't sit
 * inside a word (so snake_case stays as typed).
 */
function closingIndex(text: string, open: number, mark: Mark): number {
  const marker = MARKERS[mark]
  const from = open + marker.length
  if (mark === "code") {
    const close = text.indexOf(marker, from)
    return close > from ? close : -1
  }
  if (!isText(text[from])) return -1
  if (mark === "italic" && isWordChar(text[open - 1])) return -1
  for (let j = from + 1; j < text.length; j++) {
    if (!text.startsWith(marker, j) || !isText(text[j - 1])) continue
    if (mark === "italic" && isWordChar(text[j + 1])) continue
    return j
  }
  return -1
}

function parse(text: string, style: Style): MarkedSegment[] {
  const segments: MarkedSegment[] = []
  let plain = ""
  const flush = () => {
    if (plain) segments.push({ text: plain, ...style })
    plain = ""
  }
  let i = 0
  while (i < text.length) {
    // Links can't nest, and their URLs aren't scanned for markers.
    const link = style.href ? null : matchLink(text, i)
    if (link) {
      flush()
      segments.push(...parse(link.label, { ...style, href: link.href }))
      i = link.end
      continue
    }
    const mark: Mark | null = text.startsWith("`", i)
      ? "code"
      : text.startsWith("**", i)
        ? "bold"
        : text.startsWith("_", i)
          ? "italic"
          : null
    const close = mark ? closingIndex(text, i, mark) : -1
    if (mark && close !== -1) {
      flush()
      const inner = text.slice(i + MARKERS[mark].length, close)
      // Markers inside code are literal.
      if (mark === "code") segments.push({ text: inner, ...style, code: true })
      else segments.push(...parse(inner, { ...style, [mark]: true }))
      i = close + MARKERS[mark].length
    } else {
      plain += text[i]
      i++
    }
  }
  flush()
  return segments
}

/** Block text split into runs of plain, bold, italic and code text. */
export function parseMarks(text: string): MarkedSegment[] {
  return parse(text, { bold: false, italic: false, code: false })
}

/** Whether any of the text is formatted. */
export function hasMarks(text: string): boolean {
  return parseMarks(text).some((s) => s.bold || s.italic || s.code || s.href)
}

const wrappedBy = (text: string, start: number, end: number, m: string) =>
  text.slice(start - m.length, start) === m &&
  text.slice(end, end + m.length) === m

/** `text` with `marker` taken out at `before` and at `after`. */
function unwrap(text: string, before: number, after: number, m: string) {
  return (
    text.slice(0, before) +
    text.slice(before + m.length, after) +
    text.slice(after + m.length)
  )
}

/**
 * Turns `mark` on or off for the selection `start`..`end`, keeping the same
 * text selected. Spaces at the selection's edges stay outside the markers.
 * With nothing selected, an empty pair goes in with the caret inside it (or
 * an empty pair around the caret comes out).
 */
export function toggleMark(
  text: string,
  start: number,
  end: number,
  mark: Mark
): TextEdit {
  const m = MARKERS[mark]
  const { start: s, end: e } = trimSelection(text, start, end)

  if (s === e) {
    if (start === end && wrappedBy(text, start, start, m)) {
      const caret = start - m.length
      return { text: unwrap(text, caret, start, m), start: caret, end: caret }
    }
    const caret = start + m.length
    return {
      text: text.slice(0, start) + m + m + text.slice(start),
      start: caret,
      end: caret,
    }
  }

  const removed = removeMark(text, s, e, mark)
  if (removed) return removed

  // Spans of this mark inside the selection merge into the new one.
  const inner = withoutSpans(text.slice(s, e), mark)
  return {
    text: text.slice(0, s) + m + inner + m + text.slice(e),
    start: s + m.length,
    end: s + m.length + inner.length,
  }
}

/**
 * The edit taking `mark` off the (trimmed, non-empty) selection `s`..`e`,
 * or null when the selection isn't inside that mark.
 */
function removeMark(
  text: string,
  s: number,
  e: number,
  mark: Mark
): TextEdit | null {
  const m = MARKERS[mark]
  const selected = text.slice(s, e)
  // The selection is exactly one marked span, markers included.
  if (
    selected.startsWith(m) &&
    closingIndex(selected, 0, mark) === selected.length - m.length
  ) {
    return {
      text: unwrap(text, s, e - m.length, m),
      start: s,
      end: e - 2 * m.length,
    }
  }

  // The markers sit just outside the selection, maybe beyond other marks
  // (bold around italic is found from inside the italic).
  let a = s
  let b = e
  for (;;) {
    if (wrappedBy(text, a, b, m)) {
      return {
        text: unwrap(text, a - m.length, b, m),
        start: s - m.length,
        end: e - m.length,
      }
    }
    const other = Object.values(MARKERS).find(
      (o) => o !== m && wrappedBy(text, a, b, o)
    )
    if (!other) return null
    a -= other.length
    b += other.length
  }
}

/**
 * Whether the selected text already has `mark`, so toggling it takes the
 * mark off. False with nothing (or only spaces) selected.
 */
export function markActive(
  text: string,
  start: number,
  end: number,
  mark: Mark
): boolean {
  const { start: s, end: e } = trimSelection(text, start, end)
  return s < e && removeMark(text, s, e, mark) !== null
}

/** `markActive` for each mark, e.g. to show which toolbar toggles are on. */
export function activeMarks(
  text: string,
  start: number,
  end: number
): Record<Mark, boolean> {
  return {
    bold: markActive(text, start, end, "bold"),
    italic: markActive(text, start, end, "italic"),
    code: markActive(text, start, end, "code"),
  }
}

/** `text` with the markers of every complete `mark` span taken out. */
function withoutSpans(text: string, mark: Mark): string {
  const m = MARKERS[mark]
  let out = ""
  let i = 0
  while (i < text.length) {
    // Code is literal: other marks' markers inside it stay.
    const codeClose =
      mark !== "code" && text.startsWith("`", i)
        ? closingIndex(text, i, "code")
        : -1
    if (codeClose !== -1) {
      out += text.slice(i, codeClose + 1)
      i = codeClose + 1
      continue
    }
    const close = text.startsWith(m, i) ? closingIndex(text, i, mark) : -1
    if (close !== -1) {
      out += text.slice(i + m.length, close)
      i = close + m.length
    } else {
      out += text[i]
      i++
    }
  }
  return out
}

/** Ctrl/Cmd+B, I and E toggle bold, italic and inline code. */
export function markShortcut(e: Keystroke): Mark | null {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return null
  switch (e.key.toLowerCase()) {
    case "b":
      return "bold"
    case "i":
      return "italic"
    case "e":
      return "code"
    default:
      return null
  }
}
