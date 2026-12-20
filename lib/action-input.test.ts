import { describe, expect, it } from "vitest"

import { isId } from "./action-input"

describe("isId", () => {
  it("accepts a non-empty string", () => {
    expect(isId("p1")).toBe(true)
    expect(isId(" ")).toBe(true)
  })

  it.each<unknown>(["", null, undefined, 7, {}])("rejects %o", (value) => {
    expect(isId(value)).toBe(false)
  })
})
