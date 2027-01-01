import { beforeEach, describe, expect, it, vi } from "vitest"

const blockFindMany = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    block: {
      findMany: (...args: unknown[]) => blockFindMany(...args),
    },
  },
}))

import { BLOCK_SEARCH_SCAN_LIMIT, searchBlockContent } from "./block-search"

const memberOf = {
  trashedAt: null,
  workspace: { members: { some: { userId: "u1" } } },
}

beforeEach(() => {
  blockFindMany.mockReset()
})

describe("searchBlockContent", () => {
  it("queries blocks on the user's live pages in the workspace, every word", async () => {
    blockFindMany.mockResolvedValue([])

    await searchBlockContent("u1", "w1", "  Launch Plan ")

    expect(blockFindMany).toHaveBeenCalledWith({
      where: {
        page: { workspaceId: "w1", ...memberOf },
        AND: [
          { content: { contains: "launch", mode: "insensitive" } },
          { content: { contains: "plan", mode: "insensitive" } },
        ],
      },
      select: { pageId: true, content: true },
      orderBy: [
        { page: { createdAt: "asc" } },
        { position: "asc" },
        { createdAt: "asc" },
      ],
      take: BLOCK_SEARCH_SCAN_LIMIT,
    })
  })

  it("returns one snippet per page from the visible text", async () => {
    blockFindMany.mockResolvedValue([
      { pageId: "p1", content: "The **launch** plan" },
      { pageId: "p1", content: "Another launch plan" },
      { pageId: "p2", content: "launch plan B" },
    ])

    await expect(
      searchBlockContent("u1", "w1", "launch plan")
    ).resolves.toEqual([
      { pageId: "p1", snippet: "The launch plan" },
      { pageId: "p2", snippet: "launch plan B" },
    ])
  })

  it("skips the database for a blank query", async () => {
    await expect(searchBlockContent("u1", "w1", "   ")).resolves.toEqual([])
    expect(blockFindMany).not.toHaveBeenCalled()
  })
})
