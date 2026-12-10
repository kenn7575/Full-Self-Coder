import { describe, expect, it } from "vitest"

import {
  BLOCK_TEXT_MAX_LENGTH,
  headingLevel,
  headingShortcut,
  isBlockType,
  parseBlockText,
} from "./block-content"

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

describe("isBlockType", () => {
  it("accepts text and the three heading levels", () => {
    for (const type of ["text", "heading_1", "heading_2", "heading_3"]) {
      expect(isBlockType(type)).toBe(true)
    }
  })

  it("rejects anything else", () => {
    for (const type of ["heading_4", "", "Text", 1, null]) {
      expect(isBlockType(type)).toBe(false)
    }
  })
})

describe("headingLevel", () => {
  it("returns the level of a heading type", () => {
    expect(headingLevel("heading_1")).toBe(1)
    expect(headingLevel("heading_2")).toBe(2)
    expect(headingLevel("heading_3")).toBe(3)
  })

  it("returns null for other types", () => {
    expect(headingLevel("text")).toBeNull()
    expect(headingLevel("heading_9")).toBeNull()
  })
})

describe("headingShortcut", () => {
  it("turns leading #, ## and ### plus a space into a heading", () => {
    expect(headingShortcut("# Title")).toEqual({
      type: "heading_1",
      text: "Title",
    })
    expect(headingShortcut("## ")).toEqual({ type: "heading_2", text: "" })
    expect(headingShortcut("### Deep\nline")).toEqual({
      type: "heading_3",
      text: "Deep\nline",
    })
  })

  it("ignores text without the shortcut", () => {
    expect(headingShortcut("#Title")).toBeNull()
    expect(headingShortcut("#### Too deep")).toBeNull()
    expect(headingShortcut("Not # a heading")).toBeNull()
    expect(headingShortcut(" # indented")).toBeNull()
    expect(headingShortcut("")).toBeNull()
  })
})
