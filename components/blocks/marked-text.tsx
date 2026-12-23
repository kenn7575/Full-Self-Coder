import type { ReactNode } from "react"

import { parseMarks } from "@/lib/text-marks"

/** Block text with its **bold**, _italic_ and `code` marks applied. */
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
    return <span key={i}>{node}</span>
  })
}
