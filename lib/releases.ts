import "server-only"
import { unstable_cache } from "next/cache"
import { parseAutoMeta } from "@/lib/auto-meta.mjs"
import { getGitHubClient, getRepoCoords } from "@/lib/github"

export type TriggerKind = "daily-feature" | "fix" | "refactor" | "manual"

export type DeploymentInfo = {
  status: "ready" | "pending" | "failed"
  url?: string
}

export type Release = {
  prNumber: number
  title: string
  prUrl: string
  mergedAt: string
  sha: string
  shortSha: string
  commitUrl: string
  trigger: TriggerKind
  source?: string
  sourceIssue?: number
  notes: string[]
  deployment: DeploymentInfo
}

const PER_PAGE = 30
const TRIGGERS: TriggerKind[] = ["daily-feature", "fix", "refactor", "manual"]

function isTrigger(value: unknown): value is TriggerKind {
  return typeof value === "string" && (TRIGGERS as string[]).includes(value)
}

export function extractReleaseNotes(
  body: string | null | undefined,
  fallbackTitle: string
): string[] {
  const notes: string[] = []
  let inSection = false
  for (const line of (body ?? "").split(/\r?\n/)) {
    if (/^##\s+/.test(line)) {
      inSection = /^##\s+Release notes\s*$/i.test(line)
      continue
    }
    if (!inSection) continue
    const match = /^\s*[-*]\s+(.*\S)\s*$/.exec(line)
    if (match) notes.push(match[1])
  }
  return notes.length > 0 ? notes : [fallbackTitle]
}

export function classifyTrigger(
  labels: string[],
  meta: Record<string, unknown> | null
): { trigger: TriggerKind; source?: string; sourceIssue?: number } {
  const labelValue = (prefix: string) =>
    labels.find((l) => l.startsWith(prefix))?.slice(prefix.length)

  const fromLabel = labelValue("trigger:")
  let trigger: TriggerKind = "manual"
  if (isTrigger(fromLabel)) trigger = fromLabel
  else if (isTrigger(meta?.trigger)) trigger = meta.trigger

  const source =
    labelValue("source:") ??
    (typeof meta?.source === "string" ? meta.source : undefined)
  const sourceIssue = typeof meta?.issue === "number" ? meta.issue : undefined

  const result: {
    trigger: TriggerKind
    source?: string
    sourceIssue?: number
  } = { trigger }
  if (source) result.source = source
  if (sourceIssue !== undefined) result.sourceIssue = sourceIssue
  return result
}

export function isProductionEnvironment(name: string): boolean {
  return name.startsWith("Production")
}

function newestFirst<T extends { created_at: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  )
}

export function resolveDeployment(
  statuses: {
    state: string
    environment_url?: string | null
    created_at: string
  }[]
): DeploymentInfo {
  const newest = newestFirst(statuses)[0]
  if (!newest) return { status: "pending" }
  if (newest.state === "success") {
    return newest.environment_url
      ? { status: "ready", url: newest.environment_url }
      : { status: "ready" }
  }
  if (newest.state === "failure" || newest.state === "error") {
    return { status: "failed" }
  }
  return { status: "pending" }
}

/**
 * The Vercel GitHub integration may report a build only as a commit status
 * (context "Vercel") without creating a GitHub Deployment. Its `target_url`
 * links to that exact deployment in Vercel.
 */
async function lookupVercelCommitStatus(
  octokit: ReturnType<typeof getGitHubClient>,
  owner: string,
  repo: string,
  sha: string
): Promise<DeploymentInfo> {
  const { data: statuses } = await octokit.rest.repos.listCommitStatusesForRef({
    owner,
    repo,
    ref: sha,
    per_page: 100,
  })
  return resolveDeployment(
    statuses
      .filter((s) => s.context === "Vercel")
      .map((s) => ({
        state: s.state,
        environment_url: s.target_url,
        created_at: s.created_at,
      }))
  )
}

async function lookupDeployment(
  octokit: ReturnType<typeof getGitHubClient>,
  owner: string,
  repo: string,
  sha: string
): Promise<DeploymentInfo> {
  const { data: deployments } = await octokit.rest.repos.listDeployments({
    owner,
    repo,
    sha,
    per_page: 100,
  })
  const production = newestFirst(
    deployments.filter((d) => isProductionEnvironment(d.environment))
  )[0]
  if (!production) {
    return lookupVercelCommitStatus(octokit, owner, repo, sha)
  }
  const { data: statuses } = await octokit.rest.repos.listDeploymentStatuses({
    owner,
    repo,
    deployment_id: production.id,
    per_page: 100,
  })
  return resolveDeployment(statuses)
}

export async function listReleases(
  page: number
): Promise<{ releases: Release[]; hasMore: boolean }> {
  const octokit = getGitHubClient()
  const { owner, repo } = getRepoCoords()
  // Sort by creation: `updated` reorders PRs between page requests (any
  // comment or label bumps them), which skips or repeats entries when paging.
  const { data } = await octokit.rest.pulls.list({
    owner,
    repo,
    state: "closed",
    base: "main",
    sort: "created",
    direction: "desc",
    per_page: PER_PAGE,
    page,
  })

  // Within the page, show merges newest first.
  const merged = data
    .filter((pr) => pr.merged_at)
    .sort((a, b) => Date.parse(b.merged_at!) - Date.parse(a.merged_at!))

  const releases = await Promise.all(
    merged.map(async (pr): Promise<Release> => {
      const sha = pr.merge_commit_sha ?? ""
      let deployment: DeploymentInfo = { status: "pending" }
      if (sha) {
        try {
          deployment = await lookupDeployment(octokit, owner, repo, sha)
        } catch (error) {
          console.error(
            `Release deployment lookup failed for PR #${pr.number}`,
            error
          )
        }
      }
      const labels = pr.labels.map((l) =>
        typeof l === "string" ? l : (l.name ?? "")
      )
      return {
        prNumber: pr.number,
        title: pr.title,
        prUrl: pr.html_url,
        mergedAt: pr.merged_at!,
        sha,
        shortSha: sha.slice(0, 7),
        commitUrl: `https://github.com/${owner}/${repo}/commit/${sha}`,
        ...classifyTrigger(labels, parseAutoMeta(pr.body ?? "")),
        notes: extractReleaseNotes(pr.body, pr.title),
        deployment,
      }
    })
  )

  return { releases, hasMore: data.length === PER_PAGE }
}

/** Cached for 300s per page (non-cacheComponents model: unstable_cache). */
export function getReleasesCached(page: number) {
  return unstable_cache(() => listReleases(page), ["releases", String(page)], {
    revalidate: 300,
    tags: ["releases"],
  })()
}
