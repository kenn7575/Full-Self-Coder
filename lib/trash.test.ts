import { describe, expect, it } from "vitest"

import { trashBatchIds, trashRoots } from "./trash"

const t1 = new Date("2026-12-01T10:00:00Z")
const t2 = new Date("2026-12-02T10:00:00Z")

describe("trashRoots", () => {
  it("lists only the page that was trashed, not the sub-pages that went with it", () => {
    const pages = [
      { id: "a", parentId: null, trashedAt: t1 },
      { id: "a1", parentId: "a", trashedAt: t1 },
      { id: "a1x", parentId: "a1", trashedAt: t1 },
    ]
    expect(trashRoots(pages).map((p) => p.id)).toEqual(["a"])
  })

  it("lists a sub-page whose parent is still live", () => {
    const pages = [{ id: "a1", parentId: "a", trashedAt: t1 }]
    expect(trashRoots(pages).map((p) => p.id)).toEqual(["a1"])
  })

  it("lists a sub-page trashed before its parent separately", () => {
    const pages = [
      { id: "a", parentId: null, trashedAt: t2 },
      { id: "a1", parentId: "a", trashedAt: t1 },
    ]
    expect(trashRoots(pages).map((p) => p.id)).toEqual(["a", "a1"])
  })

  it("compares timestamps by value, not identity", () => {
    const pages = [
      { id: "a", parentId: null, trashedAt: new Date(t1) },
      { id: "a1", parentId: "a", trashedAt: new Date(t1) },
    ]
    expect(trashRoots(pages).map((p) => p.id)).toEqual(["a"])
  })
})

describe("trashBatchIds", () => {
  const pages = [
    { id: "a", parentId: null, trashedAt: t2 },
    { id: "a1", parentId: "a", trashedAt: t2 },
    { id: "a1x", parentId: "a1", trashedAt: t2 },
    { id: "a2", parentId: "a", trashedAt: t1 },
    { id: "a2x", parentId: "a2", trashedAt: t1 },
    { id: "b", parentId: null, trashedAt: t2 },
  ]

  it("is the page and the sub-pages trashed together with it", () => {
    expect([...trashBatchIds(pages, "a")].sort()).toEqual(["a", "a1", "a1x"])
  })

  it("leaves out sub-pages that were trashed separately, and their children", () => {
    expect(trashBatchIds(pages, "a")).not.toContain("a2")
    expect(trashBatchIds(pages, "a")).not.toContain("a2x")
  })

  it("is empty for a page that isn't in the list", () => {
    expect(trashBatchIds(pages, "zzz")).toEqual([])
  })
})
