import { beforeEach, describe, expect, it, vi } from "vitest"

const getSession = vi.fn()
const searchBlockContent = vi.fn()

vi.mock("@/lib/session", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}))

vi.mock("@/lib/block-search", () => ({
  searchBlockContent: (...args: unknown[]) => searchBlockContent(...args),
}))

import { QUICK_FIND_QUERY_MAX_LENGTH } from "@/lib/quick-find"

import { GET } from "./route"

const get = (query: string) =>
  GET(new Request(`http://localhost/api/search?${query}`))

beforeEach(() => {
  getSession.mockReset().mockResolvedValue({ user: { id: "u1" } })
  searchBlockContent.mockReset().mockResolvedValue([])
})

describe("GET /api/search", () => {
  it("returns block-text matches in the workspace for the signed-in user", async () => {
    const matches = [{ pageId: "p1", snippet: "launch plan" }]
    searchBlockContent.mockResolvedValue(matches)

    const res = await get("workspaceId=w1&q=launch%20plan")

    expect(res.status).toBe(200)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    await expect(res.json()).resolves.toEqual({ matches })
    expect(searchBlockContent).toHaveBeenCalledWith("u1", "w1", "launch plan")
  })

  it("truncates an overlong query", async () => {
    await get(`workspaceId=w1&q=${"x".repeat(500)}`)

    expect(searchBlockContent).toHaveBeenCalledWith(
      "u1",
      "w1",
      "x".repeat(QUICK_FIND_QUERY_MAX_LENGTH)
    )
  })

  it("rejects a request without a session", async () => {
    getSession.mockResolvedValue(null)

    const res = await get("workspaceId=w1&q=x")

    expect(res.status).toBe(401)
    expect(searchBlockContent).not.toHaveBeenCalled()
  })

  it("rejects a missing workspace id", async () => {
    const res = await get("q=x")

    expect(res.status).toBe(400)
    expect(searchBlockContent).not.toHaveBeenCalled()
  })

  it("treats a missing query as blank", async () => {
    await get("workspaceId=w1")

    expect(searchBlockContent).toHaveBeenCalledWith("u1", "w1", "")
  })
})
