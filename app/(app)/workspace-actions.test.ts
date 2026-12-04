import { beforeEach, describe, expect, it, vi } from "vitest"

const requireUser = vi.fn()
const switchWorkspace = vi.fn()
const createWorkspace = vi.fn()
const refresh = vi.fn()
const redirect = vi.fn()

vi.mock("@/lib/session", () => ({
  requireUser: (...args: unknown[]) => requireUser(...args),
}))

vi.mock("@/lib/workspaces", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaces")>()),
  switchWorkspace: (...args: unknown[]) => switchWorkspace(...args),
  createWorkspace: (...args: unknown[]) => createWorkspace(...args),
}))

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }))

vi.mock("next/cache", () => ({
  refresh: (...args: unknown[]) => refresh(...args),
}))

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => redirect(...args),
}))

import {
  createWorkspaceAction,
  switchWorkspaceAction,
} from "./workspace-actions"

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u1", name: "Ada" })
  switchWorkspace.mockReset()
  createWorkspace.mockReset()
  refresh.mockReset()
  redirect.mockReset()
})

describe("switchWorkspaceAction", () => {
  it("switches the signed-in user's workspace and refreshes", async () => {
    switchWorkspace.mockResolvedValue(true)

    await switchWorkspaceAction("w2")

    expect(switchWorkspace).toHaveBeenCalledWith("u1", "w2")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("rejects a workspace the user is not a member of", async () => {
    switchWorkspace.mockResolvedValue(false)

    await expect(switchWorkspaceAction("other")).rejects.toThrow(
      "Workspace not found"
    )
    expect(refresh).not.toHaveBeenCalled()
  })

  it("rejects a non-string id without touching the database", async () => {
    await expect(switchWorkspaceAction(42 as unknown as string)).rejects.toThrow(
      "Workspace not found"
    )
    expect(switchWorkspace).not.toHaveBeenCalled()
  })

  it("requires a signed-in user", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"))
    await expect(switchWorkspaceAction("w2")).rejects.toThrow("NEXT_REDIRECT")
    expect(switchWorkspace).not.toHaveBeenCalled()
  })
})

describe("createWorkspaceAction", () => {
  it("creates the workspace and redirects to the dashboard", async () => {
    createWorkspace.mockResolvedValue({ id: "w9", name: "Team" })

    await createWorkspaceAction({}, form({ name: "  Team " }))

    expect(requireUser).toHaveBeenCalledWith("/app/workspaces/new")
    expect(createWorkspace).toHaveBeenCalledWith("u1", "Team")
    // The sidebar lives in the shared layout, which a redirect alone keeps.
    expect(refresh).toHaveBeenCalledOnce()
    expect(redirect).toHaveBeenCalledWith("/app")
  })

  it("returns a validation error for a blank name", async () => {
    await expect(
      createWorkspaceAction({}, form({ name: "   " }))
    ).resolves.toEqual({ error: "Enter a workspace name.", name: "   " })
    expect(createWorkspace).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })
})
