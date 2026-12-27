// Shared helpers for editing a block's text around its selection
// (client-safe).

/** New text for a field, with the selection to put on it. */
export type TextEdit = { text: string; start: number; end: number }

/** The selection `start`..`end` without spaces at its edges. */
export function trimSelection(text: string, start: number, end: number) {
  let s = start
  let e = end
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  return { start: s, end: e }
}
