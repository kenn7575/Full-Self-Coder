"use client"

import { cn } from "cn"
import { StarIcon } from "lucide-react"
import { useOptimistic, useTransition } from "react"

import { setPageFavouriteAction } from "@/app/(app)/favourite-actions"
import { Toggle } from "@/components/ui/toggle"

/**
 * Star toggle in the page header that adds the page to the user's favourites
 * (listed in the sidebar) or removes it. Shows the new state immediately.
 */
export function FavouriteToggle({
  pageId,
  favourite,
}: {
  pageId: string
  favourite: boolean
}) {
  const [optimistic, setOptimistic] = useOptimistic(favourite)
  const [, startTransition] = useTransition()

  function onPressedChange(pressed: boolean) {
    startTransition(async () => {
      setOptimistic(pressed)
      await setPageFavouriteAction(pageId, pressed)
    })
  }

  return (
    <Toggle
      size="lg"
      aria-label="Favourite"
      title={optimistic ? "Remove from favourites" : "Add to favourites"}
      pressed={optimistic}
      onPressedChange={onPressedChange}
      // The filled star already shows the state; skip the pressed background.
      className="aria-pressed:bg-transparent aria-pressed:hover:bg-muted"
    >
      <StarIcon
        aria-hidden
        className={cn(
          optimistic ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
        )}
      />
    </Toggle>
  )
}
