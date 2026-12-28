"use server"

import { refresh } from "next/cache"

import { isId } from "@/lib/action-input"
import { setPageFavourite } from "@/lib/favourites"
import { requireUser } from "@/lib/session"

/**
 * Adds a page to the user's favourites, or removes it. Visibility is enforced
 * by `setPageFavourite`, which only matches pages in the caller's workspaces.
 */
export async function setPageFavouriteAction(
  pageId: string,
  favourite: boolean
) {
  const user = await requireUser()
  if (!isId(pageId)) throw new Error("Page not found")
  if (typeof favourite !== "boolean") throw new Error("Invalid favourite")
  const found = await setPageFavourite(user.id, pageId, favourite)
  if (!found) throw new Error("Page not found")
  // Refresh the shared layout so the sidebar's favourites list updates.
  refresh()
}
