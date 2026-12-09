import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PageBreadcrumbs } from "@/components/pages/page-breadcrumbs"
import { PageMenu } from "@/components/pages/page-menu"
import { PageTitle } from "@/components/pages/page-title"
import { displayPageTitle, PAGE_TITLE_MAX_LENGTH } from "@/lib/page-title"
import { pageAncestors, pageMoveTargets } from "@/lib/page-tree"
import { getPageForUser, listPagesForWorkspace } from "@/lib/pages"
import { requireUser } from "@/lib/session"

async function loadPage(pageId: string) {
  const user = await requireUser(`/app/p/${pageId}`)
  const page = await getPageForUser(user.id, pageId)
  if (!page) notFound()
  return { user, page }
}

export async function generateMetadata({
  params,
}: PageProps<"/app/p/[pageId]">): Promise<Metadata> {
  const { pageId } = await params
  const { page } = await loadPage(pageId)
  return { title: displayPageTitle(page.title) }
}

export default async function PageView({
  params,
}: PageProps<"/app/p/[pageId]">) {
  const { pageId } = await params
  const { user, page } = await loadPage(pageId)
  // The page's own workspace, which may not be the active one.
  const workspacePages = await listPagesForWorkspace(user.id, page.workspaceId)
  const ancestors = pageAncestors(workspacePages, page.id)
  const parentId =
    workspacePages.find((p) => p.id === page.id)?.parentId ?? null
  const moveTargets = pageMoveTargets(workspacePages, page.id)

  return (
    <article className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <PageBreadcrumbs ancestors={ancestors} page={page} />
        <PageMenu
          pageId={page.id}
          parentId={parentId}
          moveTargets={moveTargets}
        />
      </div>
      {/* Keyed so a rename elsewhere resets the uncontrolled input. */}
      <PageTitle
        key={page.title}
        pageId={page.id}
        title={page.title}
        maxLength={PAGE_TITLE_MAX_LENGTH}
      />
    </article>
  )
}
