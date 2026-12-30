"use client"

import { cn } from "cn"
import { Trash2Icon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

export const TRASH_HREF = "/app/trash"

/** Sidebar link to the trash, marked current while it's open. */
export function TrashLink() {
  const isCurrent = usePathname() === TRASH_HREF
  return (
    <Link
      href={TRASH_HREF}
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        isCurrent &&
          "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
      )}
    >
      <Trash2Icon aria-hidden className="size-4 shrink-0" />
      Trash
    </Link>
  )
}
