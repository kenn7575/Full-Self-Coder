import { beforeEach, describe, expect, it, vi } from "vitest"

const requireUser = vi.fn()
const setPageFavourite = vi.fn()
const refresh = vi.fn()

vi.mock("@/lib/session", () => ({
  requireUser: (...args: unknown[]) => requireUser(...args),
}))

vi.mock("@/lib/favourites", () => ({
  setPageFavourite: (...args: unknown[]) => setPageFavourite(...args),
}))

vi.mock("next/cache", () => ({
  refresh: (...args: unknown[]) => refresh(...args),
}))

import { setPageFavouriteAction } from "./favourite-actions"

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u1", name: "Ada" })
  setPageFavourite.mockReset()
  refresh.mockReset()
})

describe("setPageFavouriteAction", () => {
  it("favourites the page and refreshes the sidebar", async () => {
    setPageFavourite.mockResolvedValue(true)

    await setPageFavouriteAction("p1", true)

    expect(setPageFavourite).toHaveBeenCalledWith("u1", "p1", true)
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("unfavourites the page", async () => {
    setPageFavourite.mockResolvedValue(true)

    await setPageFavouriteAction("p1", false)

    expect(setPageFavourite).toHaveBeenCalledWith("u1", "p1", false)
  })

  it("rejects a page the user cannot see", async () => {
    setPageFavourite.mockResolvedValue(false)

    await expect(setPageFavouriteAction("p1", true)).rejects.toThrow(
      "Page not found"
    )
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects malformed input without touching the database", async () => {
    await expect(
      setPageFavouriteAction({} as unknown as string, true)
    ).rejects.toThrow("Page not found")
    await expect(
      setPageFavouriteAction("p1", "yes" as unknown as boolean)
    ).rejects.toThrow()
    expect(setPageFavourite).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))

    await expect(setPageFavouriteAction("p1", true)).rejects.toThrow(
      "NEXT_REDIRECT"
    )
    expect(setPageFavourite).not.toHaveBeenCalled()
  })
})
