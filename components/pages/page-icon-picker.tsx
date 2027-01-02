"use client"

import { cn } from "cn"
import { SmilePlusIcon } from "lucide-react"
import { useOptimistic, useState, useTransition } from "react"

import { setPageIconAction } from "@/app/(app)/page-actions"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { PAGE_ICON_CHOICES } from "@/lib/page-icon"

/**
 * The page's emoji icon above its title. With no icon it offers "Add icon";
 * with one, the emoji itself opens the picker to change or remove it. Shows
 * the new icon immediately while it saves.
 */
export function PageIconPicker({
  pageId,
  icon,
}: {
  pageId: string
  icon: string | null
}) {
  const [optimistic, setOptimistic] = useOptimistic(icon)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string>()
  const [, startTransition] = useTransition()

  function choose(next: string | null) {
    setOpen(false)
    startTransition(async () => {
      setOptimistic(next)
      const result = await setPageIconAction(pageId, next)
      setError(result.error)
    })
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        {optimistic ? (
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                aria-label="Change icon"
                title="Change icon"
                className="h-auto px-1 text-5xl leading-none"
              />
            }
          >
            {optimistic}
          </PopoverTrigger>
        ) : (
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
              />
            }
          >
            <SmilePlusIcon data-icon="inline-start" aria-hidden />
            Add icon
          </PopoverTrigger>
        )}
        <PopoverContent align="start" className="w-auto">
          <PopoverHeader className="flex-row items-center justify-between gap-4">
            <PopoverTitle>Page icon</PopoverTitle>
            {optimistic && (
              <Button variant="ghost" size="sm" onClick={() => choose(null)}>
                Remove icon
              </Button>
            )}
          </PopoverHeader>
          <div className="grid grid-cols-8 gap-1">
            {PAGE_ICON_CHOICES.map(({ emoji, label }) => (
              <Button
                key={emoji}
                variant="ghost"
                size="icon-lg"
                aria-label={label}
                title={label}
                aria-pressed={emoji === optimistic}
                className={cn("text-xl", emoji === optimistic && "bg-muted")}
                onClick={() => choose(emoji)}
              >
                {emoji}
              </Button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
