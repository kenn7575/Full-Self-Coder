import { describe, expect, it } from "vitest"

import {
  buildPageTree,
  isPageExpanded,
  pageAncestorIds,
  pageAncestors,
  pageDescendantIds,
  pageMoveTargets,
  parseExpandedState,
} from "./page-tree"

describe("pageMoveTargets", () => {
  const pages = [
    { id: "a", title: "A", parentId: null },
    { id: "a1", title: "A1", parentId: "a" },
    { id: "a1x", title: "A1x", parentId: "a1" },
    { id: "a2", title: "", parentId: "a" },
    { id: "b", title: "B", parentId: null },
  ]

  it("lists every other page in tree order with its depth", () => {
    expect(pageMoveTargets(pages, "b")).toEqual([
      { id: "a", title: "A", depth: 0 },
      { id: "a1", title: "A1", depth: 1 },
      { id: "a1x", title: "A1x", depth: 2 },
      { id: "a2", title: "", depth: 1 },
    ])
  })

  it("excludes the page itself and all of its descendants", () => {
    expect(pageMoveTargets(pages, "a1").map((t) => t.id)).toEqual([
      "a",
      "a2",
      "b",
    ])
    expect(pageMoveTargets(pages, "a").map((t) => t.id)).toEqual(["b"])
  })
})

describe("pageDescendantIds", () => {
  it("collects children, grandchildren and so on", () => {
    const pages = [
      { id: "a", title: "A", parentId: null },
      { id: "a1", title: "A1", parentId: "a" },
      { id: "a1x", title: "A1x", parentId: "a1" },
      { id: "b", title: "B", parentId: null },
    ]
    expect([...pageDescendantIds(pages, "a")].sort()).toEqual(["a1", "a1x"])
    expect(pageDescendantIds(pages, "b").size).toBe(0)
  })

  it("terminates on a parent cycle", () => {
    const pages = [
      { id: "x", title: "X", parentId: "y" },
      { id: "y", title: "Y", parentId: "x" },
    ]
    expect([...pageDescendantIds(pages, "x")]).toEqual(["y"])
  })
})

describe("pageAncestors", () => {
  const pages = [
    { id: "a", title: "A", parentId: null },
    { id: "b", title: "", parentId: "a" },
    { id: "c", title: "C", parentId: "b" },
  ]

  it("lists a page's ancestors outermost first, with titles", () => {
    expect(pageAncestors(pages, "c")).toEqual([
      { id: "a", title: "A" },
      { id: "b", title: "" },
    ])
  })

  it("is empty for a top-level or unknown page", () => {
    expect(pageAncestors(pages, "a")).toEqual([])
    expect(pageAncestors(pages, "zzz")).toEqual([])
  })

  it("stops at a parent cycle", () => {
    const cyclic = [
      { id: "x", title: "X", parentId: "y" },
      { id: "y", title: "Y", parentId: "x" },
    ]
    expect(pageAncestors(cyclic, "x")).toEqual([{ id: "y", title: "Y" }])
  })
})

describe("buildPageTree", () => {
  it("returns an empty tree for no pages", () => {
    expect(buildPageTree([])).toEqual([])
  })

  it("nests sub-pages under their parent, keeping input order", () => {
    const tree = buildPageTree([
      { id: "a", title: "A", parentId: null },
      { id: "b", title: "B", parentId: null },
      { id: "a1", title: "A1", parentId: "a" },
      { id: "a1x", title: "A1x", parentId: "a1" },
      { id: "a2", title: "A2", parentId: "a" },
    ])

    expect(tree).toEqual([
      {
        id: "a",
        title: "A",
        parentId: null,
        children: [
          {
            id: "a1",
            title: "A1",
            parentId: "a",
            children: [
              { id: "a1x", title: "A1x", parentId: "a1", children: [] },
            ],
          },
          { id: "a2", title: "A2", parentId: "a", children: [] },
        ],
      },
      { id: "b", title: "B", parentId: null, children: [] },
    ])
  })

  it("handles a child listed before its parent", () => {
    const tree = buildPageTree([
      { id: "c", title: "C", parentId: "p" },
      { id: "p", title: "P", parentId: null },
    ])
    expect(tree).toHaveLength(1)
    expect(tree[0].children.map((n) => n.id)).toEqual(["c"])
  })

  it("shows pages whose parent is missing at the top level", () => {
    const tree = buildPageTree([{ id: "c", title: "C", parentId: "gone" }])
    expect(tree.map((n) => n.id)).toEqual(["c"])
  })

  it("does not loop forever on a parent cycle", () => {
    const tree = buildPageTree([
      { id: "x", title: "X", parentId: "y" },
      { id: "y", title: "Y", parentId: "x" },
    ])
    // The cycle is broken at the first page, so each page shows once.
    expect(tree.map((n) => n.id)).toEqual(["x"])
    expect(tree[0].children.map((n) => n.id)).toEqual(["y"])
    expect(tree[0].children[0].children).toEqual([])
  })
})

describe("pageAncestorIds", () => {
  const pages = [
    { id: "a", title: "A", parentId: null },
    { id: "a1", title: "A1", parentId: "a" },
    { id: "a1x", title: "A1x", parentId: "a1" },
    { id: "b", title: "B", parentId: null },
  ]

  it("lists ancestors from the nearest parent up to the root", () => {
    expect(pageAncestorIds(pages, "a1x")).toEqual(["a1", "a"])
  })

  it("returns nothing for a top-level page or an unknown page", () => {
    expect(pageAncestorIds(pages, "b")).toEqual([])
    expect(pageAncestorIds(pages, "nope")).toEqual([])
    expect(pageAncestorIds(pages, null)).toEqual([])
  })

  it("stops at a missing parent", () => {
    expect(
      pageAncestorIds([{ id: "c", title: "C", parentId: "gone" }], "c")
    ).toEqual([])
  })

  it("does not loop forever on a parent cycle", () => {
    const cyclic = [
      { id: "x", title: "X", parentId: "y" },
      { id: "y", title: "Y", parentId: "x" },
    ]
    expect(pageAncestorIds(cyclic, "x")).toEqual(["y"])
  })
})

describe("parseExpandedState", () => {
  it("reads a stored id-to-boolean map", () => {
    expect(parseExpandedState('{"a":true,"b":false}')).toEqual({
      a: true,
      b: false,
    })
  })

  it("ignores missing, malformed or wrongly-shaped values", () => {
    expect(parseExpandedState(null)).toEqual({})
    expect(parseExpandedState("not json")).toEqual({})
    expect(parseExpandedState("[true]")).toEqual({})
    expect(parseExpandedState("null")).toEqual({})
    expect(parseExpandedState('{"a":true,"b":"yes","c":1}')).toEqual({
      a: true,
    })
  })
})

describe("isPageExpanded", () => {
  it("uses the remembered state when there is one", () => {
    expect(isPageExpanded({ a: true }, "a", new Set())).toBe(true)
    expect(isPageExpanded({ a: false }, "a", new Set(["a"]))).toBe(false)
  })

  it("defaults to expanded only for ancestors of the current page", () => {
    expect(isPageExpanded({}, "a", new Set(["a"]))).toBe(true)
    expect(isPageExpanded({}, "b", new Set(["a"]))).toBe(false)
  })
})
