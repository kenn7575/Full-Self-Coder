import { describe, expect, it } from "vitest"

import { BLOCK_TYPES } from "./block-content"
import {
  filterSlashMenuItems,
  moveHighlight,
  removeSlash,
  SLASH_MENU_ITEMS,
  slashJustTyped,
  slashQuery,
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

describe("slashQuery", () => {
  it("is empty while the caret sits right after the slash", () => {
    expect(slashQuery("Hi /", 3, 4)).toBe("")
  })

  it("is what was typed between the slash and the caret", () => {
    expect(slashQuery("/hea", 0, 4)).toBe("hea")
    expect(slashQuery("Hi /to do", 3, 9)).toBe("to do")
    expect(slashQuery("/head more", 0, 5)).toBe("head")
  })

  it("closes when the slash is deleted", () => {
    expect(slashQuery("Hi ", 3, 3)).toBeNull()
    expect(slashQuery("Hi x", 3, 4)).toBeNull()
  })

  it("closes when the caret moves before the slash", () => {
    expect(slashQuery("Hi /", 3, 3)).toBeNull()
    expect(slashQuery("Hi /", 3, 2)).toBeNull()
  })

  it("closes on a space straight after the slash, or a line break", () => {
    expect(slashQuery("/ ", 0, 2)).toBeNull()
    expect(slashQuery("/head\n", 0, 6)).toBeNull()
  })

  it("closes on a space once nothing matches", () => {
    expect(slashQuery("/xyz", 0, 4)).toBe("xyz")
    expect(slashQuery("/xyz ", 0, 5)).toBeNull()
    expect(slashQuery("/heading ", 0, 9)).toBe("heading ")
  })
})

describe("filterSlashMenuItems", () => {
  const labels = (query: string) =>
    filterSlashMenuItems(query).map((item) => item.label)

  it("lists everything for an empty query", () => {
    expect(filterSlashMenuItems("")).toEqual(SLASH_MENU_ITEMS)
  })

  it("matches labels ignoring case, keeping menu order", () => {
    expect(labels("head")).toEqual(["Heading 1", "Heading 2", "Heading 3"])
    expect(labels("LIST")).toEqual([
      "Bulleted list",
      "Numbered list",
      "To-do list",
    ])
  })

  it("puts labels that start with the query first", () => {
    expect(labels("t")[0]).toBe("Text")
    expect(labels("to")[0]).toBe("To-do list")
  })

  it("ignores spaces and punctuation", () => {
    expect(labels("todo")).toEqual(["To-do list"])
    expect(labels("heading2")).toEqual(["Heading 2"])
    expect(labels("heading 3")).toEqual(["Heading 3"])
  })

  it("matches common aliases", () => {
    expect(labels("h1")).toEqual(["Heading 1"])
    expect(labels("checkbox")).toEqual(["To-do list"])
    expect(labels("hr")).toEqual(["Divider"])
    expect(labels("ul")).toEqual(["Bulleted list"])
    expect(labels("ol")).toEqual(["Numbered list"])
    expect(labels("snippet")).toEqual(["Code"])
  })

  it("returns nothing when no item matches", () => {
    expect(labels("xyz")).toEqual([])
  })
})

describe("removeSlash", () => {
  it("drops the slash and returns where the caret goes", () => {
    expect(removeSlash("/", 0)).toEqual({ text: "", caret: 0 })
    expect(removeSlash("Hello /", 6)).toEqual({ text: "Hello ", caret: 6 })
    expect(removeSlash("a / b", 2)).toEqual({ text: "a  b", caret: 2 })
  })

  it("drops the typed query along with the slash", () => {
    expect(removeSlash("/hea", 0, 4)).toEqual({ text: "", caret: 0 })
    expect(removeSlash("Hi /to more", 3, 6)).toEqual({
      text: "Hi  more",
      caret: 3,
    })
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
