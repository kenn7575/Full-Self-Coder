import { describe, expect, it } from "vitest"
import { parseAutoMeta } from "../../lib/auto-meta.mjs"
import {
  assertPublishableBranch,
  normalizePrBody,
  prLabels,
  rewriteScreenshotLinks,
  uniqueBranchName,
} from "./open-pr.mjs"

describe("assertPublishableBranch", () => {
  it.each(["main", "", "auto/", "feature/x"])("rejects %j", (b) => {
    expect(() => assertPublishableBranch(b)).toThrow()
  })
  it("rejects undefined", () => {
    expect(() => assertPublishableBranch(undefined)).toThrow()
  })
  it("accepts auto/feature/x", () => {
    expect(() => assertPublishableBranch("auto/feature/x")).not.toThrow()
  })
})

describe("uniqueBranchName", () => {
  it("keeps a branch that does not exist yet", () => {
    expect(uniqueBranchName("auto/feature/x", false, "123")).toBe(
      "auto/feature/x"
    )
  })
  it("suffixes the run id when the branch exists", () => {
    expect(uniqueBranchName("auto/feature/x", true, "123")).toBe(
      "auto/feature/x-123"
    )
  })
  it("falls back to a timestamp without a run id", () => {
    expect(uniqueBranchName("auto/fix/7-y", true, undefined, 1700)).toBe(
      "auto/fix/7-y-1700"
    )
    expect(uniqueBranchName("auto/fix/7-y", true, " ", 1700)).toBe(
      "auto/fix/7-y-1700"
    )
  })
  it("renamed branch is still publishable", () => {
    expect(() =>
      assertPublishableBranch(
        uniqueBranchName("auto/refactor/2026-47", true, "9")
      )
    ).not.toThrow()
  })
})

describe("normalizePrBody with a daily-feature skill body", () => {
  const title = "feat(pages): create and rename pages"
  const releaseNotes =
    "## Release notes\n- Create pages from the sidebar\n- Rename a page inline"
  const body = `${releaseNotes}

## Trigger

daily-feature

## What changed / How it was verified

- Added unit and e2e tests; lint, typecheck, test, build and e2e pass.

![Home at 1280px](screenshots/home.png)
`

  it("adds only the auto-meta comment and keeps release notes", () => {
    const out = normalizePrBody(body, { trigger: "daily-feature", title })
    const added = out.replace(body.trimEnd(), "")
    expect(added).toBe('\n\n<!-- auto-meta: {"trigger":"daily-feature"} -->')
    expect(out.startsWith(releaseNotes)).toBe(true)
    expect(out.match(/## Release notes/g)).toHaveLength(1)
  })
  it("overrides a marker the agent wrote anyway", () => {
    const stray = `${body}\n<!-- auto-meta: {"trigger":"fix","source":"sentry","issue":123} -->\n`
    const out = normalizePrBody(stray, { trigger: "daily-feature", title })
    expect(
      out.endsWith('<!-- auto-meta: {"trigger":"daily-feature"} -->')
    ).toBe(true)
    expect(parseAutoMeta(out)).toEqual({ trigger: "daily-feature" })
  })
  it("rewrites the embedded screenshot link", () => {
    expect(rewriteScreenshotLinks(body, "https://raw/x/br")).toContain(
      "![Home at 1280px](https://raw/x/br/home.png)"
    )
  })
})

describe("normalizePrBody", () => {
  const ctx = { trigger: "daily", title: "Add thing" }
  it("adds missing release notes from title", () => {
    expect(normalizePrBody("body", ctx)).toMatch(
      /^## Release notes\n- Add thing\n\nbody/
    )
  })
  it("appends meta when absent", () => {
    expect(normalizePrBody("body", { ...ctx, source: "sentry" })).toContain(
      '<!-- auto-meta: {"trigger":"daily","source":"sentry"} -->'
    )
  })
  it("always appends the workflow meta, which wins over an existing one", () => {
    const body =
      '## Release notes\n- x\n<!-- auto-meta: {"trigger":"fix","pr":9} -->'
    const out = normalizePrBody(body, { ...ctx, source: "sentry", issue: 4 })
    expect(out.match(/auto-meta/g)).toHaveLength(2)
    expect(parseAutoMeta(out)).toEqual({
      trigger: "daily",
      source: "sentry",
      issue: 4,
    })
  })
  it("adds Fixes line for issue", () => {
    expect(normalizePrBody("b", { ...ctx, issue: 7 })).toContain("\nFixes #7")
  })
  it("appends Fixes #7 even when body has Fixes #70", () => {
    const out = normalizePrBody("Fixes #70", { ...ctx, issue: 7 })
    expect(out).toMatch(/\nFixes #7$/)
  })
  it("leaves an existing lowercase 'fixes #7' alone", () => {
    const out = normalizePrBody("fixes #7", { ...ctx, issue: 7 })
    expect(out.match(/fixes #7/gi)).toHaveLength(1)
  })
  it("rewrites screenshot links", () => {
    expect(
      rewriteScreenshotLinks("![a](screenshots/a.png)", "https://raw/x/br")
    ).toBe("![a](https://raw/x/br/a.png)")
  })
  it("labels for fix include source", () => {
    expect(prLabels({ trigger: "fix", source: "sentry" })).toEqual([
      "trigger:fix",
      "source:sentry",
    ])
    expect(prLabels({ trigger: "daily" })).toEqual(["trigger:daily"])
  })
})
