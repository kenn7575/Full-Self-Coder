import { describe, expect, it } from "vitest"

import {
  contentMatches,
  contentSnippet,
  isQuickFindShortcut,
  mergeContentResults,
  moveQuickFindSelection,
  QUICK_FIND_LIMIT,
  queryWords,
  searchPages,
} from "@/lib/quick-find"

const key = (k: string, mods: Partial<Record<string, boolean>> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
})

describe("isQuickFindShortcut", () => {
  it("matches Ctrl+K and Cmd+K, either case", () => {
    expect(isQuickFindShortcut(key("k", { ctrlKey: true }))).toBe(true)
    expect(isQuickFindShortcut(key("k", { metaKey: true }))).toBe(true)
    expect(isQuickFindShortcut(key("K", { ctrlKey: true }))).toBe(true)
  })

  it("ignores plain K and other modifier combos", () => {
    expect(isQuickFindShortcut(key("k"))).toBe(false)
    expect(
      isQuickFindShortcut(key("k", { ctrlKey: true, shiftKey: true }))
    ).toBe(false)
    expect(isQuickFindShortcut(key("k", { ctrlKey: true, altKey: true }))).toBe(
      false
    )
    expect(isQuickFindShortcut(key("j", { ctrlKey: true }))).toBe(false)
  })
})

describe("searchPages", () => {
  const pages = [
    { id: "a", title: "Projects", parentId: null },
    { id: "b", title: "Roadmap", parentId: "a" },
    { id: "c", title: "Meeting notes", parentId: "b" },
    { id: "d", title: "", parentId: null },
    { id: "e", title: "Notes", parentId: null },
  ]

  it("lists every page in order when the query is blank", () => {
    expect(searchPages(pages, "  ").map((r) => r.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ])
  })

  it("matches titles case-insensitively, prefix matches first", () => {
    expect(searchPages(pages, "NOTES").map((r) => r.id)).toEqual(["e", "c"])
  })

  it("matches pages whose title contains every word of the query", () => {
    expect(searchPages(pages, "notes meet").map((r) => r.id)).toEqual(["c"])
  })

  it("finds untitled pages by the word Untitled", () => {
    expect(searchPages(pages, "untit").map((r) => r.id)).toEqual(["d"])
  })

  it("returns nothing when no title matches", () => {
    expect(searchPages(pages, "zzz")).toEqual([])
  })

  it("gives each result its display title and ancestor path", () => {
    expect(searchPages(pages, "meeting")).toEqual([
      { id: "c", title: "Meeting notes", path: ["Projects", "Roadmap"] },
    ])
    expect(searchPages(pages, "untitled")[0]).toEqual({
      id: "d",
      title: "Untitled",
      path: [],
    })
  })

  it("caps the number of results", () => {
    const many = Array.from({ length: QUICK_FIND_LIMIT + 5 }, (_, i) => ({
      id: `p${i}`,
      title: `Page ${i}`,
      parentId: null,
    }))
    expect(searchPages(many, "page")).toHaveLength(QUICK_FIND_LIMIT)
  })
})

describe("moveQuickFindSelection", () => {
  it("moves down and up, wrapping around", () => {
    expect(moveQuickFindSelection(0, 3, 1)).toBe(1)
    expect(moveQuickFindSelection(2, 3, 1)).toBe(0)
    expect(moveQuickFindSelection(0, 3, -1)).toBe(2)
  })

  it("stays at 0 when there are no results", () => {
    expect(moveQuickFindSelection(0, 0, 1)).toBe(0)
    expect(moveQuickFindSelection(0, 0, -1)).toBe(0)
  })
})

describe("queryWords", () => {
  it("lowercases and splits on whitespace, dropping blanks", () => {
    expect(queryWords("  Meeting   NOTES ")).toEqual(["meeting", "notes"])
    expect(queryWords("   ")).toEqual([])
  })
})

describe("contentSnippet", () => {
  it("returns short text whole, with whitespace collapsed", () => {
    expect(contentSnippet("Buy  milk\nand eggs", ["milk"])).toBe(
      "Buy milk and eggs"
    )
  })

  it("centres a long text on the first matching word, with ellipses", () => {
    const text = `${"a ".repeat(60)}needle ${"b ".repeat(60)}`
    const snippet = contentSnippet(text, ["needle"])
    expect(snippet.startsWith("…")).toBe(true)
    expect(snippet.endsWith("…")).toBe(true)
    expect(snippet).toContain("needle")
    expect(snippet.length).toBeLessThanOrEqual(100)
  })

  it("does not lead with an ellipsis when the match is near the start", () => {
    const text = `Needle at the start ${"z ".repeat(80)}`
    const snippet = contentSnippet(text, ["needle"])
    expect(snippet.startsWith("Needle")).toBe(true)
    expect(snippet.endsWith("…")).toBe(true)
  })
})

describe("contentMatches", () => {
  it("keeps the first matching block per page, in order, with a snippet", () => {
    const blocks = [
      { pageId: "p1", content: "Agenda for the launch" },
      { pageId: "p1", content: "Launch checklist" },
      { pageId: "p2", content: "Post-launch review" },
    ]
    expect(contentMatches(blocks, "LAUNCH")).toEqual([
      { pageId: "p1", snippet: "Agenda for the launch" },
      { pageId: "p2", snippet: "Post-launch review" },
    ])
  })

  it("matches the visible text, ignoring mark and link syntax", () => {
    const blocks = [
      { pageId: "p1", content: "**Bold** plan with [docs](https://x.dev)" },
      { pageId: "p2", content: "see https://x.dev" },
    ]
    expect(contentMatches(blocks, "bold docs")).toEqual([
      { pageId: "p1", snippet: "Bold plan with docs" },
    ])
    // The URL behind a link label is not visible, so it doesn't match.
    expect(contentMatches(blocks, "x.dev").map((m) => m.pageId)).toEqual(["p2"])
  })

  it("needs every word of the query in one block", () => {
    const blocks = [
      { pageId: "p1", content: "alpha" },
      { pageId: "p1", content: "beta" },
      { pageId: "p2", content: "beta and alpha" },
    ]
    expect(contentMatches(blocks, "alpha beta")).toEqual([
      { pageId: "p2", snippet: "beta and alpha" },
    ])
  })

  it("matches nothing for a blank query", () => {
    expect(contentMatches([{ pageId: "p1", content: "x" }], " ")).toEqual([])
  })
})

describe("mergeContentResults", () => {
  const pages = [
    { id: "a", title: "Projects", parentId: null },
    { id: "b", title: "", parentId: "a" },
    { id: "c", title: "Launch", parentId: null },
  ]

  it("appends content matches after title matches, with path and snippet", () => {
    const titleResults = searchPages(pages, "launch")
    const merged = mergeContentResults(pages, titleResults, [
      { pageId: "c", snippet: "launch day" },
      { pageId: "b", snippet: "plan the launch" },
    ])
    expect(merged).toEqual([
      { id: "c", title: "Launch", path: [] },
      {
        id: "b",
        title: "Untitled",
        path: ["Projects"],
        snippet: "plan the launch",
      },
    ])
  })

  it("skips pages the sidebar doesn't list", () => {
    expect(
      mergeContentResults(pages, [], [{ pageId: "gone", snippet: "x" }])
    ).toEqual([])
  })

  it("caps the total number of results", () => {
    const many = Array.from({ length: QUICK_FIND_LIMIT + 5 }, (_, i) => ({
      id: `p${i}`,
      title: `Page ${i}`,
      parentId: null,
    }))
    const merged = mergeContentResults(
      many,
      searchPages(many, "page").slice(0, 10),
      many.map((p) => ({ pageId: p.id, snippet: "x" }))
    )
    expect(merged).toHaveLength(QUICK_FIND_LIMIT)
  })
})
