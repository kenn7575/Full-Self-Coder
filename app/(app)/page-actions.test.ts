import { beforeEach, describe, expect, it, vi } from "vitest"

const requireUser = vi.fn()
const getWorkspaceSwitcherState = vi.fn()
const createPage = vi.fn()
const createSubPage = vi.fn()
const renamePage = vi.fn()
const setPageIcon = vi.fn()
const trashPage = vi.fn()
const movePage = vi.fn()
const restorePage = vi.fn()
const deletePageForever = vi.fn()
const refresh = vi.fn()
const redirect = vi.fn()

vi.mock("@/lib/session", () => ({
  requireUser: (...args: unknown[]) => requireUser(...args),
}))

vi.mock("@/lib/workspaces", () => ({
  getWorkspaceSwitcherState: (...args: unknown[]) =>
    getWorkspaceSwitcherState(...args),
}))

vi.mock("@/lib/pages", () => ({
  createPage: (...args: unknown[]) => createPage(...args),
  createSubPage: (...args: unknown[]) => createSubPage(...args),
  renamePage: (...args: unknown[]) => renamePage(...args),
  setPageIcon: (...args: unknown[]) => setPageIcon(...args),
  trashPage: (...args: unknown[]) => trashPage(...args),
  movePage: (...args: unknown[]) => movePage(...args),
  restorePage: (...args: unknown[]) => restorePage(...args),
  deletePageForever: (...args: unknown[]) => deletePageForever(...args),
}))

vi.mock("next/cache", () => ({
  refresh: (...args: unknown[]) => refresh(...args),
}))

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => redirect(...args),
}))

import {
  createPageAction,
  createSubPageAction,
  deletePageForeverAction,
  trashPageAction,
  movePageAction,
  renamePageAction,
  restorePageAction,
  setPageIconAction,
} from "./page-actions"

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u1", name: "Ada" })
  getWorkspaceSwitcherState.mockReset().mockResolvedValue({
    workspaces: [{ id: "w1", name: "Ada's workspace", role: "OWNER" }],
    activeWorkspaceId: "w1",
  })
  createPage.mockReset()
  createSubPage.mockReset()
  renamePage.mockReset()
  setPageIcon.mockReset()
  trashPage.mockReset()
  movePage.mockReset()
  restorePage.mockReset()
  deletePageForever.mockReset()
  refresh.mockReset()
  redirect.mockReset()
})

describe("createPageAction", () => {
  it("creates a page in the active workspace and opens it", async () => {
    createPage.mockResolvedValue({ id: "p1" })

    await createPageAction()

    expect(createPage).toHaveBeenCalledWith("u1", "w1")
    expect(redirect).toHaveBeenCalledWith("/app/p/p1")
  })

  it("refreshes so the sidebar page tree lists the new page", async () => {
    createPage.mockResolvedValue({ id: "p1" })

    await createPageAction()

    expect(refresh).toHaveBeenCalledOnce()
  })

  it("fails when the user has no workspace", async () => {
    getWorkspaceSwitcherState.mockResolvedValue({
      workspaces: [],
      activeWorkspaceId: null,
    })

    await expect(createPageAction()).rejects.toThrow("Workspace not found")
    expect(createPage).not.toHaveBeenCalled()
  })

  it("fails when the page could not be created", async () => {
    createPage.mockResolvedValue(null)
    await expect(createPageAction()).rejects.toThrow("Workspace not found")
    expect(redirect).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))
    await expect(createPageAction()).rejects.toThrow("NEXT_REDIRECT")
    expect(createPage).not.toHaveBeenCalled()
  })
})

describe("createSubPageAction", () => {
  it("creates a sub-page under the parent, refreshes and opens it", async () => {
    createSubPage.mockResolvedValue({ id: "child" })

    await createSubPageAction("parent")

    expect(createSubPage).toHaveBeenCalledWith("u1", "parent")
    expect(refresh).toHaveBeenCalledOnce()
    expect(redirect).toHaveBeenCalledWith("/app/p/child")
  })

  it("rejects a parent the user cannot see", async () => {
    createSubPage.mockResolvedValue(null)
    await expect(createSubPageAction("parent")).rejects.toThrow(
      "Page not found"
    )
    expect(refresh).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(createSubPageAction({} as unknown as string)).rejects.toThrow(
      "Page not found"
    )
    expect(createSubPage).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))
    await expect(createSubPageAction("parent")).rejects.toThrow("NEXT_REDIRECT")
    expect(createSubPage).not.toHaveBeenCalled()
  })
})

describe("renamePageAction", () => {
  it("saves the trimmed title and refreshes", async () => {
    renamePage.mockResolvedValue(true)

    await expect(renamePageAction("p1", "  Plans ")).resolves.toEqual({})
    expect(renamePage).toHaveBeenCalledWith("u1", "p1", "Plans")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("returns a validation error for an over-long title", async () => {
    await expect(renamePageAction("p1", "x".repeat(201))).resolves.toEqual({
      error: "Use 200 characters or fewer.",
    })
    expect(renamePage).not.toHaveBeenCalled()
  })

  it("rejects a page the user cannot see", async () => {
    renamePage.mockResolvedValue(false)
    await expect(renamePageAction("p1", "x")).rejects.toThrow("Page not found")
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(renamePageAction(1 as unknown as string, "x")).rejects.toThrow(
      "Page not found"
    )
    expect(renamePage).not.toHaveBeenCalled()
  })
})

describe("setPageIconAction", () => {
  it("saves the icon and refreshes", async () => {
    setPageIcon.mockResolvedValue(true)

    await expect(setPageIconAction("p1", "🚀")).resolves.toEqual({})
    expect(setPageIcon).toHaveBeenCalledWith("u1", "p1", "🚀")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("removes the icon when given null", async () => {
    setPageIcon.mockResolvedValue(true)

    await expect(setPageIconAction("p1", null)).resolves.toEqual({})
    expect(setPageIcon).toHaveBeenCalledWith("u1", "p1", null)
  })

  it("returns a validation error for text that isn't one emoji", async () => {
    await expect(setPageIconAction("p1", "abc")).resolves.toEqual({
      error: "Choose a single emoji.",
    })
    expect(setPageIcon).not.toHaveBeenCalled()
  })

  it("rejects a page the user cannot see", async () => {
    setPageIcon.mockResolvedValue(false)
    await expect(setPageIconAction("p1", "🚀")).rejects.toThrow(
      "Page not found"
    )
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(
      setPageIconAction(1 as unknown as string, "🚀")
    ).rejects.toThrow("Page not found")
    expect(setPageIcon).not.toHaveBeenCalled()
  })
})

describe("movePageAction", () => {
  it("moves the page under a new parent and refreshes", async () => {
    movePage.mockResolvedValue("moved")

    await expect(movePageAction("p1", "p2")).resolves.toEqual({})
    expect(movePage).toHaveBeenCalledWith("u1", "p1", "p2")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("moves the page to the top level when the parent is null", async () => {
    movePage.mockResolvedValue("moved")

    await expect(movePageAction("p1", null)).resolves.toEqual({})
    expect(movePage).toHaveBeenCalledWith("u1", "p1", null)
  })

  it("returns an error for a parent the page can't move under", async () => {
    movePage.mockResolvedValue("invalid-parent")

    await expect(movePageAction("p1", "p1")).resolves.toEqual({
      error: "The page can't be moved there.",
    })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a page the user cannot see", async () => {
    movePage.mockResolvedValue("not-found")
    await expect(movePageAction("p1", "p2")).rejects.toThrow("Page not found")
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects malformed ids without touching the database", async () => {
    await expect(movePageAction(1 as unknown as string, "p2")).rejects.toThrow(
      "Page not found"
    )
    await expect(movePageAction("p1", 5 as unknown as string)).rejects.toThrow(
      "Page not found"
    )
    await expect(movePageAction("p1", "")).rejects.toThrow("Page not found")
    expect(movePage).not.toHaveBeenCalled()
  })
})

describe("trashPageAction", () => {
  it("moves the page to trash and returns to the dashboard", async () => {
    trashPage.mockResolvedValue(true)

    await trashPageAction("p1")

    expect(trashPage).toHaveBeenCalledWith("u1", "p1")
    expect(redirect).toHaveBeenCalledWith("/app")
  })

  it("refreshes so the sidebar page tree drops the page", async () => {
    trashPage.mockResolvedValue(true)

    await trashPageAction("p1")

    expect(refresh).toHaveBeenCalledOnce()
  })

  it("rejects a page the user cannot see", async () => {
    trashPage.mockResolvedValue(false)
    await expect(trashPageAction("p1")).rejects.toThrow("Page not found")
    expect(redirect).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(trashPageAction(null as unknown as string)).rejects.toThrow(
      "Page not found"
    )
    expect(trashPage).not.toHaveBeenCalled()
  })
})

describe("restorePageAction", () => {
  it("restores the page and refreshes so the sidebar lists it again", async () => {
    restorePage.mockResolvedValue(true)

    await expect(restorePageAction("p1")).resolves.toBeUndefined()
    expect(restorePage).toHaveBeenCalledWith("u1", "p1")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("rejects a page that isn't in the user's trash", async () => {
    restorePage.mockResolvedValue(false)
    await expect(restorePageAction("p1")).rejects.toThrow("Page not found")
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(
      restorePageAction(undefined as unknown as string)
    ).rejects.toThrow("Page not found")
    expect(restorePage).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))
    await expect(restorePageAction("p1")).rejects.toThrow("NEXT_REDIRECT")
    expect(restorePage).not.toHaveBeenCalled()
  })
})

describe("deletePageForeverAction", () => {
  it("deletes the page and refreshes the trash", async () => {
    deletePageForever.mockResolvedValue(true)

    await expect(deletePageForeverAction("p1")).resolves.toBeUndefined()
    expect(deletePageForever).toHaveBeenCalledWith("u1", "p1")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("rejects a page that isn't in the user's trash", async () => {
    deletePageForever.mockResolvedValue(false)
    await expect(deletePageForeverAction("p1")).rejects.toThrow(
      "Page not found"
    )
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(
      deletePageForeverAction(["p1"] as unknown as string)
    ).rejects.toThrow("Page not found")
    expect(deletePageForever).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))
    await expect(deletePageForeverAction("p1")).rejects.toThrow("NEXT_REDIRECT")
    expect(deletePageForever).not.toHaveBeenCalled()
  })
})
