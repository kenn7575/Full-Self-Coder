import { describe, expect, it } from "vitest"
import { parseAutoMeta } from "../../lib/auto-meta.mjs"
import {
  FIREBASE_MARKER_PREFIX,
  anyHasMarker,
  buildDeployIssue,
  buildFirebaseDeployIssue,
  hasMarker,
  isValidSha,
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

describe("anyHasMarker", () => {
  const vercel = buildDeployIssue({
    sha,
    environment: "production",
    event: "deployment.error",
  })
  const firebase = buildFirebaseDeployIssue({ sha, runUrl: "https://r" })
  it("does not dedupe across deploy sources", () => {
    expect(anyHasMarker([vercel], sha, FIREBASE_MARKER_PREFIX)).toBe(false)
    expect(anyHasMarker([firebase], sha, "deploy-failure")).toBe(false)
  })
  it("dedupes within a source", () => {
    expect(anyHasMarker([vercel, firebase], sha, FIREBASE_MARKER_PREFIX)).toBe(
      true
    )
    expect(anyHasMarker([vercel], sha, "deploy-failure")).toBe(true)
    expect(anyHasMarker([], sha, "deploy-failure")).toBe(false)
  })
  it("firebase issue body uses the CLI marker prefix", () => {
    expect(hasMarker(firebase.body, sha, FIREBASE_MARKER_PREFIX)).toBe(true)
  })
})

describe("isValidSha", () => {
  it("accepts a 40-hex commit id in either case", () => {
    expect(isValidSha("a".repeat(40))).toBe(true)
    expect(isValidSha("ABCDEF0123".repeat(4))).toBe(true)
  })
  it.each([
    undefined,
    null,
    123,
    "",
    "abcdef1",
    "g".repeat(40),
    "a".repeat(41),
    `${"a".repeat(40)}\nFixes #1`,
    `${"a".repeat(39)} `,
  ])("rejects %j", (sha) => {
    expect(isValidSha(sha)).toBe(false)
  })
})

describe("hasMarker", () => {
  it("matches the exact marker line only", () => {
    expect(hasMarker(`a\ndeploy-failure:${sha}\nb`, sha)).toBe(true)
    expect(hasMarker(`deploy-failure:${sha}extra`, sha)).toBe(false)
    expect(hasMarker(null, sha)).toBe(false)
  })
})
