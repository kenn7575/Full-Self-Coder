import { beforeEach, describe, expect, it, vi } from "vitest"

const requireUser = vi.fn()
const createTextBlock = vi.fn()
const updateBlockText = vi.fn()
const deleteBlock = vi.fn()
const turnBlockInto = vi.fn()
const setBlockChecked = vi.fn()
const moveBlock = vi.fn()

vi.mock("@/lib/session", () => ({
  requireUser: (...args: unknown[]) => requireUser(...args),
}))

vi.mock("@/lib/blocks", () => ({
  createTextBlock: (...args: unknown[]) => createTextBlock(...args),
  updateBlockText: (...args: unknown[]) => updateBlockText(...args),
  deleteBlock: (...args: unknown[]) => deleteBlock(...args),
  turnBlockInto: (...args: unknown[]) => turnBlockInto(...args),
  setBlockChecked: (...args: unknown[]) => setBlockChecked(...args),
  moveBlock: (...args: unknown[]) => moveBlock(...args),
}))

import { BLOCK_TEXT_MAX_LENGTH } from "@/lib/block-content"

import {
  createTextBlockAction,
  deleteBlockAction,
  moveBlockAction,
  setBlockCheckedAction,
  turnBlockIntoAction,
  updateBlockTextAction,
} from "./block-actions"

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u1", name: "Ada" })
  createTextBlock.mockReset()
  updateBlockText.mockReset()
  deleteBlock.mockReset()
  turnBlockInto.mockReset()
  setBlockChecked.mockReset()
  moveBlock.mockReset()
})

describe("createTextBlockAction", () => {
  it("creates a text block after the given block and returns it", async () => {
    const block = { id: "b2", type: "text", content: "" }
    createTextBlock.mockResolvedValue(block)

    await expect(createTextBlockAction("p1", "b1")).resolves.toBe(block)
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      "b1",
      "text",
      null,
      ""
    )
  })

  it("appends when no block is given", async () => {
    createTextBlock.mockResolvedValue({ id: "b1" })

    await createTextBlockAction("p1", null)
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      null,
      "text",
      null,
      ""
    )
  })

  it("creates a block of the given type", async () => {
    createTextBlock.mockResolvedValue({ id: "b2" })

    await createTextBlockAction("p1", "b1", "numbered_list")
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      "b1",
      "numbered_list",
      null,
      ""
    )
  })

  it("creates a block nested inside the given block", async () => {
    createTextBlock.mockResolvedValue({ id: "c1" })

    await createTextBlockAction("p1", null, "text", "t1")
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      null,
      "text",
      "t1",
      ""
    )
  })

  it("creates a block holding the given text, e.g. the end of a split block", async () => {
    createTextBlock.mockResolvedValue({ id: "b2" })

    await createTextBlockAction("p1", "b1", "text", null, " world")
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      "b1",
      "text",
      null,
      " world"
    )
  })

  it("rejects text that is too long or not a string", async () => {
    await expect(
      createTextBlockAction(
        "p1",
        "b1",
        "text",
        null,
        "a".repeat(BLOCK_TEXT_MAX_LENGTH + 1)
      )
    ).rejects.toThrow("Invalid text")
    await expect(
      createTextBlockAction("p1", "b1", "text", null, 5 as unknown as string)
    ).rejects.toThrow("Invalid text")
    expect(createTextBlock).not.toHaveBeenCalled()
  })

  it("rejects a bad block to nest inside without touching the database", async () => {
    await expect(createTextBlockAction("p1", null, "text", "")).rejects.toThrow(
      "Block not found"
    )
    await expect(
      createTextBlockAction("p1", null, "text", 5 as unknown as string)
    ).rejects.toThrow("Block not found")
    expect(createTextBlock).not.toHaveBeenCalled()
  })

  it("rejects an unknown block type", async () => {
    await expect(
      createTextBlockAction("p1", "b1", "table" as never)
    ).rejects.toThrow("Invalid block type")
    expect(createTextBlock).not.toHaveBeenCalled()
  })

  it("fails when the page or block isn't found", async () => {
    createTextBlock.mockResolvedValue(null)

    await expect(createTextBlockAction("p1", null)).rejects.toThrow(
      "Page not found"
    )
  })

  it("rejects bad ids without touching the database", async () => {
    await expect(createTextBlockAction("", null)).rejects.toThrow(
      "Page not found"
    )
    await expect(
      createTextBlockAction("p1", 3 as unknown as string)
    ).rejects.toThrow("Block not found")
    expect(createTextBlock).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))

    await expect(createTextBlockAction("p1", null)).rejects.toThrow(
      "NEXT_REDIRECT"
    )
    expect(createTextBlock).not.toHaveBeenCalled()
  })
})

describe("updateBlockTextAction", () => {
  it("saves the block's text", async () => {
    updateBlockText.mockResolvedValue(true)

    await expect(updateBlockTextAction("b1", "Hello")).resolves.toEqual({})
    expect(updateBlockText).toHaveBeenCalledWith("u1", "b1", "Hello")
  })

  it("returns an error for text over the limit", async () => {
    const result = await updateBlockTextAction(
      "b1",
      "a".repeat(BLOCK_TEXT_MAX_LENGTH + 1)
    )

    expect(result.error).toMatch(/characters or fewer/)
    expect(updateBlockText).not.toHaveBeenCalled()
  })

  it("fails when the block isn't visible", async () => {
    updateBlockText.mockResolvedValue(false)

    await expect(updateBlockTextAction("b1", "Hello")).rejects.toThrow(
      "Block not found"
    )
  })
})

describe("turnBlockIntoAction", () => {
  it("saves the block's new type with its text", async () => {
    turnBlockInto.mockResolvedValue(true)

    await expect(
      turnBlockIntoAction("b1", "heading_1", "Title")
    ).resolves.toEqual({})
    expect(turnBlockInto).toHaveBeenCalledWith("u1", "b1", "heading_1", "Title")
  })

  it("rejects an unknown block type without touching the database", async () => {
    await expect(
      turnBlockIntoAction("b1", "heading_7", "Title")
    ).rejects.toThrow("Invalid block type")
    expect(turnBlockInto).not.toHaveBeenCalled()
  })

  it("returns an error for text over the limit", async () => {
    const result = await turnBlockIntoAction(
      "b1",
      "text",
      "a".repeat(BLOCK_TEXT_MAX_LENGTH + 1)
    )

    expect(result.error).toMatch(/characters or fewer/)
    expect(turnBlockInto).not.toHaveBeenCalled()
  })

  it("fails when the block isn't visible", async () => {
    turnBlockInto.mockResolvedValue(false)

    await expect(turnBlockIntoAction("b1", "text", "")).rejects.toThrow(
      "Block not found"
    )
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))

    await expect(turnBlockIntoAction("b1", "text", "")).rejects.toThrow(
      "NEXT_REDIRECT"
    )
    expect(turnBlockInto).not.toHaveBeenCalled()
  })
})

describe("setBlockCheckedAction", () => {
  it("ticks or unticks the to-do", async () => {
    setBlockChecked.mockResolvedValue(true)

    await setBlockCheckedAction("b1", true)
    expect(setBlockChecked).toHaveBeenCalledWith("u1", "b1", true)
    await setBlockCheckedAction("b1", false)
    expect(setBlockChecked).toHaveBeenLastCalledWith("u1", "b1", false)
  })

  it("rejects a non-boolean without touching the database", async () => {
    await expect(
      setBlockCheckedAction("b1", "yes" as unknown as boolean)
    ).rejects.toThrow("Invalid checked state")
    expect(setBlockChecked).not.toHaveBeenCalled()
  })

  it("fails when the block isn't a visible to-do", async () => {
    setBlockChecked.mockResolvedValue(false)

    await expect(setBlockCheckedAction("b1", true)).rejects.toThrow(
      "Block not found"
    )
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))

    await expect(setBlockCheckedAction("b1", true)).rejects.toThrow(
      "NEXT_REDIRECT"
    )
    expect(setBlockChecked).not.toHaveBeenCalled()
  })
})

describe("deleteBlockAction", () => {
  it("deletes the block", async () => {
    deleteBlock.mockResolvedValue(true)

    await deleteBlockAction("b1")
    expect(deleteBlock).toHaveBeenCalledWith("u1", "b1")
  })

  it("fails when the block isn't visible", async () => {
    deleteBlock.mockResolvedValue(false)

    await expect(deleteBlockAction("b1")).rejects.toThrow("Block not found")
  })
})

describe("bad block ids", () => {
  const badIds = ["", 7 as unknown as string]

  it.each(badIds)(
    "are rejected by every block action without touching the database (%o)",
    async (id) => {
      await expect(updateBlockTextAction(id, "Hi")).rejects.toThrow(
        "Block not found"
      )
      await expect(turnBlockIntoAction(id, "text", "Hi")).rejects.toThrow(
        "Block not found"
      )
      await expect(setBlockCheckedAction(id, true)).rejects.toThrow(
        "Block not found"
      )
      await expect(deleteBlockAction(id)).rejects.toThrow("Block not found")
      await expect(
        createTextBlockAction("p1", null, "text", id)
      ).rejects.toThrow("Block not found")
      expect(updateBlockText).not.toHaveBeenCalled()
      expect(turnBlockInto).not.toHaveBeenCalled()
      expect(setBlockChecked).not.toHaveBeenCalled()
      expect(deleteBlock).not.toHaveBeenCalled()
      expect(createTextBlock).not.toHaveBeenCalled()
    }
  )

  it("lets a null after-block through as the end of the page", async () => {
    createTextBlock.mockResolvedValue({ id: "b9" })

    await createTextBlockAction("p1", null)
    expect(createTextBlock).toHaveBeenCalledWith(
      "u1",
      "p1",
      null,
      "text",
      null,
      ""
    )
  })
})

describe("moveBlockAction", () => {
  it("moves a block before or after another one", async () => {
    moveBlock.mockResolvedValue(true)

    await moveBlockAction("b1", "b2", "after")
    expect(moveBlock).toHaveBeenCalledWith("u1", "b1", "b2", "after")
  })

  it("throws when the move isn't possible", async () => {
    moveBlock.mockResolvedValue(false)

    await expect(moveBlockAction("b1", "b2", "before")).rejects.toThrow(
      "Block not found"
    )
  })

  it.each([
    ["b1", "", "before"],
    ["", "b2", "before"],
    ["b1", "b2", "inside"],
    ["b1", "b2", 3],
  ])("rejects bad input (%s, %s, %s)", async (id, target, placement) => {
    await expect(
      moveBlockAction(id, target, placement as "before")
    ).rejects.toThrow()
    expect(moveBlock).not.toHaveBeenCalled()
  })
})
