import { describe, expect, it } from "vitest"

import { buildPageTree } from "./page-tree"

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
