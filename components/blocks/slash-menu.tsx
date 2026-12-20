"use client"

import { useEffect, useRef } from "react"

import type { BlockType } from "@/lib/block-content"
import type { SlashMenuItem } from "@/lib/slash-menu"
import { cn } from "@/lib/utils"

/** The id of the option at `index` in the menu with id `menuId`. */
export function slashOptionId(menuId: string, index: number) {
  return `${menuId}-option-${index}`
}

/**
 * The block-type list the slash menu shows under a block. Focus stays in
 * the block's text field (it points here with aria-activedescendant), so
 * the field handles the keys; options are picked by click too. `items` is
 * the list filtered by what was typed after the slash.
 */
export function SlashMenu({
  id,
  items,
  highlight,
  onHighlight,
  onPick,
}: {
  id: string
  items: readonly SlashMenuItem[]
  highlight: number
  onHighlight: (index: number) => void
  onPick: (type: BlockType) => void
}) {
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current
      ?.querySelector(`#${CSS.escape(slashOptionId(id, highlight))}`)
      ?.scrollIntoView({ block: "nearest" })
  }, [id, highlight])

  return (
    <div
      ref={list}
      id={id}
      role="listbox"
      aria-label="Turn into"
      className="absolute top-full left-0 z-50 mt-1 flex max-h-80 w-72 flex-col overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {items.length === 0 ? (
        <p role="status" className="px-2 py-1.5 text-sm text-muted-foreground">
          No results
        </p>
      ) : (
        <p
          aria-hidden="true"
          className="px-2 py-1 text-xs font-medium text-muted-foreground"
        >
          Basic blocks
        </p>
      )}
      {items.map((item, index) => (
        <div
          key={item.type}
          id={slashOptionId(id, index)}
          role="option"
          aria-selected={index === highlight}
          // Keep focus (and the caret) in the block's text field.
          onMouseDown={(e) => e.preventDefault()}
          onMouseMove={() => {
            if (index !== highlight) onHighlight(index)
          }}
          onClick={() => onPick(item.type)}
          className={cn(
            "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none",
            index === highlight && "bg-accent text-accent-foreground"
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{item.label}</span>
            <span className="truncate text-xs text-muted-foreground">
              {item.description}
            </span>
          </span>
          {item.shortcut && (
            <kbd className="shrink-0 font-mono text-xs text-muted-foreground">
              {item.shortcut}
            </kbd>
          )}
        </div>
      ))}
    </div>
  )
}
