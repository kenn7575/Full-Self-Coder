import { describe, expect, it } from "vitest"

import {
  arrowDirection,
  blockBeside,
  dividerArrowDirection,
  hasModifier,
  mergeTexts,
  splitText,
} from "./block-navigation"

const caret = (value: string, start: number, end = start) => ({
  value,
  selectionStart: start,
  selectionEnd: end,
})

const keys = {
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
}

describe("hasModifier", () => {
  it("is false for a plain key", () => {
    expect(hasModifier(keys)).toBe(false)
  })

  it.each(["shiftKey", "altKey", "ctrlKey", "metaKey"] as const)(
    "is true with %s held",
    (modifier) => {
      expect(hasModifier({ ...keys, [modifier]: true })).toBe(true)
    }
  )
})

describe("dividerArrowDirection", () => {
  it("moves to the previous block on Up or Left", () => {
    expect(dividerArrowDirection("ArrowUp")).toBe("previous")
    expect(dividerArrowDirection("ArrowLeft")).toBe("previous")
  })

  it("moves to the next block on Down or Right", () => {
    expect(dividerArrowDirection("ArrowDown")).toBe("next")
    expect(dividerArrowDirection("ArrowRight")).toBe("next")
  })

  it("is null for any other key", () => {
    expect(dividerArrowDirection("Enter")).toBeNull()
    expect(dividerArrowDirection("a")).toBeNull()
    expect(dividerArrowDirection("toString")).toBeNull()
  })
})

describe("arrowDirection", () => {
  it("leaves upward from the first line and downward from the last", () => {
    expect(arrowDirection("ArrowUp", caret("one\ntwo", 2))).toBe("previous")
    expect(arrowDirection("ArrowDown", caret("one\ntwo", 5))).toBe("next")
  })

  it("stays in the block when there is a line to move to", () => {
    expect(arrowDirection("ArrowUp", caret("one\ntwo", 5))).toBeNull()
    expect(arrowDirection("ArrowDown", caret("one\ntwo", 2))).toBeNull()
  })

  it("leaves sideways only from the very start or end", () => {
    expect(arrowDirection("ArrowLeft", caret("abc", 0))).toBe("previous")
    expect(arrowDirection("ArrowLeft", caret("abc", 1))).toBeNull()
    expect(arrowDirection("ArrowRight", caret("abc", 3))).toBe("next")
    expect(arrowDirection("ArrowRight", caret("abc", 2))).toBeNull()
  })

  it("never leaves while text is selected", () => {
    expect(arrowDirection("ArrowLeft", caret("abc", 0, 2))).toBeNull()
    expect(arrowDirection("ArrowUp", caret("abc", 0, 3))).toBeNull()
  })

  it("ignores other keys", () => {
    expect(arrowDirection("Enter", caret("", 0))).toBeNull()
  })
})

describe("blockBeside", () => {
  const blocks = [{ id: "a" }, { id: "b" }, { id: "c" }]

  it("finds the block before or after one", () => {
    expect(blockBeside(blocks, "b", "previous")?.id).toBe("a")
    expect(blockBeside(blocks, "b", "next")?.id).toBe("c")
  })

  it("is undefined past either end or for an unknown block", () => {
    expect(blockBeside(blocks, "a", "previous")).toBeUndefined()
    expect(blockBeside(blocks, "c", "next")).toBeUndefined()
    expect(blockBeside(blocks, "x", "next")).toBeUndefined()
  })
})

describe("splitText", () => {
  it("splits around the caret", () => {
    expect(splitText(caret("Hello world", 5))).toEqual({
      before: "Hello",
      after: " world",
    })
  })

  it("drops selected text, as typing Enter over it would", () => {
    expect(splitText(caret("Hello world", 2, 8))).toEqual({
      before: "He",
      after: "rld",
    })
  })
})

describe("mergeTexts", () => {
  it("joins the texts with the caret where they meet", () => {
    expect(mergeTexts("Hello", " world")).toEqual({
      text: "Hello world",
      caret: 5,
    })
  })

  it("refuses a merge that would exceed the block length limit", () => {
    expect(mergeTexts("a".repeat(9_999), "bb")).toBeNull()
    expect(mergeTexts("a".repeat(9_999), "b")).not.toBeNull()
  })
})
