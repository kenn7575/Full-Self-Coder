"use client"

import { useId, useState, useTransition } from "react"

import { renamePageAction } from "@/app/(app)/page-actions"
import { displayPageTitle } from "@/lib/page-title"

/**
 * The page's title as an always-editable heading. Saves on Enter or when
 * focus leaves the field; Escape reverts unsaved edits. `onEnter` runs after
 * Enter, so the caller can move focus on into the page.
 */
export function PageTitle({
  pageId,
  title,
  maxLength,
  onEnter,
}: {
  pageId: string
  title: string
  maxLength: number
  onEnter?: () => void
}) {
  const errorId = useId()
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()

  function save(input: HTMLInputElement) {
    const next = input.value
    if (next.trim() === title) return
    startTransition(async () => {
      const result = await renamePageAction(pageId, next)
      setError(result.error)
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <h1 className="sr-only">{displayPageTitle(title)}</h1>
      <input
        type="text"
        aria-label="Page title"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        aria-busy={isPending}
        placeholder="Untitled"
        defaultValue={title}
        maxLength={maxLength}
        autoComplete="off"
        autoFocus={!title}
        className="w-full rounded-md bg-transparent text-3xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring/30"
        onBlur={(e) => save(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            save(e.currentTarget)
            onEnter?.()
          } else if (e.key === "Escape") {
            e.currentTarget.value = title
            setError(undefined)
          }
        }}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
