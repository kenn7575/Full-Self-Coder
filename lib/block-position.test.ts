import { describe, expect, it } from "vitest"

import { positionBetween } from "./block-position"

describe("positionBetween", () => {
  it("starts an empty page at 1", () => {
    expect(positionBetween(null, null)).toBe(1)
  })

  it("goes one past the last block when appending", () => {
    expect(positionBetween(3, null)).toBe(4)
  })

  it("goes one before the first block when prepending", () => {
    expect(positionBetween(null, 2)).toBe(1)
  })

  it("lands halfway between two neighbours", () => {
    expect(positionBetween(1, 2)).toBe(1.5)
  })
})
