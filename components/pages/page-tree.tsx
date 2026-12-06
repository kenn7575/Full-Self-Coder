"use client"

import { cn } from "cn"
import { FileTextIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { displayPageTitle } from "@/lib/page-title"
import type { PageSummary } from "@/lib/pages"

/**
 * Sidebar list of the active workspace's pages. The page being viewed is
 * highlighted and marked `aria-current="page"`.
 */
export function PageTree({ pages }: { pages: PageSummary[] }) {
  const pathname = usePathname()

  return (
    <nav aria-labelledby="page-tree-label" className="flex flex-col gap-1">
      <h2
        id="page-tree-label"
        className="px-2 text-xs font-medium text-muted-foreground"
      >
        Pages
      </h2>
      {pages.length === 0 ? (
        <p className="px-2 py-1 text-xs text-muted-foreground">No pages yet</p>
      ) : (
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
                  <FileTextIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span
                    className={cn("truncate", untitled && "text-muted-foreground")}
                  >
                    {displayPageTitle(page.title)}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
