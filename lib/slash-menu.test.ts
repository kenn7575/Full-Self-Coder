import { describe, expect, it } from "vitest"

import { BLOCK_TYPES } from "./block-content"
import {
  moveHighlight,
  removeSlash,
  SLASH_MENU_ITEMS,
  slashJustTyped,
  slashMenuStillOpen,
} from "./slash-menu"

describe("SLASH_MENU_ITEMS", () => {
  it("lists every block kind once, text first", () => {
    const types = SLASH_MENU_ITEMS.map((item) => item.type)
    expect(types[0]).toBe("text")
    expect(new Set(types).size).toBe(types.length)
    expect([...types].sort()).toEqual([...BLOCK_TYPES].sort())
  })

  it("gives each item a label and a short description", () => {
    for (const item of SLASH_MENU_ITEMS) {
      expect(item.label).not.toBe("")
      expect(item.description).not.toBe("")
    }
  })
})

describe("slashJustTyped", () => {
  it("opens on a slash at the start of a block", () => {
    expect(slashJustTyped("/", 1)).toBe(0)
  })

  it("opens on a slash after a space or line break", () => {
    expect(slashJustTyped("Hello /", 7)).toBe(6)
    expect(slashJustTyped("Hello\n/", 7)).toBe(6)
    expect(slashJustTyped("a / b", 3)).toBe(2)
  })

  it("stays closed for a slash inside a word, like a path or a date", () => {
    expect(slashJustTyped("and/", 4)).toBeNull()
    expect(slashJustTyped("12/", 3)).toBeNull()
  })

  it("stays closed when the character before the caret isn't a slash", () => {
    expect(slashJustTyped("/a", 2)).toBeNull()
    expect(slashJustTyped("", 0)).toBeNull()
  })
})

describe("slashMenuStillOpen", () => {
  it("stays open while the caret sits right after the slash", () => {
    expect(slashMenuStillOpen("Hi /", 3, 4)).toBe(true)
  })

  it("closes when the slash is deleted", () => {
    expect(slashMenuStillOpen("Hi ", 3, 3)).toBe(false)
  })

  it("closes when the caret moves away or more is typed", () => {
    expect(slashMenuStillOpen("Hi /", 3, 2)).toBe(false)
    expect(slashMenuStillOpen("Hi /x", 3, 5)).toBe(false)
  })
})

describe("removeSlash", () => {
  it("drops the slash and returns where the caret goes", () => {
    expect(removeSlash("/", 0)).toEqual({ text: "", caret: 0 })
    expect(removeSlash("Hello /", 6)).toEqual({ text: "Hello ", caret: 6 })
    expect(removeSlash("a / b", 2)).toEqual({ text: "a  b", caret: 2 })
  })

  it("leaves the text alone if there is no slash at that index", () => {
    expect(removeSlash("abc", 1)).toEqual({ text: "abc", caret: 1 })
  })
})

describe("moveHighlight", () => {
  it("moves down and up through the items", () => {
    expect(moveHighlight(0, 1, 5)).toBe(1)
    expect(moveHighlight(3, -1, 5)).toBe(2)
  })

  it("wraps around at either end", () => {
    expect(moveHighlight(4, 1, 5)).toBe(0)
    expect(moveHighlight(0, -1, 5)).toBe(4)
  })

  it("stays at 0 with no items", () => {
    expect(moveHighlight(0, 1, 0)).toBe(0)
  })
})
