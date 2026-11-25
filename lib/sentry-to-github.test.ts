import { describe, expect, it, vi } from "vitest"
import type { Octokit } from "@octokit/rest"
import {
  createIssueFromSentry,
  githubIssueGateway,
  type IssueGateway,
} from "@/lib/sentry-to-github"

const event = { issueId: "42", title: "Boom", url: "https://sentry.io/x/42" }

function fakeGateway(over: Partial<IssueGateway> = {}) {
  const gw = {
    findOpenOrClosedIssueByMarker: vi.fn<
      IssueGateway["findOpenOrClosedIssueByMarker"]
    >(async () => null),
    countOpenIssuesWithLabel: vi.fn<IssueGateway["countOpenIssuesWithLabel"]>(
      async () => 0
    ),
    createIssue: vi.fn(async () => 99),
    ...over,
  }
  return gw as IssueGateway & typeof gw
}

describe("createIssueFromSentry", () => {
  it("creates issue when new", async () => {
    const gw = fakeGateway()
    expect(await createIssueFromSentry(event, gw)).toEqual({
      status: "created",
      number: 99,
    })
    expect(gw.findOpenOrClosedIssueByMarker).toHaveBeenCalledWith(
      "sentry-issue:42"
    )
  })
  it("returns duplicate when marker exists", async () => {
    const gw = fakeGateway({ findOpenOrClosedIssueByMarker: async () => 7 })
    expect(await createIssueFromSentry(event, gw)).toEqual({
      status: "duplicate",
      number: 7,
    })
    expect(gw.createIssue).not.toHaveBeenCalled()
  })
  it("caps at 10 open sentry issues", async () => {
    const gw = fakeGateway({ countOpenIssuesWithLabel: async () => 10 })
    expect(await createIssueFromSentry(event, gw)).toEqual({ status: "capped" })
    expect(gw.createIssue).not.toHaveBeenCalled()
  })
  it("ignores non-production environment", async () => {
    const gw = fakeGateway()
    const r = await createIssueFromSentry(
      { ...event, environment: "development" },
      gw
    )
    expect(r.status).toBe("ignored")
    expect(gw.findOpenOrClosedIssueByMarker).not.toHaveBeenCalled()
  })
  it("treats missing environment as production", async () => {
    const gw = fakeGateway()
    expect((await createIssueFromSentry(event, gw)).status).toBe("created")
  })
})

describe("githubIssueGateway", () => {
  const coords = { owner: "o", repo: "r" }
  function fakeOctokit(listData: unknown[], searchData: unknown[] = []) {
    const listForRepo = vi.fn<(p: unknown) => Promise<{ data: unknown[] }>>(
      async () => ({ data: listData })
    )
    const search = vi.fn<
      (p: unknown) => Promise<{ data: { items: unknown[] } }>
    >(async () => ({
      data: { items: searchData },
    }))
    const octokit = {
      issues: { listForRepo, create: vi.fn() },
      search: { issuesAndPullRequests: search },
    } as unknown as Octokit
    return { octokit, listForRepo, search }
  }

  it("returns list hit early without searching, skipping PRs", async () => {
    const { octokit, listForRepo, search } = fakeOctokit([
      { number: 1, body: "sentry-issue:42", pull_request: {} },
      { number: 2, body: "other" },
      { number: 3, body: "x sentry-issue:42 y" },
    ])
    const n = await githubIssueGateway(
      octokit,
      coords
    ).findOpenOrClosedIssueByMarker("sentry-issue:42")
    expect(n).toBe(3)
    expect(listForRepo).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      labels: "source:sentry",
      state: "all",
      sort: "created",
      direction: "desc",
      per_page: 100,
    })
    expect(search).not.toHaveBeenCalled()
  })

  it("falls through to search on list miss", async () => {
    const { octokit, search } = fakeOctokit(
      [{ number: 2, body: "other" }],
      [{ number: 8 }]
    )
    const n = await githubIssueGateway(
      octokit,
      coords
    ).findOpenOrClosedIssueByMarker("sentry-issue:42")
    expect(n).toBe(8)
    expect(search).toHaveBeenCalledWith({
      q: 'repo:o/r is:issue "sentry-issue:42"',
    })
  })

  it("returns null when neither finds anything", async () => {
    const { octokit } = fakeOctokit([])
    expect(
      await githubIssueGateway(octokit, coords).findOpenOrClosedIssueByMarker(
        "m"
      )
    ).toBeNull()
  })

  it("counts open issues with label and creates issues", async () => {
    const { octokit, listForRepo } = fakeOctokit([{ number: 1 }, { number: 2 }])
    const create = vi.fn<(p: unknown) => Promise<{ data: { number: number } }>>(
      async () => ({ data: { number: 55 } })
    )
    ;(octokit.issues as unknown as { create: unknown }).create = create
    const gw = githubIssueGateway(octokit, coords)
    expect(await gw.countOpenIssuesWithLabel("source:sentry")).toBe(2)
    expect(listForRepo).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      labels: "source:sentry",
      state: "open",
      per_page: 100,
    })
    expect(await gw.createIssue({ title: "t", body: "b", labels: ["l"] })).toBe(
      55
    )
    expect(create).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      title: "t",
      body: "b",
      labels: ["l"],
    })
  })
})
