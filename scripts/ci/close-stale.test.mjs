import { describe, expect, it } from "vitest"
import { STALE_COMMENT, selectStalePrs } from "./close-stale.mjs"

const now = new Date("2026-11-25T12:00:00Z")
const pr = (over) => ({
  number: 1,
  labels: ["needs-human"],
  updatedAt: "2026-11-17T12:00:00Z",
  headRefName: "auto/x",
  ...over,
})

describe("selectStalePrs", () => {
  it("selects 8-day-old needs-human auto PR", () => {
    expect(selectStalePrs([pr({})], now)).toEqual([1])
  })
  it("skips 6-day-old", () => {
    expect(
      selectStalePrs([pr({ updatedAt: "2026-11-19T12:00:00Z" })], now)
    ).toEqual([])
  })
  it("skips non-auto branch", () => {
    expect(selectStalePrs([pr({ headRefName: "feat/x" })], now)).toEqual([])
  })
  it("skips PRs without needs-human", () => {
    expect(selectStalePrs([pr({ labels: [] })], now)).toEqual([])
  })
  it("close comment is a single line (passed as a --comment arg)", () => {
    expect(STALE_COMMENT).not.toMatch(/\n/)
  })
})
