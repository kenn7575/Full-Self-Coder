import { describe, expect, it } from "vitest"

import {
  activeMarks,
  hasMarks,
  markActive,
  markShortcut,
  parseMarks,
  toggleMark,
} from "@/lib/text-marks"

const plain = { bold: false, italic: false, code: false }

describe("parseMarks", () => {
  it("keeps plain text as one segment", () => {
    expect(parseMarks("Hello world")).toEqual([
      { text: "Hello world", ...plain },
    ])
  })

  it("returns no segments for empty text", () => {
    expect(parseMarks("")).toEqual([])
  })

  it("reads **bold**", () => {
    expect(parseMarks("a **b** c")).toEqual([
      { text: "a ", ...plain },
      { text: "b", ...plain, bold: true },
      { text: " c", ...plain },
    ])
  })

  it("reads _italic_", () => {
    expect(parseMarks("_hi_ there")).toEqual([
      { text: "hi", ...plain, italic: true },
      { text: " there", ...plain },
    ])
  })

  it("reads `code` and keeps markers inside it literal", () => {
    expect(parseMarks("run `a **b**` now")).toEqual([
      { text: "run ", ...plain },
      { text: "a **b**", ...plain, code: true },
      { text: " now", ...plain },
    ])
  })

  it("nests italic inside bold", () => {
    expect(parseMarks("**a _b_**")).toEqual([
      { text: "a ", ...plain, bold: true },
      { text: "b", ...plain, bold: true, italic: true },
    ])
  })

  it("nests code inside italic", () => {
    expect(parseMarks("_see `x`_")).toEqual([
      { text: "see ", ...plain, italic: true },
      { text: "x", ...plain, italic: true, code: true },
    ])
  })

  it("leaves underscores inside words alone", () => {
    expect(parseMarks("snake_case_name")).toEqual([
      { text: "snake_case_name", ...plain },
    ])
  })

  it("needs text right inside the markers", () => {
    expect(parseMarks("2 ** 3 ** 4")).toEqual([
      { text: "2 ** 3 ** 4", ...plain },
    ])
    expect(parseMarks("_ a _")).toEqual([{ text: "_ a _", ...plain }])
    expect(parseMarks("****")).toEqual([{ text: "****", ...plain }])
    expect(parseMarks("``")).toEqual([{ text: "``", ...plain }])
  })

  it("leaves an unclosed marker as text", () => {
    expect(parseMarks("**open and `tick")).toEqual([
      { text: "**open and `tick", ...plain },
    ])
  })

  it("spans line breaks", () => {
    expect(parseMarks("**a\nb**")).toEqual([
      { text: "a\nb", ...plain, bold: true },
    ])
  })

  it("reads [label](url) links", () => {
    expect(parseMarks("see [docs](https://example.com) now")).toEqual([
      { text: "see ", ...plain },
      { text: "docs", ...plain, href: "https://example.com" },
      { text: " now", ...plain },
    ])
  })

  it("formats a link's label and keeps marks around it", () => {
    expect(parseMarks("**[a _b_](example.com)**")).toEqual([
      { text: "a ", ...plain, bold: true, href: "https://example.com" },
      {
        text: "b",
        ...plain,
        bold: true,
        italic: true,
        href: "https://example.com",
      },
    ])
  })

  it("keeps underscores in a link's URL out of italics", () => {
    expect(parseMarks("_x_ [y](https://a.com/_z_)")).toEqual([
      { text: "x", ...plain, italic: true },
      { text: " ", ...plain },
      { text: "y", ...plain, href: "https://a.com/_z_" },
    ])
  })

  it("leaves unsafe or broken links as text", () => {
    expect(parseMarks("[a](javascript:alert(1))")).toEqual([
      { text: "[a](javascript:alert(1))", ...plain },
    ])
    expect(parseMarks("`[a](https://a.com)`")).toEqual([
      { text: "[a](https://a.com)", ...plain, code: true },
    ])
  })
})

describe("hasMarks", () => {
  it("is true only when some text is formatted", () => {
    expect(hasMarks("a **b**")).toBe(true)
    expect(hasMarks("`x`")).toBe(true)
    expect(hasMarks("[x](https://a.com)")).toBe(true)
    expect(hasMarks("[x] (https://a.com)")).toBe(false)
    expect(hasMarks("plain_text * here")).toBe(false)
    expect(hasMarks("")).toBe(false)
  })
})

describe("toggleMark", () => {
  it("wraps the selection and keeps it selected", () => {
    expect(toggleMark("say hello now", 4, 9, "bold")).toEqual({
      text: "say **hello** now",
      start: 6,
      end: 11,
    })
    expect(toggleMark("say hello now", 4, 9, "italic")).toEqual({
      text: "say _hello_ now",
      start: 5,
      end: 10,
    })
    expect(toggleMark("say hello now", 4, 9, "code")).toEqual({
      text: "say `hello` now",
      start: 5,
      end: 10,
    })
  })

  it("unwraps a selection that is already marked", () => {
    expect(toggleMark("say **hello** now", 6, 11, "bold")).toEqual({
      text: "say hello now",
      start: 4,
      end: 9,
    })
    expect(toggleMark("say _hello_ now", 5, 10, "italic")).toEqual({
      text: "say hello now",
      start: 4,
      end: 9,
    })
  })

  it("unwraps when the markers are selected too", () => {
    expect(toggleMark("say **hello** now", 4, 13, "bold")).toEqual({
      text: "say hello now",
      start: 4,
      end: 9,
    })
    expect(toggleMark("`x`", 0, 3, "code")).toEqual({
      text: "x",
      start: 0,
      end: 1,
    })
  })

  it("makes a partly marked selection all marked", () => {
    // Two separate spans aren't one span to unwrap.
    expect(toggleMark("**a** and **b**", 0, 15, "bold")).toEqual({
      text: "**a and b**",
      start: 2,
      end: 9,
    })
    expect(toggleMark("x _a_ b y", 2, 7, "italic")).toEqual({
      text: "x _a b_ y",
      start: 3,
      end: 6,
    })
  })

  it("leaves spaces at the edges of the selection outside the markers", () => {
    expect(toggleMark("a b c", 1, 4, "bold")).toEqual({
      text: "a **b** c",
      start: 4,
      end: 5,
    })
  })

  it("puts an empty pair at the caret, with the caret inside", () => {
    expect(toggleMark("ab", 1, 1, "bold")).toEqual({
      text: "a****b",
      start: 3,
      end: 3,
    })
    // Pressing it again straight away takes the pair out.
    expect(toggleMark("a****b", 3, 3, "bold")).toEqual({
      text: "ab",
      start: 1,
      end: 1,
    })
  })

  it("adds italic inside bold, and takes it out again", () => {
    const italic = toggleMark("**hello**", 2, 7, "italic")
    expect(italic).toEqual({ text: "**_hello_**", start: 3, end: 8 })
    expect(toggleMark(italic.text, italic.start, italic.end, "italic")).toEqual(
      { text: "**hello**", start: 2, end: 7 }
    )
    // Bold around italic is still found from inside both.
    expect(toggleMark("**_hello_**", 3, 8, "bold")).toEqual({
      text: "_hello_",
      start: 1,
      end: 6,
    })
  })

  it("selects only whitespace: wraps nothing, adds a pair at the start", () => {
    expect(toggleMark("a   b", 1, 4, "code")).toEqual({
      text: "a``   b",
      start: 2,
      end: 2,
    })
  })
})

describe("markShortcut", () => {
  const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  })

  it("maps Ctrl/Cmd+B, I and E to bold, italic and code", () => {
    expect(markShortcut(key("b", { ctrlKey: true }))).toBe("bold")
    expect(markShortcut(key("i", { metaKey: true }))).toBe("italic")
    expect(markShortcut(key("e", { ctrlKey: true }))).toBe("code")
    expect(markShortcut(key("B", { ctrlKey: true }))).toBe("bold")
  })

  it("ignores other keys and modifier mixes", () => {
    expect(markShortcut(key("b"))).toBeNull()
    expect(markShortcut(key("b", { ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(markShortcut(key("b", { ctrlKey: true, altKey: true }))).toBeNull()
    expect(markShortcut(key("x", { ctrlKey: true }))).toBeNull()
  })
})

describe("markActive", () => {
  it("is true when the selection sits inside the mark", () => {
    expect(markActive("a **bold** b", 4, 8, "bold")).toBe(true)
    expect(markActive("a _it_ b", 3, 5, "italic")).toBe(true)
    expect(markActive("a `x` b", 3, 4, "code")).toBe(true)
  })

  it("is true when the selection is the whole span, markers included", () => {
    expect(markActive("a **bold** b", 2, 10, "bold")).toBe(true)
  })

  it("finds an outer mark from inside another", () => {
    expect(markActive("**_both_**", 3, 7, "bold")).toBe(true)
    expect(markActive("**_both_**", 3, 7, "italic")).toBe(true)
  })

  it("is false for plain text or a different mark", () => {
    expect(markActive("plain text", 0, 5, "bold")).toBe(false)
    expect(markActive("a **bold** b", 4, 8, "italic")).toBe(false)
  })

  it("is false with nothing selected", () => {
    expect(markActive("a **bold** b", 5, 5, "bold")).toBe(false)
  })
})

describe("activeMarks", () => {
  it("says which of the three marks the selection has", () => {
    expect(activeMarks("**_both_**", 3, 7)).toEqual({
      bold: true,
      italic: true,
      code: false,
    })
    expect(activeMarks("a `x` b", 3, 4)).toEqual({ ...plain, code: true })
  })

  it("is all false for plain text or nothing selected", () => {
    expect(activeMarks("plain text", 0, 5)).toEqual(plain)
    expect(activeMarks("a **bold** b", 5, 5)).toEqual(plain)
  })
})
