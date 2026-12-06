import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PageMenu } from "@/components/pages/page-menu"
import { PageTitle } from "@/components/pages/page-title"
import { displayPageTitle, PAGE_TITLE_MAX_LENGTH } from "@/lib/page-title"
import { getPageForUser } from "@/lib/pages"
import { requireUser } from "@/lib/session"

async function loadPage(pageId: string) {
  const user = await requireUser(`/app/p/${pageId}`)
  const page = await getPageForUser(user.id, pageId)
  if (!page) notFound()
  return page
}

export async function generateMetadata({
  params,
}: PageProps<"/app/p/[pageId]">): Promise<Metadata> {
  const { pageId } = await params
  const page = await loadPage(pageId)
  return { title: displayPageTitle(page.title) }
}

export default async function PageView({
  params,
}: PageProps<"/app/p/[pageId]">) {
  const { pageId } = await params
  const page = await loadPage(pageId)

  return (
    <article className="flex flex-col gap-4">
      <div className="flex justify-end">
        <PageMenu pageId={page.id} />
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
