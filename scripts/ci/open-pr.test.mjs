import { describe, expect, it } from "vitest"
import {
  normalizePrBody,
  prLabels,
  rewriteScreenshotLinks,
} from "./open-pr.mjs"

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
  it("keeps existing meta", () => {
    const body = '## Release notes\n- x\n<!-- auto-meta: {"trigger":"fix"} -->'
    const out = normalizePrBody(body, ctx)
    expect(out.match(/auto-meta/g)).toHaveLength(1)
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
