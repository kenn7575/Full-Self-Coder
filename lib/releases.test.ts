import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { parseAutoMeta } from "@/lib/auto-meta.mjs"
import { normalizePrBody } from "@/scripts/ci/open-pr.mjs"

const mocks = vi.hoisted(() => ({
  pullsList: vi.fn(),
  listDeployments: vi.fn(),
  listDeploymentStatuses: vi.fn(),
  listCommitStatusesForRef: vi.fn(),
}))

vi.mock("@/lib/github", () => ({
  getRepoCoords: () => ({ owner: "o", repo: "r" }),
  getGitHubClient: () => ({
    rest: {
      pulls: { list: mocks.pullsList },
      repos: {
        listDeployments: mocks.listDeployments,
        listDeploymentStatuses: mocks.listDeploymentStatuses,
        listCommitStatusesForRef: mocks.listCommitStatusesForRef,
      },
    },
  }),
}))

vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: T) => fn,
}))

import {
  classifyTrigger,
  extractReleaseNotes,
  isProductionEnvironment,
  listReleases,
  parseVercelDashboardUrl,
  resolveDeployment,
} from "@/lib/releases"

describe("extractReleaseNotes", () => {
  it("extracts bullets under Release notes", () => {
    const body =
      "## Summary\nx\n\n## Release notes\n- Added a thing\n* Fixed other\n"
    expect(extractReleaseNotes(body, "T")).toEqual([
      "Added a thing",
      "Fixed other",
    ])
  })
  it("stops at next heading", () => {
    const body = "## Release notes\n- One\n## Testing\n- Not me\n"
    expect(extractReleaseNotes(body, "T")).toEqual(["One"])
  })
  it("falls back to title", () => {
    expect(extractReleaseNotes(null, "Title")).toEqual(["Title"])
    expect(extractReleaseNotes("## Summary\n- a", "Title")).toEqual(["Title"])
  })
})

describe("classifyTrigger", () => {
  it("classifies by trigger label", () => {
    expect(
      classifyTrigger(["trigger:fix"], { trigger: "refactor" }).trigger
    ).toBe("fix")
  })
  it("classifies by meta when unlabeled", () => {
    expect(classifyTrigger([], { trigger: "refactor" }).trigger).toBe(
      "refactor"
    )
  })
  it("classifies unlabeled PR as manual", () => {
    expect(classifyTrigger([], null).trigger).toBe("manual")
  })
  it("reads source label and issue", () => {
    expect(
      classifyTrigger(["trigger:fix", "source:sentry"], { issue: 12 })
    ).toEqual({
      trigger: "fix",
      source: "sentry",
      sourceIssue: 12,
    })
  })
})

describe("PR template auto-meta", () => {
  const template = readFileSync(
    new URL("../.github/pull_request_template.md", import.meta.url),
    "utf8"
  )
  const staleMarker =
    '<!-- auto-meta: {"trigger":"fix","source":"sentry","issue":123} -->'

  it("template carries no auto-meta marker", () => {
    expect(parseAutoMeta(template)).toBeNull()
  })
  it("the workflow trigger wins over a marker copied into the body", () => {
    for (const body of [template, `${template}\n${staleMarker}\n`]) {
      const out = normalizePrBody(body, {
        trigger: "daily-feature",
        title: "feat: x",
      })
      expect(classifyTrigger([], parseAutoMeta(out))).toEqual({
        trigger: "daily-feature",
      })
    }
  })
  it("a human PR from the template, no labels, is manual", () => {
    expect(classifyTrigger([], parseAutoMeta(template))).toEqual({
      trigger: "manual",
    })
  })
})

describe("isProductionEnvironment", () => {
  it('accepts "Production – next-app"', () => {
    expect(isProductionEnvironment("Production – next-app")).toBe(true)
    expect(isProductionEnvironment("Preview – next-app")).toBe(false)
  })
})

describe("resolveDeployment", () => {
  it("newest success → ready with url", () => {
    expect(
      resolveDeployment([
        { state: "pending", created_at: "2026-01-01T00:00:00Z" },
        {
          state: "success",
          environment_url: "https://x.app",
          created_at: "2026-01-02T00:00:00Z",
        },
      ])
    ).toEqual({ status: "ready", url: "https://x.app" })
  })
  it("failure → failed", () => {
    expect(
      resolveDeployment([
        { state: "failure", created_at: "2026-01-02T00:00:00Z" },
      ])
    ).toEqual({ status: "failed" })
  })
  it("empty → pending", () => {
    expect(resolveDeployment([])).toEqual({ status: "pending" })
  })
})

describe("parseVercelDashboardUrl", () => {
  it("extracts team slug and deployment id", () => {
    expect(
      parseVercelDashboardUrl(
        "https://vercel.com/my-team/full-self-coder/3Evvpj5GCguMYjsscDXwnWv1m8Fq"
      )
    ).toEqual({
      team: "my-team",
      deploymentId: "dpl_3Evvpj5GCguMYjsscDXwnWv1m8Fq",
    })
  })
  it("rejects anything that is not a Vercel dashboard deployment URL", () => {
    expect(parseVercelDashboardUrl(null)).toBeUndefined()
    expect(parseVercelDashboardUrl("https://x.vercel.app/a/b/c")).toBeUndefined()
    expect(parseVercelDashboardUrl("https://vercel.com/team")).toBeUndefined()
    expect(parseVercelDashboardUrl("not a url")).toBeUndefined()
  })
})

describe("listReleases", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  const sha = "abcdef1234567890"
  const pr = (over: Record<string, unknown>) => ({
    number: 1,
    title: "PR",
    html_url: "https://github.com/o/r/pull/1",
    body: "## Release notes\n- Did it",
    labels: [{ name: "trigger:fix" }],
    merged_at: "2026-01-02T00:00:00Z",
    merge_commit_sha: sha,
    ...over,
  })

  it("maps PRs", async () => {
    mocks.pullsList.mockResolvedValue({
      data: [pr({}), pr({ number: 2, merged_at: null })],
    })
    mocks.listDeployments.mockResolvedValue({
      data: [
        {
          id: 1,
          environment: "Preview – x",
          created_at: "2026-01-03T00:00:00Z",
        },
        {
          id: 2,
          environment: "Production – x",
          created_at: "2026-01-02T00:00:00Z",
        },
      ],
    })
    mocks.listDeploymentStatuses.mockResolvedValue({
      data: [
        {
          state: "success",
          environment_url: "https://x.app",
          created_at: "2026-01-02T00:01:00Z",
        },
      ],
    })
    const { releases, hasMore } = await listReleases(1)
    expect(mocks.pullsList).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      state: "closed",
      base: "main",
      sort: "created",
      direction: "desc",
      per_page: 30,
      page: 1,
    })
    expect(hasMore).toBe(false)
    expect(releases).toHaveLength(1)
    expect(releases[0]).toMatchObject({
      prNumber: 1,
      shortSha: "abcdef1",
      commitUrl: `https://github.com/o/r/commit/${sha}`,
      trigger: "fix",
      notes: ["Did it"],
      deployment: { status: "ready", url: "https://x.app" },
    })
    expect(releases[0].shortSha).toHaveLength(7)
    expect(mocks.listDeploymentStatuses).toHaveBeenCalledWith(
      expect.objectContaining({ deployment_id: 2 })
    )
  })

  it("orders merged PRs in the page by merged_at, newest first", async () => {
    mocks.pullsList.mockResolvedValue({
      data: [
        pr({ number: 1, merged_at: "2026-01-01T00:00:00Z" }),
        pr({ number: 2, merged_at: "2026-01-05T00:00:00Z" }),
        pr({ number: 3, merged_at: null }),
        pr({ number: 4, merged_at: "2026-01-03T00:00:00Z" }),
      ],
    })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    const { releases } = await listReleases(2)
    expect(releases.map((r) => r.prNumber)).toEqual([2, 4, 1])
    expect(mocks.pullsList).toHaveBeenCalledWith(
      expect.objectContaining({ sort: "created", page: 2 })
    )
  })

  it("marks PR pending when no production deployment", async () => {
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    mocks.listCommitStatusesForRef.mockResolvedValue({ data: [] })
    const { releases } = await listReleases(1)
    expect(releases[0].deployment).toEqual({ status: "pending" })
  })

  const vercelStatuses = {
    data: [
      {
        context: "Vercel",
        state: "success",
        target_url: "https://vercel.com/team/app/abc",
        created_at: "2026-01-02T00:02:00Z",
      },
      {
        context: "Vercel",
        state: "pending",
        target_url: "https://vercel.com/team/app/abc",
        created_at: "2026-01-02T00:01:00Z",
      },
      {
        context: "ci/other",
        state: "failure",
        target_url: "https://ci.example/1",
        created_at: "2026-01-02T00:03:00Z",
      },
    ],
  }

  it("falls back to the Vercel commit status when there is no GitHub deployment", async () => {
    // Issue #4: the Vercel integration reports via commit statuses only, so
    // every release showed "deploying…" forever.
    vi.stubEnv("VERCEL_TOKEN", "")
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    mocks.listCommitStatusesForRef.mockResolvedValue(vercelStatuses)
    const { releases } = await listReleases(1)
    expect(mocks.listCommitStatusesForRef).toHaveBeenCalledWith(
      expect.objectContaining({ owner: "o", repo: "r", ref: sha })
    )
    // Issue #6: the status target_url is the Vercel dashboard, which visitors
    // cannot open. Without a Vercel token there is no public URL to link.
    expect(releases[0].deployment).toEqual({ status: "ready" })
  })

  it("resolves the Vercel commit status to the public deployment URL", async () => {
    // Issue #6: link the deployment itself (*.vercel.app), not the dashboard.
    vi.stubEnv("VERCEL_TOKEN", "tok")
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ url: "app-abc123-team.vercel.app" }), {
        status: 200,
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    mocks.listCommitStatusesForRef.mockResolvedValue(vercelStatuses)
    const { releases } = await listReleases(1)
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.vercel.com/v13/deployments/dpl_abc?slug=team",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer tok" }),
      })
    )
    expect(releases[0].deployment).toEqual({
      status: "ready",
      url: "https://app-abc123-team.vercel.app",
    })
  })

  it("never links the Vercel dashboard when the Vercel API lookup fails", async () => {
    vi.stubEnv("VERCEL_TOKEN", "tok")
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("nope", { status: 403 }))
    )
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    mocks.listCommitStatusesForRef.mockResolvedValue(vercelStatuses)
    const { releases } = await listReleases(1)
    expect(releases[0].deployment).toEqual({ status: "ready" })
  })

  it("reports a failed Vercel commit status as failed", async () => {
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockResolvedValue({ data: [] })
    mocks.listCommitStatusesForRef.mockResolvedValue({
      data: [
        {
          context: "Vercel",
          state: "error",
          target_url: "https://vercel.com/team/app/abc",
          created_at: "2026-01-02T00:02:00Z",
        },
      ],
    })
    const { releases } = await listReleases(1)
    expect(releases[0].deployment).toEqual({ status: "failed" })
  })

  it("isolates per-PR lookup failures", async () => {
    mocks.pullsList.mockResolvedValue({ data: [pr({})] })
    mocks.listDeployments.mockRejectedValue(new Error("boom"))
    const { releases } = await listReleases(1)
    expect(releases[0].deployment).toEqual({ status: "pending" })
    expect(console.error).toHaveBeenCalled()
  })

  it("throws when pulls.list fails", async () => {
    mocks.pullsList.mockRejectedValue(new Error("down"))
    await expect(listReleases(1)).rejects.toThrow("down")
  })
})
