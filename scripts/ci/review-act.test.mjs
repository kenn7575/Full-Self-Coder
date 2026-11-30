import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { formatAutoMeta, parseAutoMeta } from "../../lib/auto-meta.mjs"
import {
  PROTECTED_PATHS,
  buildFixIssue,
  buildMergeFailedComment,
  buildNeedsHumanComment,
  collectPaths,
  countPriorRounds,
  decideReviewAction,
  isProtectedPath,
  isSuperseded,
  mapMergeable,
  parseProtectedPaths,
  parseVerdict,
  shouldDisarmAutoMerge,
  touchesProtectedPath,
} from "./review-act.mjs"

const approve = { verdict: "approve", summary: "ok", findings: [] }
const changes = {
  verdict: "request_changes",
  summary: "no",
  findings: [
    {
      severity: "blocker",
      file: "a.ts",
      line: 3,
      title: "Bug",
      detail: "It breaks",
      fix_hint: "Fix it",
    },
  ],
}
const base = {
  verdict: approve,
  checksPassed: true,
  mergeable: true,
  isBotPr: true,
  touchesProtected: false,
  priorRounds: 0,
}

describe("touchesProtectedPath", () => {
  it("matches prefixes and exact files", () => {
    expect(touchesProtectedPath([".github/workflows/x.yml"])).toBe(true)
    expect(touchesProtectedPath(["src/a.ts", "firestore.rules"])).toBe(true)
    expect(touchesProtectedPath([".claude/settings.json"])).toBe(true)
  })
  it("lookalike paths are not protected", () => {
    expect(
      touchesProtectedPath([
        ".github-x/a",
        "firebase.json.bak",
        ".claude/settings.json.example",
      ])
    ).toBe(false)
  })
  it("non-protected .claude skill is fine", () => {
    expect(
      touchesProtectedPath([".claude/skills/daily-feature/SKILL.md"])
    ).toBe(false)
  })
  it("protects pipeline control code outside .github/", () => {
    expect(touchesProtectedPath(["scripts/ci/x.mjs"])).toBe(true)
    expect(touchesProtectedPath(["lib/test-auth.ts"])).toBe(true)
    expect(touchesProtectedPath(["lib/auto-meta.mjs"])).toBe(true)
    expect(touchesProtectedPath(["scripts/vercel-build.mjs"])).toBe(true)
    expect(touchesProtectedPath(["scripts/setup-github.sh"])).toBe(true)
  })
  it("does not protect other scripts", () => {
    expect(touchesProtectedPath(["scripts/other.mjs"])).toBe(false)
    expect(touchesProtectedPath(["scripts/ci-other/x.mjs"])).toBe(false)
  })
  it("protects the list file itself", () => {
    expect(isProtectedPath(".github/protected-paths.json")).toBe(true)
  })
  it("takes the list as a parameter", () => {
    expect(touchesProtectedPath(["a/b.ts"], ["a/"])).toBe(true)
    expect(touchesProtectedPath(["scripts/ci/x.mjs"], ["a/"])).toBe(false)
  })
})

describe("PROTECTED_PATHS", () => {
  it("is loaded from .github/protected-paths.json", () => {
    const file = parseProtectedPaths(
      readFileSync(
        new URL("../../.github/protected-paths.json", import.meta.url),
        "utf8"
      )
    )
    expect(PROTECTED_PATHS).toEqual(file)
    expect(PROTECTED_PATHS).toContain(".github/")
    expect(PROTECTED_PATHS).toContain("scripts/ci/")
  })
  it("parseProtectedPaths fails closed on a bad list", () => {
    expect(() => parseProtectedPaths("[]")).toThrow()
    expect(() => parseProtectedPaths('{"a":1}')).toThrow()
    expect(() => parseProtectedPaths('[""]')).toThrow()
    expect(() => parseProtectedPaths("[1]")).toThrow()
    expect(() => parseProtectedPaths("nope")).toThrow()
    expect(parseProtectedPaths('["a/"]')).toEqual(["a/"])
  })
})

describe("decideReviewAction", () => {
  it("human PR is comment-only", () => {
    expect(decideReviewAction({ ...base, isBotPr: false }).action).toBe(
      "comment-only"
    )
  })
  it("protected path -> needs-human", () => {
    expect(decideReviewAction({ ...base, touchesProtected: true }).action).toBe(
      "needs-human"
    )
  })
  it("approve + green -> merge", () => {
    expect(decideReviewAction(base).action).toBe("merge")
  })
  it("request_changes round 0 -> fix-issue review", () => {
    expect(decideReviewAction({ ...base, verdict: changes })).toEqual({
      action: "fix-issue",
      source: "review",
    })
  })
  it("red checks -> fix-issue ci", () => {
    expect(decideReviewAction({ ...base, checksPassed: false })).toEqual({
      action: "fix-issue",
      source: "ci",
    })
  })
  it("conflict -> fix-issue ci", () => {
    expect(decideReviewAction({ ...base, mergeable: false })).toEqual({
      action: "fix-issue",
      source: "ci",
    })
  })
  it("escalates after 3 rounds", () => {
    expect(
      decideReviewAction({ ...base, verdict: changes, priorRounds: 3 }).action
    ).toBe("needs-human")
  })
  it("null verdict + green -> none", () => {
    expect(decideReviewAction({ ...base, verdict: null }).action).toBe("none")
  })
  it("unknown verdict string with green checks does not merge", () => {
    for (const v of ["reject", "REQUEST_CHANGES", "", undefined]) {
      expect(
        decideReviewAction({ ...base, verdict: { ...approve, verdict: v } })
          .action
      ).toBe("none")
    }
  })
  it("priorRounds 2 with request_changes -> fix-issue", () => {
    expect(
      decideReviewAction({ ...base, verdict: changes, priorRounds: 2 })
    ).toEqual({ action: "fix-issue", source: "review" })
  })
  it("mergeable null + approve + green -> merge", () => {
    expect(decideReviewAction({ ...base, mergeable: null }).action).toBe(
      "merge"
    )
  })
  it("protected path outranks request_changes", () => {
    expect(
      decideReviewAction({ ...base, verdict: changes, touchesProtected: true })
        .action
    ).toBe("needs-human")
  })
  it("null verdict + red checks -> fix-issue ci", () => {
    expect(
      decideReviewAction({ ...base, verdict: null, checksPassed: false })
    ).toEqual({ action: "fix-issue", source: "ci" })
  })
})

describe("decideReviewAction reviewFailed", () => {
  it("escalates a bot PR whose review failed", () => {
    expect(
      decideReviewAction({ ...base, verdict: null, reviewFailed: true }).action
    ).toBe("needs-human")
    expect(
      decideReviewAction({ ...base, reviewFailed: true, checksPassed: false })
        .action
    ).toBe("needs-human")
  })
  it("non-bot PRs stay comment-only even when the review failed", () => {
    expect(
      decideReviewAction({ ...base, isBotPr: false, reviewFailed: true }).action
    ).toBe("comment-only")
  })
  it("does not change behavior when the review did not fail", () => {
    expect(decideReviewAction({ ...base, reviewFailed: false }).action).toBe(
      "merge"
    )
  })
})

describe("shouldDisarmAutoMerge", () => {
  it("disarms on non-merge actions for bot PRs", () => {
    for (const a of ["fix-issue", "needs-human", "none"]) {
      expect(shouldDisarmAutoMerge(a, true)).toBe(true)
    }
  })
  it("leaves merge, superseded and comment-only alone", () => {
    for (const a of ["merge", "superseded", "comment-only"]) {
      expect(shouldDisarmAutoMerge(a, true)).toBe(false)
    }
  })
  it("never touches non-bot PRs", () => {
    for (const a of ["fix-issue", "needs-human", "none"]) {
      expect(shouldDisarmAutoMerge(a, false)).toBe(false)
    }
  })
})

describe("isSuperseded", () => {
  it("is false only when SHAs match", () => {
    expect(isSuperseded("abc", "abc")).toBe(false)
    expect(isSuperseded("def", "abc")).toBe(true)
  })
  it("fails closed on a missing head sha", () => {
    expect(isSuperseded("abc", undefined)).toBe(true)
    expect(isSuperseded("abc", "")).toBe(true)
    expect(isSuperseded(undefined, "abc")).toBe(true)
  })
})

describe("buildMergeFailedComment", () => {
  it("includes the error message in a fence", () => {
    const c = buildMergeFailedComment(new Error("GraphQL: not allowed"))
    expect(c).toContain("Needs a human")
    expect(c).toContain("```\nGraphQL: not allowed\n```")
  })
  it("flattens, de-backticks and truncates the message", () => {
    const c = buildMergeFailedComment(
      new Error("a\n```b`\n" + "x".repeat(2000))
    )
    const body = c.split("```\n")[1].split("\n```")[0]
    expect(body).not.toContain("`")
    expect(body).not.toContain("\n")
    expect(body.length).toBe(1000)
  })
  it("handles non-Error values", () => {
    expect(buildMergeFailedComment(undefined)).toContain("(no error message)")
  })
})

describe("buildNeedsHumanComment reviewFailed", () => {
  it("names the failed review", () => {
    expect(
      buildNeedsHumanComment({
        touchesProtected: false,
        protectedFiles: [],
        priorRounds: 0,
        maxRounds: 3,
        reviewFailed: true,
      })
    ).toContain("review failed")
  })
})

describe("buildFixIssue", () => {
  it("title, labels, meta", () => {
    const i = buildFixIssue({
      pr: 12,
      round: 1,
      source: "review",
      verdict: changes,
      checksPassed: true,
      mergeable: true,
      runUrl: "https://run",
    })
    expect(i.title).toBe("[review] PR #12 round 1")
    expect(i.labels).toEqual(["auto-fix", "source:review"])
    expect(i.body).toContain("Bug")
    expect(parseAutoMeta(i.body)).toMatchObject({
      source: "review",
      pr: 12,
      round: 1,
    })
  })
  it("ci failure and conflict text", () => {
    const red = buildFixIssue({
      pr: 1,
      round: 1,
      source: "ci",
      verdict: null,
      checksPassed: false,
      mergeable: true,
      runUrl: "https://run",
    })
    expect(red.body).toContain("checks failed: see https://run")
    const conflict = buildFixIssue({
      pr: 1,
      round: 1,
      source: "ci",
      verdict: null,
      checksPassed: true,
      mergeable: false,
      runUrl: "https://run",
    })
    expect(conflict.body).toContain(
      "merge conflict with main: rebase onto main"
    )
  })
})

describe("buildNeedsHumanComment", () => {
  it("states the reason", () => {
    expect(
      buildNeedsHumanComment({
        touchesProtected: true,
        protectedFiles: [".github/a.yml"],
        priorRounds: 0,
        maxRounds: 3,
      })
    ).toContain(".github/a.yml")
    expect(
      buildNeedsHumanComment({
        touchesProtected: false,
        protectedFiles: [],
        priorRounds: 3,
        maxRounds: 3,
      })
    ).toContain("round cap")
  })
})

describe("mapMergeable", () => {
  it("maps gh values", () => {
    expect(mapMergeable("MERGEABLE")).toBe(true)
    expect(mapMergeable("CONFLICTING")).toBe(false)
    expect(mapMergeable("UNKNOWN")).toBe(null)
    expect(mapMergeable(undefined)).toBe(null)
  })
})

describe("parseVerdict", () => {
  it("parses valid, rejects empty/invalid/missing verdict", () => {
    expect(parseVerdict(JSON.stringify(approve))).toEqual(approve)
    expect(parseVerdict("")).toBe(null)
    expect(parseVerdict(undefined)).toBe(null)
    expect(parseVerdict("{nope")).toBe(null)
    expect(parseVerdict('{"summary":"x"}')).toBe(null)
    expect(parseVerdict("null")).toBe(null)
    expect(parseVerdict('{"verdict":"reject"}')).toBe(null)
    expect(parseVerdict('{"verdict":"REQUEST_CHANGES"}')).toBe(null)
  })
})

describe("collectPaths", () => {
  it("catches a rename out of a protected path", () => {
    const { paths, truncated } = collectPaths([
      { filename: "src/x.yml", previous_filename: ".github/workflows/x.yml" },
    ])
    expect(truncated).toBe(false)
    expect(touchesProtectedPath(paths)).toBe(true)
  })
  it("flags the 3000-file cap", () => {
    const many = Array.from({ length: 3000 }, (_, i) => ({
      filename: `src/${i}.ts`,
    }))
    expect(collectPaths(many).truncated).toBe(true)
    expect(collectPaths(many.slice(1)).truncated).toBe(false)
  })
})

describe("countPriorRounds", () => {
  const issue = (meta, extra = {}) => ({ body: formatAutoMeta(meta), ...extra })
  it("counts matching review/ci issues, excluding PRs", () => {
    const issues = [
      issue({ source: "review", pr: 5, round: 1 }),
      issue({ source: "ci", pr: 5, round: 2 }),
      issue({ source: "deploy", pr: 5 }),
      issue({ source: "review", pr: 6, round: 1 }),
      issue({ source: "review", pr: 5 }, { pull_request: {} }),
      { body: null },
    ]
    expect(countPriorRounds(issues, 5)).toBe(2)
  })
})
