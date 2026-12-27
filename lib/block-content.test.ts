import { describe, expect, it } from "vitest"

import {
  BLOCK_TEXT_MAX_LENGTH,
  childrenByParent,
  headingLevel,
  headingShortcut,
  isBlockType,
  isListType,
  insertionIndexAfter,
  listNumbers,
  markdownShortcut,
  nextBlockType,
  parseBlockText,
  treeOrder,
  visibleBlocks,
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
      "toggle",
      "quote",
      "callout",
      "divider",
      "code",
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

  it("turns a leading > plus a space into a toggle", () => {
    expect(markdownShortcut("> Details")).toEqual({
      type: "toggle",
      text: "Details",
    })
    expect(markdownShortcut("> ")).toEqual({ type: "toggle", text: "" })
  })

  it('turns a leading " (straight or curly) plus a space into a quote', () => {
    expect(markdownShortcut('" To be or not')).toEqual({
      type: "quote",
      text: "To be or not",
    })
    expect(markdownShortcut("“ ")).toEqual({ type: "quote", text: "" })
  })

  it("turns a leading ! plus a space into a callout", () => {
    expect(markdownShortcut("! Remember the milk")).toEqual({
      type: "callout",
      text: "Remember the milk",
    })
    expect(markdownShortcut("! ")).toEqual({ type: "callout", text: "" })
  })

  it("turns a block holding just --- into a divider", () => {
    expect(markdownShortcut("---")).toEqual({ type: "divider", text: "" })
  })

  it("turns a leading ``` into a code block, keeping what follows", () => {
    expect(markdownShortcut("```")).toEqual({ type: "code", text: "" })
    expect(markdownShortcut("```const x = 1")).toEqual({
      type: "code",
      text: "const x = 1",
    })
  })

  it("ignores text without a shortcut", () => {
    for (const value of [
      "--",
      "``",
      " ```",
      "a```",
      "----",
      "--- ",
      "---x",
      "x---",
      "!x",
      "!! x",
      "Wow! x",
      '"x',
      '"" x',
      'Say " x',
      ">x",
      ">> x",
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
    expect(isListType("toggle")).toBe(false)
    expect(isListType("quote")).toBe(false)
    expect(isListType("callout")).toBe(false)
    expect(isListType("divider")).toBe(false)
  })
})

describe("nextBlockType", () => {
  it("continues a list, and starts text after anything else", () => {
    expect(nextBlockType("bulleted_list")).toBe("bulleted_list")
    expect(nextBlockType("numbered_list")).toBe("numbered_list")
    expect(nextBlockType("to_do")).toBe("to_do")
    expect(nextBlockType("heading_1")).toBe("text")
    expect(nextBlockType("text")).toBe("text")
    expect(nextBlockType("toggle")).toBe("text")
    expect(nextBlockType("quote")).toBe("text")
    expect(nextBlockType("callout")).toBe("text")
    expect(nextBlockType("divider")).toBe("text")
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

  it("counts siblings, so a toggle's children don't break the run around it", () => {
    const numbers = listNumbers([
      { id: "a", type: "numbered_list", parentId: null },
      { id: "t", type: "numbered_list", parentId: null },
      { id: "c1", type: "numbered_list", parentId: "t" },
      { id: "c2", type: "numbered_list", parentId: "t" },
      { id: "b", type: "numbered_list", parentId: null },
    ])
    expect(Object.fromEntries(numbers)).toEqual({
      a: 1,
      t: 2,
      c1: 1,
      c2: 2,
      b: 3,
    })
  })

  it("is empty when there are no numbered items", () => {
    expect(listNumbers([{ id: "a", type: "text" }]).size).toBe(0)
  })
})

describe("childrenByParent", () => {
  it("groups blocks under their parent id, keeping order, top level under null", () => {
    const groups = childrenByParent([
      { id: "a", parentId: null },
      { id: "t", parentId: null },
      { id: "t1", parentId: "t" },
      { id: "t2", parentId: "t" },
      { id: "b" },
    ])
    expect(groups.get(null)?.map((b) => b.id)).toEqual(["a", "t", "b"])
    expect(groups.get("t")?.map((b) => b.id)).toEqual(["t1", "t2"])
    expect(groups.get("a")).toBeUndefined()
  })

  it("puts blocks whose parent is missing at the top level", () => {
    const groups = childrenByParent([
      { id: "x", parentId: "gone" },
      { id: "a", parentId: null },
    ])
    expect(groups.get(null)?.map((b) => b.id)).toEqual(["x", "a"])
    expect(groups.has("gone")).toBe(false)
  })
})

describe("treeOrder", () => {
  it("puts each block's children right after it, keeping sibling order", () => {
    const ordered = treeOrder([
      { id: "a", parentId: null },
      { id: "t", parentId: null },
      { id: "b", parentId: null },
      { id: "t2", parentId: "t" },
      { id: "t1", parentId: "t" },
      { id: "t2a", parentId: "t2" },
    ])
    expect(ordered.map((b) => b.id)).toEqual(["a", "t", "t2", "t2a", "t1", "b"])
  })

  it("keeps blocks whose parent is missing at the top level", () => {
    const ordered = treeOrder([
      { id: "x", parentId: "gone" },
      { id: "a", parentId: null },
    ])
    expect(ordered.map((b) => b.id)).toEqual(["x", "a"])
  })
})

describe("insertionIndexAfter", () => {
  const blocks = [
    { id: "a", parentId: null },
    { id: "t", parentId: null },
    { id: "t1", parentId: "t" },
    { id: "t1a", parentId: "t1" },
    { id: "t2", parentId: "t" },
    { id: "b", parentId: null },
  ]

  it("skips past the block's descendants", () => {
    expect(insertionIndexAfter(blocks, "t")).toBe(5)
    expect(insertionIndexAfter(blocks, "t1")).toBe(4)
  })

  it("is the next index for a block without children", () => {
    expect(insertionIndexAfter(blocks, "a")).toBe(1)
    expect(insertionIndexAfter(blocks, "b")).toBe(6)
  })

  it("is the end when the block is unknown", () => {
    expect(insertionIndexAfter(blocks, "zz")).toBe(6)
  })
})

describe("visibleBlocks", () => {
  const blocks = [
    { id: "t", type: "toggle", parentId: null },
    { id: "t1", type: "toggle", parentId: "t" },
    { id: "t1a", type: "text", parentId: "t1" },
    { id: "h", type: "text", parentId: null },
    { id: "h1", type: "text", parentId: "h" },
  ]

  it("hides the descendants of a closed toggle", () => {
    const ids = visibleBlocks(blocks, () => false).map((b) => b.id)
    expect(ids).toEqual(["t", "h", "h1"])
  })

  it("shows children of open toggles, all the way down", () => {
    const ids = visibleBlocks(blocks, () => true).map((b) => b.id)
    expect(ids).toEqual(["t", "t1", "t1a", "h", "h1"])
  })

  it("hides grandchildren under a closed inner toggle", () => {
    const ids = visibleBlocks(blocks, (id) => id === "t").map((b) => b.id)
    expect(ids).toEqual(["t", "t1", "h", "h1"])
  })
})
