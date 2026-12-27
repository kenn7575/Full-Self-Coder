import { describe, expect, it } from "vitest"

import { trimSelection } from "@/lib/text-edit"

describe("trimSelection", () => {
  it("drops spaces at both edges of the selection", () => {
    expect(trimSelection("a  bc  d", 1, 7)).toEqual({ start: 3, end: 5 })
  })

  it("keeps a selection without edge spaces as it is", () => {
    expect(trimSelection("hello world", 0, 5)).toEqual({ start: 0, end: 5 })
  })

  it("collapses a selection of only spaces at its end", () => {
    expect(trimSelection("a   b", 1, 4)).toEqual({ start: 4, end: 4 })
  })

  it("treats newlines and tabs as spaces", () => {
    expect(trimSelection("\n\tab\t\n", 0, 6)).toEqual({ start: 2, end: 4 })
  })

  it("leaves an empty selection alone", () => {
    expect(trimSelection("abc", 2, 2)).toEqual({ start: 2, end: 2 })
  })
})
