// Pure page-tree helpers, safe to import from client components.

export type PageTreeInput = {
  id: string
  title: string
  parentId: string | null
}

export type PageTreeNode<T extends PageTreeInput = PageTreeInput> = T & {
  children: PageTreeNode<T>[]
}

/**
 * Nests a flat page list by `parentId`, keeping input order among siblings.
 * A page whose parent isn't in the list shows at the top level. A parent
 * cycle (which the app never creates) is broken at its first listed page so
 * every page appears exactly once.
 */
export function buildPageTree<T extends PageTreeInput>(
  pages: T[]
): PageTreeNode<T>[] {
  const nodes = new Map<string, PageTreeNode<T>>()
  for (const page of pages) nodes.set(page.id, { ...page, children: [] })

  const roots: PageTreeNode<T>[] = []
  for (const page of pages) {
    const node = nodes.get(page.id)!
    const parent = page.parentId ? nodes.get(page.parentId) : undefined
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }

  // Pages caught in a cycle are unreachable from the roots: detach the first
  // such page from its parent and promote it until all pages are reached.
  const reached = new Set<string>()
  const mark = (node: PageTreeNode<T>) => {
    reached.add(node.id)
    for (const child of node.children) mark(child)
  }
  roots.forEach(mark)
  for (const page of pages) {
    if (reached.has(page.id)) continue
    const node = nodes.get(page.id)!
    const parent = nodes.get(page.parentId!)!
    parent.children = parent.children.filter((child) => child !== node)
    roots.push(node)
    mark(node)
  }

  return roots
}

/**
 * Ids of a page's ancestors, nearest parent first. Empty for a top-level or
 * unknown page. Stops at a missing parent or a cycle.
 */
export function pageAncestorIds(
  pages: PageTreeInput[],
  pageId: string | null
): string[] {
  const byId = new Map(pages.map((page) => [page.id, page]))
  const ancestors: string[] = []
  const seen = new Set(pageId ? [pageId] : [])
  let parentId = pageId ? byId.get(pageId)?.parentId : null
  while (parentId && byId.has(parentId) && !seen.has(parentId)) {
    ancestors.push(parentId)
    seen.add(parentId)
    parentId = byId.get(parentId)!.parentId
  }
  return ancestors
}

/**
 * A page's ancestors with their titles, outermost first (the breadcrumb
 * trail above the page). Empty for a top-level or unknown page.
 */
export function pageAncestors(
  pages: PageTreeInput[],
  pageId: string
): { id: string; title: string }[] {
  const byId = new Map(pages.map((page) => [page.id, page]))
  return pageAncestorIds(pages, pageId)
    .reverse()
    .map((id) => ({ id, title: byId.get(id)!.title }))
}

/**
 * Ids of every page nested under `pageId` (children, grandchildren, …),
 * excluding the page itself. Safe on parent cycles.
 */
export function pageDescendantIds(
  pages: Pick<PageTreeInput, "id" | "parentId">[],
  pageId: string
): Set<string> {
  const childrenOf = new Map<string, string[]>()
  for (const page of pages) {
    if (!page.parentId) continue
    const siblings = childrenOf.get(page.parentId) ?? []
    siblings.push(page.id)
    childrenOf.set(page.parentId, siblings)
  }
  const descendants = new Set<string>()
  const stack = [pageId]
  while (stack.length > 0) {
    for (const child of childrenOf.get(stack.pop()!) ?? []) {
      if (child === pageId || descendants.has(child)) continue
      descendants.add(child)
      stack.push(child)
    }
  }
  return descendants
}

/** A page a page can be moved under, with its depth in the tree. */
export type PageMoveTarget = { id: string; title: string; depth: number }

/**
 * Pages `pageId` can be moved under, in sidebar tree order: every page
 * except the page itself and its descendants (which would make a cycle).
 */
export function pageMoveTargets(
  pages: PageTreeInput[],
  pageId: string
): PageMoveTarget[] {
  const targets: PageMoveTarget[] = []
  const walk = (nodes: PageTreeNode[], depth: number) => {
    for (const node of nodes) {
      // Skipping the page skips its whole subtree too.
      if (node.id === pageId) continue
      targets.push({ id: node.id, title: node.title, depth })
      walk(node.children, depth + 1)
    }
  }
  walk(buildPageTree(pages), 0)
  return targets
}

/** Remembered expand/collapse state of tree nodes, keyed by page id. */
export type ExpandedState = Record<string, boolean>

/** Parses stored expand state, dropping anything that isn't id → boolean. */
export function parseExpandedState(raw: string | null): ExpandedState {
  if (!raw) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  const state: ExpandedState = {}
  for (const [id, expanded] of Object.entries(value)) {
    if (typeof expanded === "boolean") state[id] = expanded
  }
  return state
}

/**
 * Whether a tree node shows its children: the remembered choice if there is
 * one, otherwise expanded only on the path to the current page.
 */
export function isPageExpanded(
  state: ExpandedState,
  pageId: string,
  currentAncestors: ReadonlySet<string>
): boolean {
  return state[pageId] ?? currentAncestors.has(pageId)
}
