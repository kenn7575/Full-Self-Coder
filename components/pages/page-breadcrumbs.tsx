import { Fragment } from "react"
import Link from "next/link"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { displayPageTitle } from "@/lib/page-title"

type Crumb = { id: string; title: string }

/** The trail of a page's ancestors, each linking to it, then the page. */
export function PageBreadcrumbs({
  ancestors,
  page,
}: {
  ancestors: Crumb[]
  page: Crumb
}) {
  return (
    <Breadcrumb aria-label="Breadcrumb" className="min-w-0">
      <BreadcrumbList>
        {ancestors.map((ancestor) => (
          <Fragment key={ancestor.id}>
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbLink
                className="max-w-48 truncate"
                render={<Link href={`/app/p/${ancestor.id}`} />}
              >
                {displayPageTitle(ancestor.title)}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="max-w-64 truncate">
            {displayPageTitle(page.title)}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
