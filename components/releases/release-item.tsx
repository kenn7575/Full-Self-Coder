import { deploymentLabel } from "@/components/releases/deployment-label"
import { Badge } from "@/components/ui/badge"
import type { Release } from "@/lib/releases"

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" })

const linkClass =
  "underline-offset-4 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline"

function triggerLabel(release: Release): string {
  switch (release.trigger) {
    case "daily-feature":
      return "Daily feature"
    case "refactor":
      return "Refactor"
    case "manual":
      return "Manual"
    case "fix":
      return release.source ? `Fix · ${release.source}` : "Fix"
  }
}

function issueUrl(release: Release): string | undefined {
  if (release.sourceIssue === undefined) return undefined
  return release.prUrl.replace(/\/pull\/\d+$/, `/issues/${release.sourceIssue}`)
}

function DeploymentLink({ deployment }: { deployment: Release["deployment"] }) {
  if (deployment.status === "ready" && deployment.url) {
    return (
      <a href={deployment.url} className={linkClass}>
        Deployment
      </a>
    )
  }
  return <span>{deploymentLabel(deployment)}</span>
}

/** One merged PR, rendered as a changelog entry. */
export function ReleaseItem({ release }: { release: Release }) {
  const issue = issueUrl(release)

  return (
    <li
      data-testid="release-item"
      className="flex min-w-0 flex-col gap-2 py-5 first:pt-0"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <time dateTime={release.mergedAt}>
          {dateFormat.format(new Date(release.mergedAt))}
        </time>
        <Badge variant="secondary">{triggerLabel(release)}</Badge>
      </div>
      <h2 className="text-base font-medium tracking-tight break-words">
        {release.title}
      </h2>
      {release.notes.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-muted-foreground">
          {release.notes.map((note, i) => (
            <li key={i} className="break-words">
              {note}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {release.sha && (
          <a href={release.commitUrl} className={`font-mono ${linkClass}`}>
            {release.shortSha}
          </a>
        )}
        <DeploymentLink deployment={release.deployment} />
        <a href={release.prUrl} className={linkClass}>
          PR #{release.prNumber}
        </a>
        {issue && (
          <a href={issue} className={linkClass}>
            Issue #{release.sourceIssue}
          </a>
        )}
      </div>
    </li>
  )
}
