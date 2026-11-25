import { describe, expect, it } from "vitest"
import { formatAutoMeta } from "../../lib/auto-meta.mjs"
import {
  MAX_RETRIES,
  RETRY_CAP,
  RETRY_MARKER,
  buildGiveUpComment,
  buildRetryComment,
  countRetryMarkers,
  decideRetry,
  issuesWithOpenPrs,
  selectIdlePrs,
  selectRetryIssues,
} from "./janitor.mjs"

const now = new Date("2026-11-25T12:00:00Z")

describe("selectIdlePrs", () => {
  const pr = (over) => ({
    number: 1,
    labels: [],
    updatedAt: "2026-11-17T12:00:00Z",
    headRefName: "auto/feature/x",
    ...over,
  })
  it("selects an auto PR idle for 8 days", () => {
    expect(selectIdlePrs([pr({})], now)).toEqual([1])
  })
  it("selects at exactly 7 days", () => {
    expect(
      selectIdlePrs([pr({ updatedAt: "2026-11-18T12:00:00Z" })], now)
    ).toEqual([1])
  })
  it("skips recent, labelled and non-auto PRs", () => {
    expect(
      selectIdlePrs(
        [
          pr({ number: 2, updatedAt: "2026-11-20T12:00:00Z" }),
          pr({ number: 3, labels: ["needs-human"] }),
          pr({ number: 4, headRefName: "feat/x" }),
        ],
        now
      )
    ).toEqual([])
  })
})

describe("issuesWithOpenPrs", () => {
  it("collects issues named by open auto PRs", () => {
    const busy = issuesWithOpenPrs([
      { headRefName: "auto/fix/7-x", body: formatAutoMeta({ issue: 7 }) },
      { headRefName: "feat/x", body: formatAutoMeta({ issue: 8 }) },
      { headRefName: "auto/feature/y", body: null },
    ])
    expect([...busy]).toEqual([7])
  })
})

describe("selectRetryIssues", () => {
  const issue = (number, over = {}) => ({
    number,
    labels: ["auto-fix"],
    updatedAt: "2026-11-22T12:00:00Z",
    ...over,
  })
  it("selects auto-fix issues idle for 2+ days", () => {
    expect(selectRetryIssues([issue(1)], now)).toEqual([1])
  })
  it("skips recent, needs-human, unlabelled and busy issues", () => {
    expect(
      selectRetryIssues(
        [
          issue(2, { updatedAt: "2026-11-24T12:00:00Z" }),
          issue(3, { labels: ["auto-fix", "needs-human"] }),
          issue(4, { labels: [] }),
          issue(5),
        ],
        now,
        { busy: new Set([5]) }
      )
    ).toEqual([])
  })
  it("caps at 5 per run, oldest first", () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      issue(i + 1, { updatedAt: `2026-11-1${8 - i}T12:00:00Z` })
    )
    expect(RETRY_CAP).toBe(5)
    expect(selectRetryIssues(many, now)).toEqual([8, 7, 6, 5, 4])
  })
})

describe("countRetryMarkers", () => {
  const bot = "fsc-bot[bot]"
  it("counts only the bot's marker comments", () => {
    const comments = [
      { author: { login: "app/fsc-bot" }, body: buildRetryComment(1) },
      { author: { login: "fsc-bot" }, body: `x\n${RETRY_MARKER}` },
      { author: { login: "mallory" }, body: RETRY_MARKER },
      { author: { login: "fsc-bot" }, body: "no marker" },
      { author: null, body: RETRY_MARKER },
    ]
    expect(countRetryMarkers(comments, bot)).toBe(2)
  })
  it("counts every marker when the bot login is unknown", () => {
    expect(
      countRetryMarkers([{ author: { login: "x" }, body: RETRY_MARKER }], "")
    ).toBe(1)
  })
})

describe("decideRetry", () => {
  it("retries twice, then hands to a human", () => {
    expect(MAX_RETRIES).toBe(2)
    expect(decideRetry(0)).toBe("retry")
    expect(decideRetry(1)).toBe("retry")
    expect(decideRetry(2)).toBe("needs-human")
    expect(decideRetry(5)).toBe("needs-human")
  })
})

describe("comments", () => {
  it("retry comment carries the marker and the attempt", () => {
    const c = buildRetryComment(2)
    expect(c.startsWith(RETRY_MARKER)).toBe(true)
    expect(c).toContain("retry 2 of 2")
  })
  it("give-up comment does not count as a retry", () => {
    expect(buildGiveUpComment()).not.toContain(RETRY_MARKER)
    expect(buildGiveUpComment()).toContain("Needs a human")
  })
})
