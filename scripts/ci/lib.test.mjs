import { describe, expect, it } from "vitest"
import { sameLogin } from "./lib.mjs"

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
