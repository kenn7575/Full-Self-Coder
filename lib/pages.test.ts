import { beforeEach, describe, expect, it, vi } from "vitest"

const pageCreate = vi.fn()
const pageFindFirst = vi.fn()
const pageFindMany = vi.fn()
const pageUpdateMany = vi.fn()
const pageDeleteMany = vi.fn()
const pageCount = vi.fn()
const memberFindUnique = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    page: {
      create: (...args: unknown[]) => pageCreate(...args),
      findFirst: (...args: unknown[]) => pageFindFirst(...args),
      findMany: (...args: unknown[]) => pageFindMany(...args),
      updateMany: (...args: unknown[]) => pageUpdateMany(...args),
      deleteMany: (...args: unknown[]) => pageDeleteMany(...args),
      count: (...args: unknown[]) => pageCount(...args),
    },
    // Array form only: awaits the queries that were already started.
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
    workspaceMember: {
      findUnique: (...args: unknown[]) => memberFindUnique(...args),
    },
  },
}))

import {
  createPage,
  createSubPage,
  deletePageForever,
  getPageForUser,
  listPagesForWorkspace,
  listTrashedPages,
  movePage,
  renamePage,
  restorePage,
  setPageIcon,
  trashPage,
} from "./pages"

const memberOf = {
  trashedAt: null,
  workspace: { members: { some: { userId: "u1" } } },
}

beforeEach(() => {
  pageCreate.mockReset()
  pageFindFirst.mockReset()
  pageFindMany.mockReset()
  pageUpdateMany.mockReset()
  pageDeleteMany.mockReset()
  pageCount.mockReset()
  memberFindUnique.mockReset()
})

describe("createPage", () => {
  it("creates an untitled page in a workspace the user belongs to", async () => {
    memberFindUnique.mockResolvedValue({ id: "m1" })
    const page = { id: "p1", workspaceId: "w1", title: "" }
    pageCreate.mockResolvedValue(page)

    await expect(createPage("u1", "w1")).resolves.toBe(page)
    expect(memberFindUnique).toHaveBeenCalledWith({
      where: { workspaceId_userId: { workspaceId: "w1", userId: "u1" } },
      select: { id: true },
    })
    expect(pageCreate).toHaveBeenCalledWith({
      data: { workspaceId: "w1", createdById: "u1", title: "" },
    })
  })

  it("returns null and creates nothing for a non-member", async () => {
    memberFindUnique.mockResolvedValue(null)

    await expect(createPage("u1", "other")).resolves.toBeNull()
    expect(pageCreate).not.toHaveBeenCalled()
  })
})

describe("createSubPage", () => {
  it("creates an untitled page under a parent the user can see", async () => {
    pageFindFirst.mockResolvedValue({ id: "parent", workspaceId: "w1" })
    const page = { id: "child", workspaceId: "w1", parentId: "parent" }
    pageCreate.mockResolvedValue(page)

    await expect(createSubPage("u1", "parent")).resolves.toBe(page)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "parent", ...memberOf },
      select: { id: true, workspaceId: true },
    })
    expect(pageCreate).toHaveBeenCalledWith({
      data: {
        workspaceId: "w1",
        parentId: "parent",
        createdById: "u1",
        title: "",
      },
    })
  })

  it("returns null and creates nothing when the parent isn't visible", async () => {
    pageFindFirst.mockResolvedValue(null)

    await expect(createSubPage("u1", "parent")).resolves.toBeNull()
    expect(pageCreate).not.toHaveBeenCalled()
  })
})

describe("getPageForUser", () => {
  it("only finds pages in the user's workspaces", async () => {
    const page = { id: "p1", workspaceId: "w1", title: "Notes" }
    pageFindFirst.mockResolvedValue(page)

    await expect(getPageForUser("u1", "p1")).resolves.toBe(page)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      select: { id: true, workspaceId: true, title: true, icon: true },
    })
  })

  it("returns null when the page is missing or not visible", async () => {
    pageFindFirst.mockResolvedValue(null)
    await expect(getPageForUser("u1", "p1")).resolves.toBeNull()
  })
})

describe("listPagesForWorkspace", () => {
  it("lists the workspace's pages, oldest first, scoped to membership", async () => {
    const pages = [{ id: "p1", title: "A", parentId: null }]
    pageFindMany.mockResolvedValue(pages)

    await expect(listPagesForWorkspace("u1", "w1")).resolves.toBe(pages)
    expect(pageFindMany).toHaveBeenCalledWith({
      where: { workspaceId: "w1", ...memberOf },
      select: { id: true, title: true, icon: true, parentId: true },
      orderBy: { createdAt: "asc" },
    })
  })
})

describe("renamePage", () => {
  it("renames a page the user can see", async () => {
    pageUpdateMany.mockResolvedValue({ count: 1 })

    await expect(renamePage("u1", "p1", "New title")).resolves.toBe(true)
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      data: { title: "New title" },
    })
  })

  it("returns false when the page is not visible to the user", async () => {
    pageUpdateMany.mockResolvedValue({ count: 0 })
    await expect(renamePage("u1", "p1", "x")).resolves.toBe(false)
  })
})

describe("setPageIcon", () => {
  it("sets the icon of a page the user can see", async () => {
    pageUpdateMany.mockResolvedValue({ count: 1 })

    await expect(setPageIcon("u1", "p1", "🚀")).resolves.toBe(true)
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      data: { icon: "🚀" },
    })
  })

  it("clears the icon with null", async () => {
    pageUpdateMany.mockResolvedValue({ count: 1 })

    await expect(setPageIcon("u1", "p1", null)).resolves.toBe(true)
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "p1", ...memberOf },
      data: { icon: null },
    })
  })

  it("returns false when the page is not visible to the user", async () => {
    pageUpdateMany.mockResolvedValue({ count: 0 })
    await expect(setPageIcon("u1", "p1", "🚀")).resolves.toBe(false)
  })
})

describe("movePage", () => {
  const workspacePages = [
    { id: "a", parentId: null },
    { id: "a1", parentId: "a" },
    { id: "a1x", parentId: "a1" },
    { id: "b", parentId: null },
  ]

  beforeEach(() => {
    pageFindFirst.mockResolvedValue({ id: "a1", workspaceId: "w1" })
    pageFindMany.mockResolvedValue(workspacePages)
    pageUpdateMany.mockResolvedValue({ count: 1 })
  })

  it("moves a page under another page in its workspace", async () => {
    await expect(movePage("u1", "a1", "b")).resolves.toBe("moved")
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "a1", ...memberOf },
      select: { id: true, workspaceId: true },
    })
    expect(pageFindMany).toHaveBeenCalledWith({
      where: { workspaceId: "w1", trashedAt: null },
      select: { id: true, parentId: true },
    })
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "a1", ...memberOf },
      data: { parentId: "b" },
    })
  })

  it("moves a page to the top level", async () => {
    await expect(movePage("u1", "a1", null)).resolves.toBe("moved")
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "a1", ...memberOf },
      data: { parentId: null },
    })
  })

  it("returns not-found when the page isn't visible", async () => {
    pageFindFirst.mockResolvedValue(null)
    await expect(movePage("u1", "a1", "b")).resolves.toBe("not-found")
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("rejects moving a page under itself", async () => {
    await expect(movePage("u1", "a1", "a1")).resolves.toBe("invalid-parent")
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("rejects moving a page under one of its descendants", async () => {
    await expect(movePage("u1", "a1", "a1x")).resolves.toBe("invalid-parent")
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("rejects a parent outside the page's workspace", async () => {
    await expect(movePage("u1", "a1", "elsewhere")).resolves.toBe(
      "invalid-parent"
    )
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("returns not-found when the page vanished before the update", async () => {
    pageUpdateMany.mockResolvedValue({ count: 0 })
    await expect(movePage("u1", "a1", "b")).resolves.toBe("not-found")
  })
})

describe("trashPage", () => {
  const workspacePages = [
    { id: "a", parentId: null },
    { id: "a1", parentId: "a" },
    { id: "a1x", parentId: "a1" },
    { id: "b", parentId: null },
  ]

  beforeEach(() => {
    pageFindFirst.mockResolvedValue({ id: "a", workspaceId: "w1" })
    pageFindMany.mockResolvedValue(workspacePages)
    pageUpdateMany.mockResolvedValue({ count: 3 })
  })

  it("moves a page and its sub-pages to trash in one write", async () => {
    await expect(trashPage("u1", "a")).resolves.toBe(true)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "a", ...memberOf },
      select: { id: true, workspaceId: true },
    })
    expect(pageFindMany).toHaveBeenCalledWith({
      where: { workspaceId: "w1", trashedAt: null },
      select: { id: true, parentId: true },
    })
    expect(pageUpdateMany).toHaveBeenCalledOnce()
    const [{ where, data }] = pageUpdateMany.mock.calls[0]
    expect(where.trashedAt).toBeNull()
    expect([...where.id.in].sort()).toEqual(["a", "a1", "a1x"])
    expect(data.trashedAt).toBeInstanceOf(Date)
  })

  it("never deletes anything", async () => {
    await trashPage("u1", "a")
    expect(pageDeleteMany).not.toHaveBeenCalled()
  })

  it("returns false and changes nothing when the page isn't visible", async () => {
    pageFindFirst.mockResolvedValue(null)
    await expect(trashPage("u1", "a")).resolves.toBe(false)
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("returns false when the page was trashed before the update", async () => {
    pageUpdateMany.mockResolvedValue({ count: 0 })
    await expect(trashPage("u1", "a")).resolves.toBe(false)
  })
})

const trashedMemberOf = {
  trashedAt: { not: null },
  workspace: { members: { some: { userId: "u1" } } },
}

const t1 = new Date("2026-12-01T10:00:00Z")
const t2 = new Date("2026-12-02T10:00:00Z")

describe("listTrashedPages", () => {
  it("lists the pages moved to trash, newest first, without sub-pages that went with them", async () => {
    pageFindMany.mockResolvedValue([
      { id: "b", title: "B", parentId: null, trashedAt: t2 },
      { id: "b1", title: "B1", parentId: "b", trashedAt: t2 },
      { id: "a1", title: "A1", parentId: "a", trashedAt: t1 },
    ])

    await expect(listTrashedPages("u1", "w1")).resolves.toEqual([
      { id: "b", title: "B", trashedAt: t2 },
      { id: "a1", title: "A1", trashedAt: t1 },
    ])
    expect(pageFindMany).toHaveBeenCalledWith({
      where: { workspaceId: "w1", ...trashedMemberOf },
      select: { id: true, title: true, parentId: true, trashedAt: true },
      orderBy: { trashedAt: "desc" },
    })
  })
})

describe("restorePage", () => {
  const trashed = [
    { id: "a", parentId: "live", trashedAt: t2 },
    { id: "a1", parentId: "a", trashedAt: t2 },
    { id: "a2", parentId: "a", trashedAt: t1 },
  ]

  beforeEach(() => {
    pageFindFirst.mockResolvedValue({
      id: "a",
      workspaceId: "w1",
      parentId: "live",
    })
    pageFindMany.mockResolvedValue(trashed)
    pageUpdateMany.mockResolvedValue({ count: 2 })
    pageCount.mockResolvedValue(1)
  })

  it("brings back the page and the sub-pages trashed with it, under its live parent", async () => {
    await expect(restorePage("u1", "a")).resolves.toBe(true)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "a", ...trashedMemberOf },
      select: { id: true, workspaceId: true, parentId: true },
    })
    expect(pageFindMany).toHaveBeenCalledWith({
      where: { workspaceId: "w1", trashedAt: { not: null } },
      select: { id: true, parentId: true, trashedAt: true },
    })
    expect(pageCount).toHaveBeenCalledWith({
      where: { id: "live", trashedAt: null },
    })
    expect(pageUpdateMany).toHaveBeenCalledOnce()
    const [{ where, data }] = pageUpdateMany.mock.calls[0]
    expect([...where.id.in].sort()).toEqual(["a", "a1"])
    expect(where.trashedAt).toEqual({ not: null })
    expect(data).toEqual({ trashedAt: null })
  })

  it("moves the page to the top level when its parent is still in trash", async () => {
    pageCount.mockResolvedValue(0)

    await expect(restorePage("u1", "a")).resolves.toBe(true)
    expect(pageUpdateMany).toHaveBeenCalledWith({
      where: { id: "a" },
      data: { parentId: null },
    })
  })

  it("does not look up a parent for a top-level page", async () => {
    pageFindFirst.mockResolvedValue({
      id: "a",
      workspaceId: "w1",
      parentId: null,
    })

    await expect(restorePage("u1", "a")).resolves.toBe(true)
    expect(pageCount).not.toHaveBeenCalled()
    expect(pageUpdateMany).toHaveBeenCalledOnce()
  })

  it("returns false and changes nothing when the page isn't in the user's trash", async () => {
    pageFindFirst.mockResolvedValue(null)
    await expect(restorePage("u1", "a")).resolves.toBe(false)
    expect(pageUpdateMany).not.toHaveBeenCalled()
  })

  it("returns false when the page was restored before the update", async () => {
    pageUpdateMany.mockResolvedValue({ count: 0 })
    await expect(restorePage("u1", "a")).resolves.toBe(false)
  })
})

describe("deletePageForever", () => {
  const trashed = [
    { id: "a", parentId: null, trashedAt: t2 },
    { id: "a1", parentId: "a", trashedAt: t2 },
    { id: "a2", parentId: "a", trashedAt: t1 },
  ]

  beforeEach(() => {
    pageFindFirst.mockResolvedValue({ id: "a", workspaceId: "w1" })
    pageFindMany.mockResolvedValue(trashed)
    pageUpdateMany.mockResolvedValue({ count: 1 })
    pageDeleteMany.mockResolvedValue({ count: 2 })
  })

  it("deletes the page and the sub-pages trashed with it", async () => {
    await expect(deletePageForever("u1", "a")).resolves.toBe(true)
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: { id: "a", ...trashedMemberOf },
      select: { id: true, workspaceId: true },
    })
    expect(pageDeleteMany).toHaveBeenCalledOnce()
    const [{ where }] = pageDeleteMany.mock.calls[0]
    expect([...where.id.in].sort()).toEqual(["a", "a1"])
    expect(where.trashedAt).toEqual({ not: null })
  })

  it("keeps separately trashed sub-pages by moving them to the top level first", async () => {
    await deletePageForever("u1", "a")
    expect(pageUpdateMany).toHaveBeenCalledOnce()
    const [{ where, data }] = pageUpdateMany.mock.calls[0]
    expect([...where.parentId.in].sort()).toEqual(["a", "a1"])
    expect([...where.id.notIn].sort()).toEqual(["a", "a1"])
    expect(data).toEqual({ parentId: null })
  })

  it("returns false and deletes nothing when the page isn't in the user's trash", async () => {
    pageFindFirst.mockResolvedValue(null)
    await expect(deletePageForever("u1", "a")).resolves.toBe(false)
    expect(pageDeleteMany).not.toHaveBeenCalled()
  })

  it("returns false when the page was already gone", async () => {
    pageDeleteMany.mockResolvedValue({ count: 0 })
    await expect(deletePageForever("u1", "a")).resolves.toBe(false)
  })
})
