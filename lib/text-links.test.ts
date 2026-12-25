import { describe, expect, it } from "vitest"

import {
  canLinkSelection,
  linkAt,
  linkHref,
  linkSelection,
  linkShortcut,
  matchLink,
  openLinkShortcut,
  pasteLink,
} from "@/lib/text-links"

describe("linkHref", () => {
  it("keeps http, https and mailto URLs", () => {
    expect(linkHref("https://example.com/a?b=1#c")).toBe(
      "https://example.com/a?b=1#c"
    )
    expect(linkHref("http://example.com")).toBe("http://example.com")
    expect(linkHref("mailto:a@example.com")).toBe("mailto:a@example.com")
    expect(linkHref("HTTPS://Example.com")).toBe("HTTPS://Example.com")
  })

  it("adds https:// to a bare domain", () => {
    expect(linkHref("example.com")).toBe("https://example.com")
    expect(linkHref("docs.example.co.uk/path")).toBe(
      "https://docs.example.co.uk/path"
    )
  })

  it("refuses other schemes and non-URLs", () => {
    expect(linkHref("javascript:alert(1)")).toBeNull()
    expect(linkHref("data:text/html,hi")).toBeNull()
    expect(linkHref("JavaScript:alert(1)")).toBeNull()
    expect(linkHref("hello")).toBeNull()
    expect(linkHref("")).toBeNull()
    expect(linkHref("https://")).toBeNull()
    expect(linkHref("a b.com")).toBeNull()
  })
})

describe("matchLink", () => {
  it("reads [label](url) at the index", () => {
    expect(matchLink("see [docs](https://example.com) now", 4)).toEqual({
      label: "docs",
      href: "https://example.com",
      end: 31,
    })
  })

  it("returns null when no link starts there", () => {
    expect(matchLink("see [docs](https://example.com)", 0)).toBeNull()
    expect(matchLink("[docs]", 0)).toBeNull()
    expect(matchLink("[docs] (https://example.com)", 0)).toBeNull()
    expect(matchLink("[](https://example.com)", 0)).toBeNull()
    expect(matchLink("[a](not a url)", 0)).toBeNull()
    expect(matchLink("[a](javascript:alert(1))", 0)).toBeNull()
    expect(matchLink("[a\nb](https://example.com)", 0)).toBeNull()
  })
})

describe("linkAt", () => {
  const text = "a [docs](https://example.com) b"
  it("finds the link around the caret", () => {
    expect(linkAt(text, 3)).toBe("https://example.com")
    expect(linkAt(text, 15)).toBe("https://example.com")
    expect(linkAt(text, 28)).toBe("https://example.com")
  })

  it("is null outside a link", () => {
    expect(linkAt(text, 0)).toBeNull()
    expect(linkAt(text, 2)).toBeNull()
    expect(linkAt(text, 29)).toBeNull()
    expect(linkAt("no links", 3)).toBeNull()
  })

  it("ignores link syntax inside inline code", () => {
    expect(linkAt("`[a](https://example.com)`", 3)).toBeNull()
  })
})

describe("pasteLink", () => {
  it("turns the selection into a link to a pasted URL", () => {
    expect(
      pasteLink("read the docs today", 9, 13, "https://example.com")
    ).toEqual({
      text: "read the [docs](https://example.com) today",
      start: 36,
      end: 36,
    })
  })

  it("keeps spaces at the selection's edges outside the link", () => {
    expect(pasteLink("a docs b", 1, 7, " https://example.com\n")).toEqual({
      text: "a [docs](https://example.com) b",
      start: 29,
      end: 29,
    })
  })

  it("does nothing without a selection or a full URL", () => {
    expect(pasteLink("docs", 2, 2, "https://example.com")).toBeNull()
    expect(pasteLink("docs", 0, 4, "some words")).toBeNull()
    expect(pasteLink("docs", 0, 4, "example.com")).toBeNull()
    expect(pasteLink("docs", 0, 4, "javascript:alert(1)")).toBeNull()
    expect(pasteLink("docs", 0, 4, "https://a.com b")).toBeNull()
    expect(pasteLink("  ", 0, 2, "https://example.com")).toBeNull()
  })

  it("does nothing when the label can't hold a link", () => {
    expect(pasteLink("a\nb", 0, 3, "https://example.com")).toBeNull()
    expect(pasteLink("[a]", 0, 3, "https://example.com")).toBeNull()
  })

  it("does nothing for a URL with parentheses", () => {
    expect(
      pasteLink("x", 0, 1, "https://en.wikipedia.org/wiki/A_(b)")
    ).toBeNull()
  })
})

describe("openLinkShortcut", () => {
  const key = {
    key: "Enter",
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: true,
  }
  it("is Alt+Enter", () => {
    expect(openLinkShortcut(key)).toBe(true)
    expect(openLinkShortcut({ ...key, altKey: false })).toBe(false)
    expect(openLinkShortcut({ ...key, shiftKey: true })).toBe(false)
    expect(openLinkShortcut({ ...key, ctrlKey: true })).toBe(false)
    expect(openLinkShortcut({ ...key, key: "a" })).toBe(false)
  })
})

describe("linkShortcut", () => {
  const key = {
    key: "k",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
  }
  it("is Ctrl/Cmd+K", () => {
    expect(linkShortcut(key)).toBe(true)
    expect(linkShortcut({ ...key, key: "K" })).toBe(true)
    expect(linkShortcut({ ...key, ctrlKey: false, metaKey: true })).toBe(true)
    expect(linkShortcut({ ...key, ctrlKey: false })).toBe(false)
    expect(linkShortcut({ ...key, shiftKey: true })).toBe(false)
    expect(linkShortcut({ ...key, altKey: true })).toBe(false)
    expect(linkShortcut({ ...key, key: "j" })).toBe(false)
  })
})

describe("linkSelection", () => {
  it("links the selected text to the URL, caret after the link", () => {
    expect(linkSelection("Read the docs", 9, 13, "https://a.io/d")).toEqual({
      text: "Read the [docs](https://a.io/d)",
      start: 31,
      end: 31,
    })
  })

  it("accepts a bare domain and trims the URL", () => {
    expect(linkSelection("see this", 4, 8, "  example.com ")).toEqual({
      text: "see [this](example.com)",
      start: 23,
      end: 23,
    })
  })

  it("keeps spaces at the selection's edges outside the link", () => {
    expect(linkSelection("a b c", 1, 4, "https://x.io")?.text).toBe(
      "a [b](https://x.io) c"
    )
  })

  it("refuses URLs we would not follow", () => {
    expect(linkSelection("click", 0, 5, "javascript:alert(1)")).toBeNull()
    expect(linkSelection("click", 0, 5, "not a url")).toBeNull()
    expect(linkSelection("click", 0, 5, "")).toBeNull()
  })

  it("refuses a selection that can't be a label", () => {
    expect(linkSelection("click", 2, 2, "https://x.io")).toBeNull()
    expect(linkSelection("a [b] c", 0, 7, "https://x.io")).toBeNull()
  })
})

describe("canLinkSelection", () => {
  it("is true for selected text that can be a link label", () => {
    expect(canLinkSelection("hello world", 0, 5)).toBe(true)
  })

  it("is false for no selection, only spaces, brackets or line breaks", () => {
    expect(canLinkSelection("hello", 2, 2)).toBe(false)
    expect(canLinkSelection("a   b", 1, 4)).toBe(false)
    expect(canLinkSelection("[x]", 0, 3)).toBe(false)
    expect(canLinkSelection("a\nb", 0, 3)).toBe(false)
  })
})
