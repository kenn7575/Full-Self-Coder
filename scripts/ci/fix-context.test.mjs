import { describe, expect, it } from "vitest"
import {
  checkPrBranch,
  isTrustedIssue,
  resolveFixMode,
} from "./fix-context.mjs"

describe("checkPrBranch", () => {
  it("trusts an auto/* PR branch", () => {
    expect(checkPrBranch(12, "auto/feature/x")).toEqual({ trusted: true })
  })
  it.each(["main", "feature/x", "auto/", "", undefined])(
    "untrusts %j and explains why",
    (branch) => {
      const r = checkPrBranch(12, branch)
      expect(r.trusted).toBe(false)
      expect(r.comment).toContain("PR #12")
      expect(r.comment).toContain("auto/*")
    }
  )
  it("strips backticks from the branch name in the comment", () => {
    expect(checkPrBranch(1, "x`y").comment).toContain("`xy`")
  })
})

const base = { owner: "kenni", botLogin: "fsc-bot", labels: ["auto-fix"] }

describe("isTrustedIssue", () => {
  it("trusts bot with auto-fix", () => {
    expect(isTrustedIssue({ ...base, author: "fsc-bot" })).toBe(true)
  })
  it("trusts bot across [bot] and app/ spellings", () => {
    expect(
      isTrustedIssue({
        ...base,
        author: "fsc-bot[bot]",
        botLogin: "app/fsc-bot",
      })
    ).toBe(true)
  })
  it("rejects stranger", () => {
    expect(isTrustedIssue({ ...base, author: "mallory" })).toBe(false)
  })
  it("rejects needs-human", () => {
    expect(
      isTrustedIssue({
        ...base,
        author: "kenni",
        labels: ["auto-fix", "needs-human"],
      })
    ).toBe(false)
  })
})

describe("resolveFixMode", () => {
  it("pr mode from meta", () => {
    const body = '<!-- auto-meta: {"pr":12,"source":"review","round":2} -->'
    expect(resolveFixMode({ body, labels: [] })).toEqual({
      mode: "pr",
      pr: 12,
      source: "review",
      round: 2,
    })
  })
  it("standalone when no pr", () => {
    expect(resolveFixMode({ body: "hi", labels: [] }).mode).toBe("standalone")
  })
  it("source falls back to label then manual", () => {
    expect(resolveFixMode({ body: "", labels: ["source:sentry"] }).source).toBe(
      "sentry"
    )
    expect(resolveFixMode({ body: "", labels: [] }).source).toBe("manual")
  })
})
