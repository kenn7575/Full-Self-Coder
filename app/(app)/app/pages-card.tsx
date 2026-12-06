import { cn } from "cn"
import { FileTextIcon } from "lucide-react"
import Link from "next/link"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { displayPageTitle } from "@/lib/page-title"
import type { PageSummary } from "@/lib/pages"

/** Lists the pages in the active workspace, linking to each. */
export function PagesCard({ pages }: { pages: PageSummary[] }) {
  return (
    <section aria-labelledby="pages-title" className="max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="pages-title">Pages</h2>
          </CardTitle>
          <CardDescription>Pages in this workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          {pages.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileTextIcon />
                </EmptyMedia>
                <EmptyTitle>No pages yet</EmptyTitle>
                <EmptyDescription>
                  Use &ldquo;New page&rdquo; in the sidebar to create one.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col">
              {pages.map((page) => (
                <li key={page.id}>
                  <Link
                    href={`/app/p/${page.id}`}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <FileTextIcon
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span
                      className={cn(
                        "truncate",
                        !page.title.trim() && "text-muted-foreground"
                      )}
                    >
                      {displayPageTitle(page.title)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
