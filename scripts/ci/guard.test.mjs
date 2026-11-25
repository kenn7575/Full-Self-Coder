import { describe, expect, it } from "vitest"
import { decideGuard } from "./guard.mjs"

describe("decideGuard", () => {
  it("runs by default", () => {
    expect(decideGuard({ runsToday: 0, countsTowardCap: true }).run).toBe(true)
  })
  it("kill switch blocks", () => {
    for (const enabled of ["false", "FALSE"]) {
      expect(
        decideGuard({ enabled, runsToday: 0, countsTowardCap: true }).run
      ).toBe(false)
    }
  })
  it("cap blocks at 15 by default", () => {
    expect(decideGuard({ runsToday: 14, countsTowardCap: true }).run).toBe(true)
    expect(decideGuard({ runsToday: 15, countsTowardCap: true }).run).toBe(
      false
    )
  })
  it("custom cap", () => {
    expect(
      decideGuard({ cap: "3", runsToday: 3, countsTowardCap: true }).run
    ).toBe(false)
    expect(
      decideGuard({ cap: "3", runsToday: 2, countsTowardCap: true }).run
    ).toBe(true)
  })
  it("review ignores cap but honours kill switch", () => {
    expect(decideGuard({ runsToday: 99, countsTowardCap: false }).run).toBe(
      true
    )
    expect(
      decideGuard({ enabled: "false", runsToday: 0, countsTowardCap: false })
        .run
    ).toBe(false)
  })
})
