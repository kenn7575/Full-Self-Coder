import { beforeEach, describe, expect, it, vi } from "vitest"

const pageFindMany = vi.fn()
const blockFindMany = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    page: {
      findMany: (...args: unknown[]) => pageFindMany(...args),
    },
    block: {
      findMany: (...args: unknown[]) => blockFindMany(...args),
    },
  },
}))

import { BLOCK_SEARCH_PAGE_LIMIT, searchBlockContent } from "./block-search"

const memberOf = {
  trashedAt: null,
  workspace: { members: { some: { userId: "u1" } } },
}

const launchPlan = [
  { content: { contains: "launch", mode: "insensitive" } },
  { content: { contains: "plan", mode: "insensitive" } },
]

beforeEach(() => {
  pageFindMany.mockReset()
  blockFindMany.mockReset()
})

describe("searchBlockContent", () => {
  it("finds distinct live pages in the workspace with a block matching every word", async () => {
    pageFindMany.mockResolvedValue([])

    await searchBlockContent("u1", "w1", "  Launch Plan ")

    // One row per page, so a long page with many matching blocks can't use
    // up the limit and hide later pages.
    expect(pageFindMany).toHaveBeenCalledWith({
      where: {
        workspaceId: "w1",
        ...memberOf,
        blocks: { some: { AND: launchPlan } },
      },
      select: { id: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: BLOCK_SEARCH_PAGE_LIMIT,
    })
    expect(blockFindMany).not.toHaveBeenCalled()
  })

  it("reads the matching blocks of only those pages", async () => {
    pageFindMany.mockResolvedValue([{ id: "p1" }, { id: "p2" }])
    blockFindMany.mockResolvedValue([])

    await searchBlockContent("u1", "w1", "launch plan")

    expect(blockFindMany).toHaveBeenCalledWith({
      where: { pageId: { in: ["p1", "p2"] }, AND: launchPlan },
      select: { pageId: true, content: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    })
  })

  it("returns one snippet per page from the visible text, in page order", async () => {
    pageFindMany.mockResolvedValue([{ id: "p1" }, { id: "p2" }, { id: "p3" }])
    blockFindMany.mockResolvedValue([
      { pageId: "p2", content: "launch plan B" },
      { pageId: "p1", content: "The **launch** plan" },
      { pageId: "p1", content: "Another launch plan" },
      // Matches the raw text only through link syntax, so it's skipped.
      { pageId: "p3", content: "[launch](https://plan.example)" },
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
    expect(pageFindMany).not.toHaveBeenCalled()
    expect(blockFindMany).not.toHaveBeenCalled()
  })
})
