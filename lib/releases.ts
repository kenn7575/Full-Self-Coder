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
 * Parses a Vercel dashboard deployment URL
 * (`https://vercel.com/<team>/<project>/<id>`), as used in the "Vercel"
 * commit status `target_url`.
 */
export function parseVercelDashboardUrl(
  value: string | null | undefined
): { team: string; deploymentId: string } | undefined {
  if (!value) return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  if (url.hostname !== "vercel.com") return undefined
  const parts = url.pathname.split("/").filter(Boolean)
  if (parts.length !== 3) return undefined
  const [team, , id] = parts
  return {
    team,
    deploymentId: id.startsWith("dpl_") ? id : `dpl_${id}`,
  }
}

/**
 * Resolves a deployment id to its public `*.vercel.app` URL via the Vercel
 * API. Needs `VERCEL_TOKEN`; returns undefined when unset or on any failure.
 */
async function fetchVercelDeploymentUrl(
  team: string,
  deploymentId: string
): Promise<string | undefined> {
  const token = process.env.VERCEL_TOKEN
  if (!token) return undefined
  try {
    const res = await fetch(
      `https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}?slug=${encodeURIComponent(team)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    )
    if (!res.ok) {
      console.error(`Vercel deployment lookup failed: HTTP ${res.status}`)
      return undefined
    }
    const data = (await res.json()) as { url?: unknown }
    return typeof data.url === "string" && data.url
      ? `https://${data.url}`
      : undefined
  } catch (error) {
    console.error("Vercel deployment lookup failed", error)
    return undefined
  }
}

/**
 * The Vercel GitHub integration may report a build only as a commit status
 * (context "Vercel") without creating a GitHub Deployment. Its `target_url`
 * is the Vercel dashboard page, which visitors cannot open, so it is never
 * exposed; it is resolved to the public deployment URL instead.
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
  const vercel = newestFirst(statuses.filter((s) => s.context === "Vercel"))
  const { status } = resolveDeployment(vercel)
  if (status !== "ready") return { status }
  const dashboard = parseVercelDashboardUrl(vercel[0].target_url)
  const url =
    dashboard &&
    (await fetchVercelDeploymentUrl(dashboard.team, dashboard.deploymentId))
  return url ? { status, url } : { status }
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
