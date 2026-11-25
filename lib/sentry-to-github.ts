import type { Octokit } from "@octokit/rest"
import { buildGitHubIssue, type SentryIssueEvent } from "@/lib/sentry-webhook"

export type IssueGateway = {
  findOpenOrClosedIssueByMarker(marker: string): Promise<number | null>
  countOpenIssuesWithLabel(label: string): Promise<number>
  createIssue(i: {
    title: string
    body: string
    labels: string[]
  }): Promise<number>
}

export type SentrySyncResult =
  | { status: "created" | "duplicate"; number: number }
  | { status: "capped" }
  | { status: "ignored"; reason: string }

export async function createIssueFromSentry(
  e: SentryIssueEvent,
  gw: IssueGateway,
  opts: { stormCap?: number } = {}
): Promise<SentrySyncResult> {
  const stormCap = opts.stormCap ?? 10

  if (e.environment && e.environment !== "production") {
    return { status: "ignored", reason: `environment ${e.environment}` }
  }

  const existing = await gw.findOpenOrClosedIssueByMarker(
    `sentry-issue:${e.issueId}`
  )
  if (existing !== null) return { status: "duplicate", number: existing }

  if ((await gw.countOpenIssuesWithLabel("source:sentry")) >= stormCap) {
    return { status: "capped" }
  }

  return {
    status: "created",
    number: await gw.createIssue(buildGitHubIssue(e)),
  }
}

export function githubIssueGateway(
  octokit: Octokit,
  coords: { owner: string; repo: string }
): IssueGateway {
  const { owner, repo } = coords
  return {
    async findOpenOrClosedIssueByMarker(marker) {
      // The list API is read-your-writes consistent; the search index lags and
      // Sentry can fire two events for one issue within milliseconds.
      const { data } = await octokit.issues.listForRepo({
        owner,
        repo,
        labels: "source:sentry",
        state: "all",
        sort: "created",
        direction: "desc",
        per_page: 100,
      })
      const hit = data.find((i) => !i.pull_request && i.body?.includes(marker))
      if (hit) return hit.number

      const res = await octokit.search.issuesAndPullRequests({
        q: `repo:${owner}/${repo} is:issue "${marker}"`,
      })
      return res.data.items[0]?.number ?? null
    },
    async countOpenIssuesWithLabel(label) {
      const { data } = await octokit.issues.listForRepo({
        owner,
        repo,
        labels: label,
        state: "open",
        per_page: 100,
      })
      return data.length
    },
    async createIssue(i) {
      const { data } = await octokit.issues.create({ owner, repo, ...i })
      return data.number
    },
  }
}
