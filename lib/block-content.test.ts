import { describe, expect, it } from "vitest"

import { BLOCK_TEXT_MAX_LENGTH, parseBlockText } from "./block-content"

describe("parseBlockText", () => {
  it("keeps text as typed, including surrounding whitespace", () => {
    expect(parseBlockText("  hello\nworld ")).toEqual({
      text: "  hello\nworld ",
    })
  })

  it("allows an empty block", () => {
    expect(parseBlockText("")).toEqual({ text: "" })
  })

  it("rejects text over the limit", () => {
    expect(parseBlockText("a".repeat(BLOCK_TEXT_MAX_LENGTH + 1))).toEqual({
      error: `Use ${BLOCK_TEXT_MAX_LENGTH} characters or fewer.`,
    })
  })

  it("accepts text at the limit", () => {
    const text = "a".repeat(BLOCK_TEXT_MAX_LENGTH)
    expect(parseBlockText(text)).toEqual({ text })
  })

  it("rejects non-strings", () => {
    expect(parseBlockText(42)).toEqual({ error: "Invalid block text." })
  })
})
