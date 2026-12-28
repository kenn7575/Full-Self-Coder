"use client"

import { cn } from "cn"
import { StarIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import type { FavouritePage } from "@/lib/favourites"
import { displayPageTitle } from "@/lib/page-title"

/**
 * Sidebar list of the user's favourite pages in the active workspace. Hidden
 * when there are none; the page being viewed is marked `aria-current="page"`.
 */
export function FavouritesList({ pages }: { pages: FavouritePage[] }) {
  const pathname = usePathname()
  if (pages.length === 0) return null

  return (
    <nav aria-labelledby="favourites-label" className="flex flex-col gap-1">
      <h2
        id="favourites-label"
        className="px-2 text-xs font-medium text-muted-foreground"
      >
        Favourites
      </h2>
      <ul className="flex flex-col gap-0.5">
        {pages.map((page) => {
          const href = `/app/p/${page.id}`
          const isCurrent = pathname === href
          const untitled = !page.title.trim()
          return (
            <li key={page.id}>
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                  isCurrent &&
                    "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                )}
              >
                <StarIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span
                  className={cn(
                    "truncate",
                    untitled && "text-muted-foreground"
                  )}
                >
                  {displayPageTitle(page.title)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
