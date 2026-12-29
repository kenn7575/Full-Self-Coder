import { beforeEach, describe, expect, it, vi } from "vitest"

const blockCreate = vi.fn()
const blockFindMany = vi.fn()
const blockUpdateMany = vi.fn()
const blockDeleteMany = vi.fn()
const blockFindFirst = vi.fn()
const pageFindFirst = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    block: {
      create: (...args: unknown[]) => blockCreate(...args),
      findMany: (...args: unknown[]) => blockFindMany(...args),
      updateMany: (...args: unknown[]) => blockUpdateMany(...args),
      deleteMany: (...args: unknown[]) => blockDeleteMany(...args),
      findFirst: (...args: unknown[]) => blockFindFirst(...args),
    },
    page: {
      findFirst: (...args: unknown[]) => pageFindFirst(...args),
    },
  },
}))

import {
  createTextBlock,
  deleteBlock,
  listBlocksForPage,
  moveBlock,
  setBlockChecked,
  turnBlockInto,
  updateBlockText,
} from "./blocks"

const memberOf = {
  trashedAt: null,
  workspace: { members: { some: { userId: "u1" } } },
}
const blockVisible = { page: memberOf }
const blockOrder = [{ position: "asc" }, { createdAt: "asc" }]

beforeEach(() => {
  blockCreate.mockReset()
  blockFindMany.mockReset()
  blockUpdateMany.mockReset()
  blockDeleteMany.mockReset()
  blockFindFirst.mockReset()
  pageFindFirst.mockReset()
})

describe("listBlocksForPage", () => {
  it("lists a visible page's blocks in position order", async () => {
    const blocks = [{ id: "b1", type: "text", content: "Hi", parentId: null }]
    blockFindMany.mockResolvedValue(blocks)

    await expect(listBlocksForPage("u1", "p1")).resolves.toEqual(blocks)
    expect(blockFindMany).toHaveBeenCalledWith({
      where: { pageId: "p1", page: memberOf },
      select: {
        id: true,
        type: true,
        content: true,
        checked: true,
        parentId: true,
      },
      orderBy: blockOrder,
    })
  })
})

describe("listBlocksForPage nesting", () => {
  it("lists each block's children right after it", async () => {
    blockFindMany.mockResolvedValue([
      { id: "t", parentId: null },
      { id: "b", parentId: null },
      { id: "c", parentId: "t" },
    ])

    const blocks = await listBlocksForPage("u1", "p1")
    expect(blocks.map((b) => b.id)).toEqual(["t", "c", "b"])
  })
})

describe("createTextBlock", () => {
  it("returns null and creates nothing when the page isn't visible", async () => {
    pageFindFirst.mockResolvedValue(null)

    await expect(createTextBlock("u1", "p1", null)).resolves.toBeNull()
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      select: { id: true },
    })
    expect(blockCreate).not.toHaveBeenCalled()
  })

  it("starts an empty page at position 1", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([])
    const block = { id: "b1", type: "text", content: "" }
    blockCreate.mockResolvedValue(block)

    await expect(createTextBlock("u1", "p1", null)).resolves.toBe(block)
    expect(blockFindMany).toHaveBeenCalledWith({
      where: { pageId: "p1" },
      select: { id: true, position: true, parentId: true },
      orderBy: blockOrder,
    })
    expect(blockCreate).toHaveBeenCalledWith({
      data: {
        pageId: "p1",
        parentId: null,
        type: "text",
        content: "",
        position: 1,
      },
      select: {
        id: true,
        type: true,
        content: true,
        checked: true,
        parentId: true,
      },
    })
  })

  it("appends after the last block when no block is given", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "b1", position: 1 },
      { id: "b2", position: 2 },
    ])
    blockCreate.mockResolvedValue({ id: "b3" })

    await createTextBlock("u1", "p1", null)
    expect(blockCreate.mock.calls[0][0].data.position).toBe(3)
  })

  it("inserts between a block and the one after it", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "b1", position: 1 },
      { id: "b2", position: 2 },
    ])
    blockCreate.mockResolvedValue({ id: "b3" })

    await createTextBlock("u1", "p1", "b1")
    expect(blockCreate.mock.calls[0][0].data.position).toBe(1.5)
  })

  it("appends when the given block is the last one", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "b1", position: 1 },
      { id: "b2", position: 2 },
    ])
    blockCreate.mockResolvedValue({ id: "b3" })

    await createTextBlock("u1", "p1", "b2")
    expect(blockCreate.mock.calls[0][0].data.position).toBe(3)
  })

  it("returns null when the given block isn't on the page", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([{ id: "b1", position: 1 }])

    await expect(createTextBlock("u1", "p1", "other")).resolves.toBeNull()
    expect(blockCreate).not.toHaveBeenCalled()
  })

  it("creates a block of the given type, e.g. the next list item", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([{ id: "b1", position: 1 }])
    blockCreate.mockResolvedValue({ id: "b2" })

    await createTextBlock("u1", "p1", "b1", "bulleted_list")
    expect(blockCreate.mock.calls[0][0].data).toEqual({
      pageId: "p1",
      parentId: null,
      type: "bulleted_list",
      content: "",
      position: 2,
    })
  })

  it("creates a block holding the given text", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([{ id: "b1", position: 1 }])
    blockCreate.mockResolvedValue({ id: "b2" })

    await createTextBlock("u1", "p1", "b1", "text", null, " world")
    expect(blockCreate.mock.calls[0][0].data).toMatchObject({
      type: "text",
      content: " world",
    })
  })

  it("places a block after a nested one among that block's siblings", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "t", position: 1, parentId: null },
      { id: "c1", position: 1, parentId: "t" },
      { id: "c2", position: 5, parentId: "t" },
      { id: "b", position: 2, parentId: null },
    ])
    blockCreate.mockResolvedValue({ id: "new" })

    await createTextBlock("u1", "p1", "c1")
    expect(blockCreate.mock.calls[0][0].data).toMatchObject({
      parentId: "t",
      position: 3,
    })
  })

  it("appends at the top level, ignoring nested blocks", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "t", position: 1, parentId: null },
      { id: "c1", position: 9, parentId: "t" },
    ])
    blockCreate.mockResolvedValue({ id: "new" })

    await createTextBlock("u1", "p1", null)
    expect(blockCreate.mock.calls[0][0].data).toMatchObject({
      parentId: null,
      position: 2,
    })
  })

  it("creates a toggle's first child when given a block to go inside", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([
      { id: "t", position: 1, parentId: null },
      { id: "c1", position: 4, parentId: "t" },
      { id: "b", position: 2, parentId: null },
    ])
    blockCreate.mockResolvedValue({ id: "new" })

    await createTextBlock("u1", "p1", null, "text", "t")
    expect(blockCreate.mock.calls[0][0].data).toMatchObject({
      parentId: "t",
      position: 3,
    })
  })

  it("starts an empty toggle's children at position 1", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([{ id: "t", position: 7, parentId: null }])
    blockCreate.mockResolvedValue({ id: "new" })

    await createTextBlock("u1", "p1", null, "text", "t")
    expect(blockCreate.mock.calls[0][0].data).toMatchObject({
      parentId: "t",
      position: 1,
    })
  })

  it("returns null when the block to go inside isn't on the page", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })
    blockFindMany.mockResolvedValue([{ id: "t", position: 1, parentId: null }])

    await expect(
      createTextBlock("u1", "p1", null, "text", "other")
    ).resolves.toBeNull()
    expect(blockCreate).not.toHaveBeenCalled()
  })
})

describe("updateBlockText", () => {
  it("updates a visible block's text", async () => {
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await expect(updateBlockText("u1", "b1", "Hello")).resolves.toBe(true)
    expect(blockUpdateMany).toHaveBeenCalledWith({
      where: { id: "b1", ...blockVisible },
      data: { content: "Hello" },
    })
  })

  it("returns false when the block isn't visible", async () => {
    blockUpdateMany.mockResolvedValue({ count: 0 })

    await expect(updateBlockText("u1", "b1", "Hello")).resolves.toBe(false)
  })
})

describe("turnBlockInto", () => {
  it("sets a visible block's type and text together", async () => {
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await expect(turnBlockInto("u1", "b1", "heading_2", "Title")).resolves.toBe(
      true
    )
    expect(blockUpdateMany).toHaveBeenCalledWith({
      where: { id: "b1", ...blockVisible },
      data: { type: "heading_2", content: "Title", checked: false },
    })
  })

  it("clears the checkmark, so a block turned into a to-do starts open", async () => {
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await turnBlockInto("u1", "b1", "to_do", "Buy milk")
    expect(blockUpdateMany.mock.calls[0][0].data).toEqual({
      type: "to_do",
      content: "Buy milk",
      checked: false,
    })
  })

  it("returns false when the block isn't visible", async () => {
    blockUpdateMany.mockResolvedValue({ count: 0 })

    await expect(turnBlockInto("u1", "b1", "text", "")).resolves.toBe(false)
  })
})

describe("setBlockChecked", () => {
  it("ticks or unticks a visible to-do block", async () => {
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await expect(setBlockChecked("u1", "b1", true)).resolves.toBe(true)
    expect(blockUpdateMany).toHaveBeenCalledWith({
      where: { id: "b1", type: "to_do", ...blockVisible },
      data: { checked: true },
    })
  })

  it("returns false when the block isn't a visible to-do", async () => {
    blockUpdateMany.mockResolvedValue({ count: 0 })

    await expect(setBlockChecked("u1", "b1", false)).resolves.toBe(false)
  })
})

describe("deleteBlock", () => {
  it("deletes a visible block", async () => {
    blockDeleteMany.mockResolvedValue({ count: 1 })

    await expect(deleteBlock("u1", "b1")).resolves.toBe(true)
    expect(blockDeleteMany).toHaveBeenCalledWith({
      where: { id: "b1", ...blockVisible },
    })
  })

  it("returns false when the block isn't visible", async () => {
    blockDeleteMany.mockResolvedValue({ count: 0 })

    await expect(deleteBlock("u1", "b1")).resolves.toBe(false)
  })
})

describe("moveBlock", () => {
  const stored = [
    { id: "a", parentId: null, position: 1 },
    { id: "c", parentId: "t", position: 1 },
    { id: "t", parentId: null, position: 2 },
    { id: "b", parentId: null, position: 3 },
  ]

  it("moves a visible block next to the target, at its level", async () => {
    blockFindFirst.mockResolvedValue({ pageId: "p1" })
    blockFindMany.mockResolvedValue(stored)
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await expect(moveBlock("u1", "b", "t", "before")).resolves.toBe(true)
    expect(blockFindFirst).toHaveBeenCalledWith({
      where: { id: "b", ...blockVisible },
      select: { pageId: true },
    })
    expect(blockFindMany).toHaveBeenCalledWith({
      where: { pageId: "p1" },
      select: { id: true, position: true, parentId: true },
      orderBy: blockOrder,
    })
    expect(blockUpdateMany).toHaveBeenCalledWith({
      where: { id: "b", pageId: "p1" },
      data: { parentId: null, position: 1.5 },
    })
  })

  it("moves a block into a toggle when dropped next to its child", async () => {
    blockFindFirst.mockResolvedValue({ pageId: "p1" })
    blockFindMany.mockResolvedValue(stored)
    blockUpdateMany.mockResolvedValue({ count: 1 })

    await moveBlock("u1", "b", "c", "after")
    expect(blockUpdateMany.mock.calls[0][0].data).toEqual({
      parentId: "t",
      position: 2,
    })
  })

  it("returns false when the block isn't visible", async () => {
    blockFindFirst.mockResolvedValue(null)

    await expect(moveBlock("u1", "b", "t", "before")).resolves.toBe(false)
    expect(blockUpdateMany).not.toHaveBeenCalled()
  })

  it("returns false for a target on another page or inside the block", async () => {
    blockFindFirst.mockResolvedValue({ pageId: "p1" })
    blockFindMany.mockResolvedValue(stored)

    await expect(moveBlock("u1", "b", "elsewhere", "after")).resolves.toBe(
      false
    )
    await expect(moveBlock("u1", "t", "c", "after")).resolves.toBe(false)
    expect(blockUpdateMany).not.toHaveBeenCalled()
  })
})
