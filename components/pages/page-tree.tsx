"use client"

import { cn } from "cn"
import { ChevronRightIcon, FileTextIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo } from "react"

import { useExpandedPages } from "@/hooks/use-expanded-pages"
import {
  buildPageTree,
  isPageExpanded,
  pageAncestorIds,
  type ExpandedState,
  type PageTreeNode,
} from "@/lib/page-tree"
import { displayPageTitle } from "@/lib/page-title"
import type { PageSummary } from "@/lib/pages"

const PAGE_PATH = /^\/app\/p\/([^/]+)$/

/**
 * Sidebar tree of the active workspace's pages, with sub-pages nested under
 * their parent. Pages with sub-pages can be expanded and collapsed; the
 * choice is remembered in this browser. The path to the page being viewed is
 * expanded, and that page is highlighted and marked `aria-current="page"`.
 */
export function PageTree({ pages }: { pages: PageSummary[] }) {
  const pathname = usePathname()
  const currentPageId = PAGE_PATH.exec(pathname)?.[1] ?? null
  const tree = useMemo(() => buildPageTree(pages), [pages])
  const ancestors = useMemo(
    () => pageAncestorIds(pages, currentPageId),
    [pages, currentPageId]
  )
  const { state, setExpanded } = useExpandedPages()

  // Remember the path to the opened page as expanded, so it stays open after
  // navigating elsewhere (e.g. a sub-page just created under a collapsed page).
  const ancestorKey = ancestors.join("/")
  useEffect(() => {
    if (ancestorKey) setExpanded(ancestorKey.split("/"), true)
  }, [ancestorKey, setExpanded])

  const context: TreeContext = {
    pathname,
    state,
    ancestors: new Set(ancestors),
    onToggle: (id, expanded) => setExpanded([id], expanded),
  }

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
        <PageTreeList nodes={tree} depth={0} context={context} />
      )}
    </nav>
  )
}

type TreeContext = {
  pathname: string
  state: ExpandedState
  ancestors: ReadonlySet<string>
  onToggle: (id: string, expanded: boolean) => void
}

function PageTreeList({
  nodes,
  depth,
  context,
  id,
}: {
  nodes: PageTreeNode<PageSummary>[]
  depth: number
  context: TreeContext
  id?: string
}) {
  return (
    <ul id={id} className="flex flex-col gap-0.5">
      {nodes.map((node) => (
        <PageTreeItem
          key={node.id}
          node={node}
          depth={depth}
          context={context}
        />
      ))}
    </ul>
  )
}

function PageTreeItem({
  node,
  depth,
  context,
}: {
  node: PageTreeNode<PageSummary>
  depth: number
  context: TreeContext
}) {
  const href = `/app/p/${node.id}`
  const isCurrent = context.pathname === href
  const title = displayPageTitle(node.title)
  const untitled = !node.title.trim()
  const hasChildren = node.children.length > 0
  const expanded =
    hasChildren && isPageExpanded(context.state, node.id, context.ancestors)
  const childrenId = `page-tree-children-${node.id}`

  return (
    <li className="flex flex-col gap-0.5">
      <div
        // Indent each nesting level; capped so deep trees stay usable.
        style={{ paddingLeft: `${0.25 + Math.min(depth, 8) * 0.75}rem` }}
        className={cn(
          "flex min-w-0 items-center gap-0.5 rounded-md pr-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          isCurrent &&
            "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
        )}
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={`${expanded ? "Collapse" : "Expand"} ${title}`}
            aria-expanded={expanded}
            aria-controls={expanded ? childrenId : undefined}
            onClick={() => context.onToggle(node.id, !expanded)}
            className="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-sidebar-border hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-3.5 transition-transform motion-reduce:transition-none",
                expanded && "rotate-90"
              )}
            />
          </button>
        ) : (
          <span aria-hidden className="size-5 shrink-0" />
        )}
        <Link
          href={href}
          aria-current={isCurrent ? "page" : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm py-1.5 pl-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          {node.icon ? (
            <span
              aria-hidden
              data-testid="page-icon"
              className="flex size-4 shrink-0 items-center justify-center text-sm leading-none"
            >
              {node.icon}
            </span>
          ) : (
            <FileTextIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          )}
          <span className={cn("truncate", untitled && "text-muted-foreground")}>
            {title}
          </span>
        </Link>
      </div>
      {expanded && (
        <PageTreeList
          id={childrenId}
          nodes={node.children}
          depth={depth + 1}
          context={context}
        />
      )}
    </li>
  )
}
