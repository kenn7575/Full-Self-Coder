import type { Octokit } from "@octokit/rest"
import { buildGitHubIssue, type SentryIssueEvent } from "@/lib/sentry-webhook"

export type IssueGateway = {
  findOpenOrClosedIssueByMarker(marker: string): Promise<number | null>
  listIssueNumbersByMarker(marker: string): Promise<number[]>
  countOpenIssuesWithLabel(label: string): Promise<number>
  createIssue(i: {
    title: string
    body: string
    labels: string[]
  }): Promise<number>
  closeAsDuplicate(number: number, duplicateOf: number): Promise<void>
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
  const marker = `sentry-issue:${e.issueId}`

  if (e.environment && e.environment !== "production") {
    return { status: "ignored", reason: `environment ${e.environment}` }
  }

  const existing = await gw.findOpenOrClosedIssueByMarker(marker)
  if (existing !== null) return { status: "duplicate", number: existing }

  if ((await gw.countOpenIssuesWithLabel("source:sentry")) >= stormCap) {
    return { status: "capped" }
  }

  const created = await gw.createIssue(buildGitHubIssue(e))

  // Close the find-then-create race: a concurrent request may have created a
  // twin. The lowest-numbered issue wins; later ones close themselves.
  const twins = (await gw.listIssueNumbersByMarker(marker)).filter(
    (n) => n < created
  )
  if (twins.length > 0) {
    const lowest = Math.min(...twins)
    await gw.closeAsDuplicate(created, lowest)
    return { status: "duplicate", number: lowest }
  }

  return { status: "created", number: created }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** True when `body` contains `marker` as a whole line (LF or CRLF). */
export function bodyHasMarker(body: string | null | undefined, marker: string) {
  return new RegExp("^" + escapeRegExp(marker) + "\\r?$", "m").test(body ?? "")
}

export function githubIssueGateway(
  octokit: Octokit,
  coords: { owner: string; repo: string }
): IssueGateway {
  const { owner, repo } = coords

  async function listSentryIssues() {
    const { data } = await octokit.issues.listForRepo({
      owner,
      repo,
      labels: "source:sentry",
      state: "all",
      sort: "created",
      direction: "desc",
      per_page: 100,
    })
    return data.filter((i) => !i.pull_request)
  }

  return {
    async findOpenOrClosedIssueByMarker(marker) {
      // The list API is read-your-writes consistent; the search index lags and
      // Sentry can fire two events for one issue within milliseconds.
      const hit = (await listSentryIssues()).find((i) =>
        bodyHasMarker(i.body, marker)
      )
      if (hit) return hit.number

      // Search is fuzzy (tokenised, prefix matches), so only an exact marker
      // line in the returned body counts.
      const res = await octokit.search.issuesAndPullRequests({
        q: `repo:${owner}/${repo} is:issue in:body "${marker}"`,
      })
      const match = res.data.items.find(
        (i) => !i.pull_request && bodyHasMarker(i.body, marker)
      )
      return match?.number ?? null
    },
    async listIssueNumbersByMarker(marker) {
      return (await listSentryIssues())
        .filter((i) => bodyHasMarker(i.body, marker))
        .map((i) => i.number)
    },
    async countOpenIssuesWithLabel(label) {
      const { data } = await octokit.issues.listForRepo({
        owner,
        repo,
        labels: label,
        state: "open",
        per_page: 100,
      })
      return data.filter((i) => !i.pull_request).length
    },
    async createIssue(i) {
      const { data } = await octokit.issues.create({ owner, repo, ...i })
      return data.number
    },
    async closeAsDuplicate(number, duplicateOf) {
      await octokit.issues.createComment({
        owner,
        repo,
        issue_number: number,
        body: `Duplicate of #${duplicateOf}`,
      })
      await octokit.issues.update({
        owner,
        repo,
        issue_number: number,
        state: "closed",
        state_reason: "not_planned",
      })
    },
  }
}
