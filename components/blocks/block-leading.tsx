"use client"

import { ChevronRightIcon } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"

/**
 * What sits before a block's text: a to-do's checkbox, a toggle's arrow, or
 * a list marker (bullet or number). Nothing for any other block.
 */
export function BlockLeading({
  type,
  marker,
  checked,
  onCheckedChange,
  open,
  onOpenChange,
  childrenId,
}: {
  type: string
  marker: string | null
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The id of the element holding a toggle's nested blocks. */
  childrenId: string
}) {
  if (type === "to_do") {
    return (
      <span className="flex h-7 min-w-6 shrink-0 items-center justify-end pr-1.5">
        <Checkbox
          aria-label="Done"
          checked={checked}
          onCheckedChange={(next) => onCheckedChange(next)}
        />
      </span>
    )
  }
  if (type === "toggle") {
    return (
      <span className="flex h-7 min-w-6 shrink-0 items-center justify-end pr-1">
        <button
          type="button"
          aria-label="Toggle contents"
          aria-expanded={open}
          aria-controls={open ? childrenId : undefined}
          onClick={() => onOpenChange(!open)}
          className="flex size-5 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "size-4 transition-transform motion-reduce:transition-none",
              open && "rotate-90"
            )}
          />
        </button>
      </span>
    )
  }
  if (marker) {
    return (
      <span
        aria-hidden="true"
        className="min-w-6 shrink-0 py-0.5 pr-1 text-right leading-relaxed text-muted-foreground tabular-nums select-none"
      >
        {marker}
      </span>
    )
  }
  return null
}
