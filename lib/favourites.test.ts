import { beforeEach, describe, expect, it, vi } from "vitest"

const pageFindFirst = vi.fn()
const favouriteUpsert = vi.fn()
const favouriteDeleteMany = vi.fn()
const favouriteFindMany = vi.fn()
const favouriteFindUnique = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    page: {
      findFirst: (...args: unknown[]) => pageFindFirst(...args),
    },
    pageFavourite: {
      upsert: (...args: unknown[]) => favouriteUpsert(...args),
      deleteMany: (...args: unknown[]) => favouriteDeleteMany(...args),
      findMany: (...args: unknown[]) => favouriteFindMany(...args),
      findUnique: (...args: unknown[]) => favouriteFindUnique(...args),
    },
  },
}))

import {
  isPageFavourite,
  listFavouritePages,
  setPageFavourite,
} from "./favourites"

const memberOf = {
  trashedAt: null,
  workspace: { members: { some: { userId: "u1" } } },
}

beforeEach(() => {
  pageFindFirst.mockReset()
  favouriteUpsert.mockReset()
  favouriteDeleteMany.mockReset()
  favouriteFindMany.mockReset()
  favouriteFindUnique.mockReset()
})

describe("setPageFavourite", () => {
  it("favourites a page the user can see, idempotently", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })

    await expect(setPageFavourite("u1", "p1", true)).resolves.toBe(true)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      select: { id: true },
    })
    expect(favouriteUpsert).toHaveBeenCalledWith({
      where: { userId_pageId: { userId: "u1", pageId: "p1" } },
      create: { userId: "u1", pageId: "p1" },
      update: {},
    })
    expect(favouriteDeleteMany).not.toHaveBeenCalled()
  })

  it("unfavourites a page the user can see", async () => {
    pageFindFirst.mockResolvedValue({ id: "p1" })

    await expect(setPageFavourite("u1", "p1", false)).resolves.toBe(true)
    expect(favouriteDeleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", pageId: "p1" },
    })
    expect(favouriteUpsert).not.toHaveBeenCalled()
  })

  it("returns false and changes nothing when the page isn't visible", async () => {
    pageFindFirst.mockResolvedValue(null)

    await expect(setPageFavourite("u1", "p1", true)).resolves.toBe(false)
    await expect(setPageFavourite("u1", "p1", false)).resolves.toBe(false)
    expect(favouriteUpsert).not.toHaveBeenCalled()
    expect(favouriteDeleteMany).not.toHaveBeenCalled()
  })
})

describe("isPageFavourite", () => {
  it("is true when the user favourited the page", async () => {
    favouriteFindUnique.mockResolvedValue({ id: "f1" })

    await expect(isPageFavourite("u1", "p1")).resolves.toBe(true)
    expect(favouriteFindUnique).toHaveBeenCalledWith({
      where: { userId_pageId: { userId: "u1", pageId: "p1" } },
      select: { id: true },
    })
  })

  it("is false otherwise", async () => {
    favouriteFindUnique.mockResolvedValue(null)
    await expect(isPageFavourite("u1", "p1")).resolves.toBe(false)
  })
})

describe("listFavouritePages", () => {
  it("lists the user's favourites in a workspace, oldest favourite first", async () => {
    favouriteFindMany.mockResolvedValue([
      { page: { id: "p2", title: "B" } },
      { page: { id: "p1", title: "" } },
    ])

    await expect(listFavouritePages("u1", "w1")).resolves.toEqual([
      { id: "p2", title: "B" },
      { id: "p1", title: "" },
    ])
    expect(favouriteFindMany).toHaveBeenCalledWith({
      where: { userId: "u1", page: { workspaceId: "w1", ...memberOf } },
      select: { page: { select: { id: true, title: true } } },
      orderBy: { createdAt: "asc" },
    })
  })
})
