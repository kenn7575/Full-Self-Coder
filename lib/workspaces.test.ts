import { beforeEach, describe, expect, it, vi } from "vitest"

const upsert = vi.fn()
const findUnique = vi.fn()
const findMany = vi.fn()
const captureException = vi.fn()

vi.mock("@sentry/nextjs", () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workspace: {
      upsert: (...args: unknown[]) => upsert(...args),
      findUnique: (...args: unknown[]) => findUnique(...args),
    },
    workspaceMember: {
      findMany: (...args: unknown[]) => findMany(...args),
    },
  },
}))

import {
  createPersonalWorkspaceOnSignUp,
  ensurePersonalWorkspace,
  listWorkspacesForUser,
  personalWorkspaceName,
} from "./workspaces"

beforeEach(() => {
  upsert.mockReset()
  findUnique.mockReset()
  findMany.mockReset()
  captureException.mockReset()
})

describe("personalWorkspaceName", () => {
  it("uses the first name", () => {
    expect(personalWorkspaceName("Ada Lovelace")).toBe("Ada's workspace")
  })

  it("trims surrounding whitespace", () => {
    expect(personalWorkspaceName("  Grace  Hopper ")).toBe("Grace's workspace")
  })

  it("falls back when the name is blank", () => {
    expect(personalWorkspaceName("   ")).toBe("My workspace")
  })
})

describe("ensurePersonalWorkspace", () => {
  it("upserts the personal workspace with the user as owner", async () => {
    const ws = { id: "w1", name: "Ada's workspace" }
    upsert.mockResolvedValue(ws)

    await expect(
      ensurePersonalWorkspace({ id: "u1", name: "Ada Lovelace" })
    ).resolves.toBe(ws)

    expect(upsert).toHaveBeenCalledWith({
      where: { personalOwnerId: "u1" },
      update: {},
      create: {
        name: "Ada's workspace",
        personalOwnerId: "u1",
        members: { create: { userId: "u1", role: "OWNER" } },
      },
    })
  })

  it("returns the existing workspace when a concurrent create wins", async () => {
    const ws = { id: "w1", name: "Ada's workspace" }
    upsert.mockRejectedValue(
      Object.assign(new Error("Unique constraint"), { code: "P2002" })
    )
    findUnique.mockResolvedValue(ws)

    await expect(
      ensurePersonalWorkspace({ id: "u1", name: "Ada" })
    ).resolves.toBe(ws)
    expect(findUnique).toHaveBeenCalledWith({
      where: { personalOwnerId: "u1" },
    })
  })

  it("rethrows other errors", async () => {
    upsert.mockRejectedValue(new Error("db down"))
    await expect(
      ensurePersonalWorkspace({ id: "u1", name: "Ada" })
    ).rejects.toThrow("db down")
  })
})

describe("createPersonalWorkspaceOnSignUp", () => {
  it("creates the personal workspace for the new user", async () => {
    upsert.mockResolvedValue({ id: "w1" })
    await createPersonalWorkspaceOnSignUp({ id: "u1", name: "Ada" })
    expect(upsert).toHaveBeenCalledOnce()
    expect(upsert.mock.calls[0][0].where).toEqual({ personalOwnerId: "u1" })
  })

  it("reports but does not throw on failure, so sign-up still succeeds", async () => {
    upsert.mockRejectedValue(new Error("db down"))
    await expect(
      createPersonalWorkspaceOnSignUp({ id: "u1", name: "Ada" })
    ).resolves.toBeUndefined()
    expect(captureException).toHaveBeenCalledOnce()
  })
})

describe("listWorkspacesForUser", () => {
  it("returns the user's workspaces with their role, oldest first", async () => {
    findMany.mockResolvedValue([
      { role: "OWNER", workspace: { id: "w1", name: "Ada's workspace" } },
      { role: "MEMBER", workspace: { id: "w2", name: "Team" } },
    ])

    await expect(listWorkspacesForUser("u1")).resolves.toEqual([
      { id: "w1", name: "Ada's workspace", role: "OWNER" },
      { id: "w2", name: "Team", role: "MEMBER" },
    ])
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    })
  })
})
