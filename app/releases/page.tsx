import type { Metadata } from "next"
import Link from "next/link"

import { ReleaseItem } from "@/components/releases/release-item"
import { buttonVariants } from "@/components/ui/button"
import { getReleasesCached } from "@/lib/releases"

export const metadata: Metadata = {
  title: "Releases",
}

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value
  const page = Number(raw)
  return Number.isInteger(page) && page >= 1 ? page : 1
}

function pageHref(page: number): string {
  return page === 1 ? "/releases" : `/releases?page=${page}`
}

export default async function ReleasesPage({
  searchParams,
}: PageProps<"/releases">) {
  const page = parsePage((await searchParams).page)

  let data: Awaited<ReturnType<typeof getReleasesCached>> | undefined
  try {
    data = await getReleasesCached(page)
  } catch {
    data = undefined
  }

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl min-w-0 flex-col gap-8 p-6 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-medium tracking-tight">Releases</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Every merged pull request is a release. This is what the agents
          shipped, and why.
        </p>
      </div>

      {!data ? (
        <p className="text-sm text-muted-foreground">
          Couldn&apos;t load releases right now.
        </p>
      ) : data.releases.length === 0 ? (
        <p className="text-sm text-muted-foreground">No releases yet.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {data.releases.map((release) => (
            <ReleaseItem key={release.prNumber} release={release} />
          ))}
        </ul>
      )}

      {data && (page > 1 || data.hasMore) && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          {page > 1 && (
            <Link
              href={pageHref(page - 1)}
              className={buttonVariants({ variant: "outline" })}
            >
              Newer
            </Link>
          )}
          {data.hasMore && (
            <Link
              href={pageHref(page + 1)}
              className={buttonVariants({ variant: "outline" })}
            >
              Older
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}
