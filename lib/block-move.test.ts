import { describe, expect, it } from "vitest"

import {
  isDropPlacement,
  movedBlockPlace,
  moveBlockInList,
  moveStepKey,
  siblingMoveTarget,
  wouldMoveInsideItself,
} from "./block-move"

// In reading order: t is a toggle holding c1 and c2; c2 holds g.
const tree = [
  { id: "a", parentId: null },
  { id: "t", parentId: null },
  { id: "c1", parentId: "t" },
  { id: "c2", parentId: "t" },
  { id: "g", parentId: "c2" },
  { id: "b", parentId: null },
]

const ids = (blocks: { id: string }[]) => blocks.map((b) => b.id)

describe("isDropPlacement", () => {
  it("accepts before and after only", () => {
    expect(isDropPlacement("before")).toBe(true)
    expect(isDropPlacement("after")).toBe(true)
    expect(isDropPlacement("inside")).toBe(false)
    expect(isDropPlacement(undefined)).toBe(false)
  })
})

describe("wouldMoveInsideItself", () => {
  it("is true for the block itself and anything nested in it", () => {
    expect(wouldMoveInsideItself(tree, "t", "t")).toBe(true)
    expect(wouldMoveInsideItself(tree, "t", "c1")).toBe(true)
    expect(wouldMoveInsideItself(tree, "t", "g")).toBe(true)
  })

  it("is false for blocks outside it", () => {
    expect(wouldMoveInsideItself(tree, "t", "a")).toBe(false)
    expect(wouldMoveInsideItself(tree, "c2", "c1")).toBe(false)
    expect(wouldMoveInsideItself(tree, "g", "t")).toBe(false)
  })
})

describe("moveBlockInList", () => {
  it("moves a block before another sibling", () => {
    const moved = moveBlockInList(tree, "b", "a", "before")
    expect(ids(moved!)).toEqual(["b", "a", "t", "c1", "c2", "g"])
  })

  it("moves a block after a sibling, past that sibling's nested blocks", () => {
    const moved = moveBlockInList(tree, "a", "t", "after")
    expect(ids(moved!)).toEqual(["t", "c1", "c2", "g", "a", "b"])
    expect(moved!.find((b) => b.id === "a")!.parentId).toBeNull()
  })

  it("takes a block's nested blocks along with it", () => {
    const moved = moveBlockInList(tree, "t", "b", "after")
    expect(ids(moved!)).toEqual(["a", "b", "t", "c1", "c2", "g"])
  })

  it("moves a block into another level, taking the target's parent", () => {
    const moved = moveBlockInList(tree, "a", "c2", "before")
    expect(ids(moved!)).toEqual(["t", "c1", "a", "c2", "g", "b"])
    expect(moved!.find((b) => b.id === "a")!.parentId).toBe("t")
  })

  it("moves a nested block out to the top level", () => {
    const moved = moveBlockInList(tree, "c2", "a", "before")
    expect(ids(moved!)).toEqual(["c2", "g", "a", "t", "c1", "b"])
    expect(moved!.find((b) => b.id === "c2")!.parentId).toBeNull()
    expect(moved!.find((b) => b.id === "g")!.parentId).toBe("c2")
  })

  it("is null when dropped onto itself or inside itself", () => {
    expect(moveBlockInList(tree, "t", "t", "after")).toBeNull()
    expect(moveBlockInList(tree, "t", "c1", "before")).toBeNull()
  })

  it("is null when the block would land where it already is", () => {
    expect(moveBlockInList(tree, "b", "t", "after")).toBeNull()
    expect(moveBlockInList(tree, "a", "t", "before")).toBeNull()
  })

  it("is null when either block is missing", () => {
    expect(moveBlockInList(tree, "x", "a", "before")).toBeNull()
    expect(moveBlockInList(tree, "a", "x", "before")).toBeNull()
  })

  it("leaves the input untouched", () => {
    const copy = structuredClone(tree)
    moveBlockInList(tree, "a", "c2", "before")
    expect(tree).toEqual(copy)
  })
})

describe("movedBlockPlace", () => {
  // Sorted by position, as the database returns them.
  const stored = [
    { id: "a", parentId: null, position: 1 },
    { id: "c1", parentId: "t", position: 1 },
    { id: "t", parentId: null, position: 2 },
    { id: "c2", parentId: "t", position: 2 },
    { id: "g", parentId: "c2", position: 1 },
    { id: "b", parentId: null, position: 3 },
  ]

  it("goes between the target and the sibling before it", () => {
    expect(movedBlockPlace(stored, "b", "t", "before")).toEqual({
      parentId: null,
      position: 1.5,
    })
  })

  it("goes before the first sibling", () => {
    expect(movedBlockPlace(stored, "b", "a", "before")).toEqual({
      parentId: null,
      position: 0,
    })
  })

  it("goes between the target and the sibling after it", () => {
    expect(movedBlockPlace(stored, "a", "t", "after")).toEqual({
      parentId: null,
      position: 2.5,
    })
  })

  it("goes after the last sibling", () => {
    expect(movedBlockPlace(stored, "a", "b", "after")).toEqual({
      parentId: null,
      position: 4,
    })
  })

  it("ignores the moved block's own position among the siblings", () => {
    expect(movedBlockPlace(stored, "a", "t", "before")).toEqual({
      parentId: null,
      position: 1,
    })
  })

  it("takes the target's parent when moving across levels", () => {
    expect(movedBlockPlace(stored, "b", "c1", "after")).toEqual({
      parentId: "t",
      position: 1.5,
    })
    expect(movedBlockPlace(stored, "g", "a", "before")).toEqual({
      parentId: null,
      position: 0,
    })
  })

  it("is null for a drop onto or inside the block itself", () => {
    expect(movedBlockPlace(stored, "t", "t", "before")).toBeNull()
    expect(movedBlockPlace(stored, "t", "g", "after")).toBeNull()
  })

  it("is null when either block is missing", () => {
    expect(movedBlockPlace(stored, "x", "a", "before")).toBeNull()
    expect(movedBlockPlace(stored, "a", "x", "before")).toBeNull()
  })
})

describe("siblingMoveTarget", () => {
  it("moves up before the previous sibling, skipping its nested blocks", () => {
    expect(siblingMoveTarget(tree, "b", "previous")).toEqual({
      targetId: "t",
      placement: "before",
    })
  })

  it("moves down after the next sibling, past its nested blocks", () => {
    expect(siblingMoveTarget(tree, "a", "next")).toEqual({
      targetId: "t",
      placement: "after",
    })
  })

  it("stays among the siblings inside a toggle", () => {
    expect(siblingMoveTarget(tree, "c2", "previous")).toEqual({
      targetId: "c1",
      placement: "before",
    })
    expect(siblingMoveTarget(tree, "c1", "next")).toEqual({
      targetId: "c2",
      placement: "after",
    })
  })

  it("is null at the first or last sibling", () => {
    expect(siblingMoveTarget(tree, "a", "previous")).toBeNull()
    expect(siblingMoveTarget(tree, "b", "next")).toBeNull()
    expect(siblingMoveTarget(tree, "c1", "previous")).toBeNull()
    expect(siblingMoveTarget(tree, "g", "next")).toBeNull()
  })

  it("is null for a missing block", () => {
    expect(siblingMoveTarget(tree, "x", "next")).toBeNull()
  })
})

describe("moveStepKey", () => {
  const keys = { shiftKey: true, altKey: false, ctrlKey: true, metaKey: false }

  it("is Ctrl or Cmd with Shift and Up or Down", () => {
    expect(moveStepKey({ ...keys, key: "ArrowUp" })).toBe("previous")
    expect(moveStepKey({ ...keys, key: "ArrowDown" })).toBe("next")
    expect(
      moveStepKey({ ...keys, ctrlKey: false, metaKey: true, key: "ArrowUp" })
    ).toBe("previous")
  })

  it("ignores other keys and modifier combinations", () => {
    expect(moveStepKey({ ...keys, key: "ArrowLeft" })).toBeNull()
    expect(moveStepKey({ ...keys, shiftKey: false, key: "ArrowUp" })).toBeNull()
    expect(
      moveStepKey({ ...keys, ctrlKey: false, key: "ArrowDown" })
    ).toBeNull()
    expect(moveStepKey({ ...keys, altKey: true, key: "ArrowUp" })).toBeNull()
  })
})
