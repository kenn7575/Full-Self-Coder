import { describe, expect, it } from "vitest"

import {
  isQuickFindShortcut,
  moveQuickFindSelection,
  QUICK_FIND_LIMIT,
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
