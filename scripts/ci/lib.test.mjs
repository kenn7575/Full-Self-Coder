import { describe, expect, it } from "vitest"
import { agentsDisabled, isPublishableBranch, sameLogin } from "./lib.mjs"

describe("sameLogin", () => {
  it("matches REST [bot] spelling with gh app/ spelling", () => {
    expect(sameLogin("fsc-bot[bot]", "app/fsc-bot")).toBe(true)
  })
  it("is case-insensitive", () => {
    expect(sameLogin("FSC-Bot[bot]", "fsc-bot")).toBe(true)
  })
  it("rejects different logins", () => {
    expect(sameLogin("alice", "bob")).toBe(false)
  })
})

describe("isPublishableBranch", () => {
  it("accepts auto/* branches", () => {
    expect(isPublishableBranch("auto/fix/1-x")).toBe(true)
  })
  it.each(["main", "", "auto/", "feature/auto/x", undefined])(
    "rejects %j",
    (b) => {
      expect(isPublishableBranch(b)).toBe(false)
    }
  )
})

describe("agentsDisabled", () => {
  it("is true only for an explicit false", () => {
    expect(agentsDisabled("false")).toBe(true)
    expect(agentsDisabled("FALSE")).toBe(true)
    expect(agentsDisabled("true")).toBe(false)
    expect(agentsDisabled("")).toBe(false)
    expect(agentsDisabled(undefined)).toBe(false)
  })
})
