"use client"

import { cn } from "cn"
import { FileTextIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useMemo } from "react"

import { buildPageTree, type PageTreeNode } from "@/lib/page-tree"
import { displayPageTitle } from "@/lib/page-title"
import type { PageSummary } from "@/lib/pages"

/**
 * Sidebar tree of the active workspace's pages, with sub-pages nested under
 * their parent. The page being viewed is highlighted and marked
 * `aria-current="page"`.
 */
export function PageTree({ pages }: { pages: PageSummary[] }) {
  const pathname = usePathname()
  const tree = useMemo(() => buildPageTree(pages), [pages])

  return (
    <nav aria-labelledby="page-tree-label" className="flex flex-col gap-1">
      <h2
        id="page-tree-label"
        className="px-2 text-xs font-medium text-muted-foreground"
      >
        Pages
      </h2>
      {tree.length === 0 ? (
        <p className="px-2 py-1 text-xs text-muted-foreground">No pages yet</p>
      ) : (
        <PageTreeList nodes={tree} pathname={pathname} depth={0} />
      )}
    </nav>
  )
}

function PageTreeList({
  nodes,
  pathname,
  depth,
}: {
  nodes: PageTreeNode<PageSummary>[]
  pathname: string
  depth: number
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {nodes.map((node) => {
        const href = `/app/p/${node.id}`
        const isCurrent = pathname === href
        const untitled = !node.title.trim()
        return (
          <li key={node.id} className="flex flex-col gap-0.5">
            <Link
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              // Indent each nesting level; capped so deep trees stay usable.
              style={{ paddingLeft: `${0.5 + Math.min(depth, 8) * 0.75}rem` }}
              className={cn(
                "flex min-w-0 items-center gap-2 rounded-md py-1.5 pr-2 text-sm outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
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
                {displayPageTitle(node.title)}
              </span>
            </Link>
            {node.children.length > 0 && (
              <PageTreeList
                nodes={node.children}
                pathname={pathname}
                depth={depth + 1}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
