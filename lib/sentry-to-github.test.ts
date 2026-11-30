import { describe, expect, it, vi } from "vitest"
import type { Octokit } from "@octokit/rest"
import {
  bodyHasMarker,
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
    listIssueNumbersByMarker: vi.fn<IssueGateway["listIssueNumbersByMarker"]>(
      async () => [99]
    ),
    createIssue: vi.fn(async () => 99),
    closeAsDuplicate: vi.fn<IssueGateway["closeAsDuplicate"]>(async () => {}),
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
  it("does not close anything when the recheck shows only itself", async () => {
    const gw = fakeGateway({ listIssueNumbersByMarker: async () => [99] })
    expect(await createIssueFromSentry(event, gw)).toEqual({
      status: "created",
      number: 99,
    })
    expect(gw.closeAsDuplicate).not.toHaveBeenCalled()
  })
  it("closes itself as duplicate when the recheck finds a lower-numbered twin", async () => {
    const gw = fakeGateway({
      listIssueNumbersByMarker: async () => [99, 95, 97],
    })
    expect(await createIssueFromSentry(event, gw)).toEqual({
      status: "duplicate",
      number: 95,
    })
    expect(gw.closeAsDuplicate).toHaveBeenCalledWith(99, 95)
  })
  it("ignores higher-numbered twins (they close themselves)", async () => {
    const gw = fakeGateway({ listIssueNumbersByMarker: async () => [99, 120] })
    expect((await createIssueFromSentry(event, gw)).status).toBe("created")
    expect(gw.closeAsDuplicate).not.toHaveBeenCalled()
  })
})

describe("bodyHasMarker", () => {
  it("matches whole lines with LF or CRLF endings", () => {
    expect(bodyHasMarker("sentry-issue:42", "sentry-issue:42")).toBe(true)
    expect(bodyHasMarker("a\r\nsentry-issue:42\r\nb", "sentry-issue:42")).toBe(
      true
    )
    expect(bodyHasMarker("a\r\nsentry-issue:42", "sentry-issue:42")).toBe(true)
  })
  it("rejects prefixes, suffixes and empty bodies", () => {
    expect(bodyHasMarker("sentry-issue:420\r\n", "sentry-issue:42")).toBe(false)
    expect(bodyHasMarker("x sentry-issue:42", "sentry-issue:42")).toBe(false)
    expect(bodyHasMarker(null, "sentry-issue:42")).toBe(false)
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
      { number: 3, body: "x\nsentry-issue:42\ny" },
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
      [{ number: 8, body: "x\nsentry-issue:42\ny" }]
    )
    const n = await githubIssueGateway(
      octokit,
      coords
    ).findOpenOrClosedIssueByMarker("sentry-issue:42")
    expect(n).toBe(8)
    expect(search).toHaveBeenCalledWith({
      q: 'repo:o/r is:issue in:body "sentry-issue:42"',
    })
  })

  it("ignores fuzzy search hits without the exact marker line", async () => {
    const { octokit } = fakeOctokit(
      [],
      [
        { number: 8, body: "sentry-issue:420" },
        { number: 9, body: "mentions sentry-issue:42 inline" },
        { number: 10, body: "sentry-issue:42", pull_request: {} },
        { number: 11, body: null },
        { number: 12, body: "a\r\nsentry-issue:42\r\nb" },
      ]
    )
    expect(
      await githubIssueGateway(octokit, coords).findOpenOrClosedIssueByMarker(
        "sentry-issue:42"
      )
    ).toBe(12)
  })

  it("returns null when every search hit is fuzzy", async () => {
    const { octokit } = fakeOctokit([], [{ number: 8, body: "sentry-issue:4" }])
    expect(
      await githubIssueGateway(octokit, coords).findOpenOrClosedIssueByMarker(
        "sentry-issue:42"
      )
    ).toBeNull()
  })

  it("returns null when neither finds anything", async () => {
    const { octokit } = fakeOctokit([])
    expect(
      await githubIssueGateway(octokit, coords).findOpenOrClosedIssueByMarker(
        "m"
      )
    ).toBeNull()
  })

  it("matches the marker as a whole line only", async () => {
    const { octokit } = fakeOctokit([
      { number: 5, body: "a\nsentry-issue:42\nb" },
    ])
    const gw = githubIssueGateway(octokit, coords)
    expect(await gw.listIssueNumbersByMarker("sentry-issue:4")).toEqual([])
    expect(await gw.listIssueNumbersByMarker("sentry-issue:42")).toEqual([5])
  })

  it("matches the marker in CRLF bodies", async () => {
    const { octokit } = fakeOctokit([
      { number: 5, body: "a\r\nsentry-issue:42\r\nb" },
      { number: 6, body: "sentry-issue:42\r\n" },
    ])
    expect(
      await githubIssueGateway(octokit, coords).listIssueNumbersByMarker(
        "sentry-issue:42"
      )
    ).toEqual([5, 6])
  })

  it("listIssueNumbersByMarker skips PRs", async () => {
    const { octokit } = fakeOctokit([
      { number: 5, body: "sentry-issue:42", pull_request: {} },
      { number: 6, body: "sentry-issue:42" },
    ])
    expect(
      await githubIssueGateway(octokit, coords).listIssueNumbersByMarker(
        "sentry-issue:42"
      )
    ).toEqual([6])
  })

  it("closeAsDuplicate comments then closes as not_planned", async () => {
    const { octokit } = fakeOctokit([])
    const createComment = vi.fn<(p: unknown) => Promise<object>>(
      async () => ({})
    )
    const update = vi.fn<(p: unknown) => Promise<object>>(async () => ({}))
    Object.assign(octokit.issues, { createComment, update })
    await githubIssueGateway(octokit, coords).closeAsDuplicate(9, 3)
    expect(createComment).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      issue_number: 9,
      body: "Duplicate of #3",
    })
    expect(update).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      issue_number: 9,
      state: "closed",
      state_reason: "not_planned",
    })
  })

  it("storm cap count excludes pull requests", async () => {
    const { octokit } = fakeOctokit([
      { number: 1 },
      { number: 2, pull_request: {} },
    ])
    expect(
      await githubIssueGateway(octokit, coords).countOpenIssuesWithLabel(
        "source:sentry"
      )
    ).toBe(1)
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
