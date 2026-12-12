import { describe, expect, it } from "vitest"

import {
  BLOCK_TEXT_MAX_LENGTH,
  headingLevel,
  headingShortcut,
  isBlockType,
  isListType,
  listNumbers,
  markdownShortcut,
  nextBlockType,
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
  it("accepts text, the three heading levels, both lists and to-dos", () => {
    for (const type of [
      "text",
      "heading_1",
      "heading_2",
      "heading_3",
      "bulleted_list",
      "numbered_list",
      "to_do",
    ]) {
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

describe("markdownShortcut", () => {
  it("turns # markers into headings", () => {
    expect(markdownShortcut("## Hi")).toEqual({ type: "heading_2", text: "Hi" })
  })

  it("turns a leading - or * plus a space into a bulleted list item", () => {
    expect(markdownShortcut("- Milk")).toEqual({
      type: "bulleted_list",
      text: "Milk",
    })
    expect(markdownShortcut("* ")).toEqual({ type: "bulleted_list", text: "" })
  })

  it("turns a leading number with . or ) plus a space into a numbered list item", () => {
    expect(markdownShortcut("1. First")).toEqual({
      type: "numbered_list",
      text: "First",
    })
    expect(markdownShortcut("12) ")).toEqual({
      type: "numbered_list",
      text: "",
    })
  })

  it("turns a leading [] or [ ] plus a space into a to-do", () => {
    expect(markdownShortcut("[] Buy milk")).toEqual({
      type: "to_do",
      text: "Buy milk",
    })
    expect(markdownShortcut("[ ] ")).toEqual({ type: "to_do", text: "" })
  })

  it("ignores text without a shortcut", () => {
    for (const value of [
      "-Milk",
      "1.First",
      "a. x",
      " - x",
      "Hello - x",
      "[]x",
      "[x] done",
      "[  ] x",
      "",
    ]) {
      expect(markdownShortcut(value)).toBeNull()
    }
  })
})

describe("isListType", () => {
  it("is true only for list blocks, to-dos included", () => {
    expect(isListType("bulleted_list")).toBe(true)
    expect(isListType("numbered_list")).toBe(true)
    expect(isListType("to_do")).toBe(true)
    expect(isListType("text")).toBe(false)
    expect(isListType("heading_1")).toBe(false)
  })
})

describe("nextBlockType", () => {
  it("continues a list, and starts text after anything else", () => {
    expect(nextBlockType("bulleted_list")).toBe("bulleted_list")
    expect(nextBlockType("numbered_list")).toBe("numbered_list")
    expect(nextBlockType("to_do")).toBe("to_do")
    expect(nextBlockType("heading_1")).toBe("text")
    expect(nextBlockType("text")).toBe("text")
  })
})

describe("listNumbers", () => {
  it("numbers consecutive numbered items from 1, restarting after other blocks", () => {
    const numbers = listNumbers([
      { id: "a", type: "numbered_list" },
      { id: "b", type: "numbered_list" },
      { id: "c", type: "text" },
      { id: "d", type: "numbered_list" },
      { id: "e", type: "bulleted_list" },
      { id: "f", type: "numbered_list" },
      { id: "g", type: "numbered_list" },
      { id: "h", type: "numbered_list" },
    ])
    expect(Object.fromEntries(numbers)).toEqual({
      a: 1,
      b: 2,
      d: 1,
      f: 1,
      g: 2,
      h: 3,
    })
  })

  it("is empty when there are no numbered items", () => {
    expect(listNumbers([{ id: "a", type: "text" }]).size).toBe(0)
  })
})
