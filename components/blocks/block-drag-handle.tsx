"use client"

import { GripVerticalIcon } from "lucide-react"
import type { DragEvent } from "react"

/** The drag data type, so a block never drops into a text field as text. */
export const BLOCK_DRAG_TYPE = "application/x-fsc-block"

/**
 * The grip left of a block that shows on hover: drag it to move the block
 * (and what's nested in it). Mouse only for now, so it stays out of the tab
 * order and the accessibility tree; moving blocks from the keyboard is its
 * own roadmap item.
 */
export function BlockDragHandle({
  blockId,
  onDragStart,
  onDragEnd,
}: {
  blockId: string
  onDragStart: () => void
  onDragEnd: () => void
}) {
  function startDrag(e: DragEvent<HTMLDivElement>) {
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData(BLOCK_DRAG_TYPE, blockId)
    // Show the whole block (with what's nested in it) under the pointer.
    const block = e.currentTarget.closest<HTMLElement>("[data-block]")
    if (block) {
      const rect = block.getBoundingClientRect()
      e.dataTransfer.setDragImage(
        block,
        e.clientX - rect.left,
        e.clientY - rect.top
      )
    }
    onDragStart()
  }

  return (
    // A div, not a button: Firefox won't start a drag from a button.
    <div
      aria-hidden="true"
      title="Drag to move"
      draggable
      onDragStart={startDrag}
      onDragEnd={onDragEnd}
      className="absolute top-0.5 -left-6 flex size-6 cursor-grab items-center justify-center rounded-sm text-muted-foreground/70 opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-accent hover:text-foreground active:cursor-grabbing motion-reduce:transition-none"
    >
      <GripVerticalIcon className="size-4" />
    </div>
  )
}
