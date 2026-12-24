import type { ReactNode } from "react"

import { parseMarks } from "@/lib/text-marks"

/**
 * Block text with its **bold**, _italic_ and `code` marks and [links](url)
 * applied. Links open in a new tab; they take clicks even though the rest of
 * the formatted look lets clicks fall through to the field underneath.
 */
export function MarkedText({ text }: { text: string }) {
  return parseMarks(text).map((segment, i) => {
    let node: ReactNode = segment.text
    if (segment.code) {
      node = (
        <code className="rounded bg-muted px-1 py-px font-mono text-[0.85em]">
          {node}
        </code>
      )
    }
    if (segment.italic) node = <em>{node}</em>
    if (segment.bold) node = <strong>{node}</strong>
    if (segment.href) {
      node = (
        <a
          href={segment.href}
          target="_blank"
          rel="noopener noreferrer"
          // The field is the keyboard stop; Alt+Enter there opens the link.
          tabIndex={-1}
          className="pointer-events-auto cursor-pointer text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          {node}
        </a>
      )
    }
    return <span key={i}>{node}</span>
  })
}
