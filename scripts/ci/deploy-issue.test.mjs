import { describe, expect, it } from "vitest"
import { parseAutoMeta } from "../../lib/auto-meta.mjs"
import {
  buildDeployIssue,
  buildFirebaseDeployIssue,
  hasMarker,
} from "./deploy-issue.mjs"

const sha = "abcdef1234567890"

describe("buildDeployIssue", () => {
  it("builds title, marker, labels", () => {
    const i = buildDeployIssue({
      sha,
      url: "https://x.vercel.app",
      environment: "production",
      event: "deployment.error",
    })
    expect(i.title).toBe("[Deploy] production deploy failed for abcdef1")
    expect(i.body).toContain(`deploy-failure:${sha}`)
    expect(i.body).toContain("https://x.vercel.app")
    expect(parseAutoMeta(i.body)).toMatchObject({ source: "deploy", sha })
    expect(i.labels).toEqual(["auto-fix", "source:deploy"])
  })
})

describe("buildFirebaseDeployIssue", () => {
  it("builds title, marker, meta, labels", () => {
    const i = buildFirebaseDeployIssue({
      sha,
      runUrl: "https://github.com/o/r/actions/runs/1",
    })
    expect(i.title).toBe("[Deploy] firebase rules deploy failed for abcdef1")
    expect(i.body).toContain("https://github.com/o/r/actions/runs/1")
    expect(hasMarker(i.body, sha, "firebase-deploy-failure")).toBe(true)
    expect(hasMarker(i.body, sha)).toBe(false)
    expect(parseAutoMeta(i.body)).toMatchObject({ source: "deploy", sha })
    expect(i.labels).toEqual(["auto-fix", "source:deploy"])
  })
})

describe("hasMarker", () => {
  it("matches the exact marker line only", () => {
    expect(hasMarker(`a\ndeploy-failure:${sha}\nb`, sha)).toBe(true)
    expect(hasMarker(`deploy-failure:${sha}extra`, sha)).toBe(false)
    expect(hasMarker(null, sha)).toBe(false)
  })
})
