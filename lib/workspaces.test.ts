import { beforeEach, describe, expect, it, vi } from "vitest"

const upsert = vi.fn()
const findUnique = vi.fn()
const findMany = vi.fn()
const updateMany = vi.fn()
const create = vi.fn()
const captureException = vi.fn()

vi.mock("@sentry/nextjs", () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workspace: {
      upsert: (...args: unknown[]) => upsert(...args),
      findUnique: (...args: unknown[]) => findUnique(...args),
      create: (...args: unknown[]) => create(...args),
    },
    workspaceMember: {
      findMany: (...args: unknown[]) => findMany(...args),
      updateMany: (...args: unknown[]) => updateMany(...args),
    },
  },
}))

import {
  createPersonalWorkspaceOnSignUp,
  createWorkspace,
  ensurePersonalWorkspace,
  getWorkspaceSwitcherState,
  listWorkspacesForUser,
  parseWorkspaceName,
  personalWorkspaceName,
  pickActiveWorkspaceId,
  switchWorkspace,
} from "./workspaces"

beforeEach(() => {
  upsert.mockReset()
  findUnique.mockReset()
  findMany.mockReset()
  updateMany.mockReset()
  create.mockReset()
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

describe("parseWorkspaceName", () => {
  it("trims and accepts a normal name", () => {
    expect(parseWorkspaceName("  Team space ")).toEqual({ name: "Team space" })
  })

  it("rejects a blank name", () => {
    expect(parseWorkspaceName("   ")).toEqual({
      error: "Enter a workspace name.",
    })
  })

  it("rejects a non-string value", () => {
    expect(parseWorkspaceName(null)).toEqual({
      error: "Enter a workspace name.",
    })
  })

  it("rejects a name over 64 characters", () => {
    expect(parseWorkspaceName("x".repeat(65))).toEqual({
      error: "Use 64 characters or fewer.",
    })
    expect(parseWorkspaceName("x".repeat(64))).toEqual({
      name: "x".repeat(64),
    })
  })
})

describe("pickActiveWorkspaceId", () => {
  it("returns null when there are no workspaces", () => {
    expect(pickActiveWorkspaceId([])).toBeNull()
  })

  it("falls back to the first workspace when none was opened", () => {
    expect(
      pickActiveWorkspaceId([
        { id: "w1", lastOpenedAt: null },
        { id: "w2", lastOpenedAt: null },
      ])
    ).toBe("w1")
  })

  it("picks the most recently opened workspace", () => {
    expect(
      pickActiveWorkspaceId([
        { id: "w1", lastOpenedAt: new Date("2026-12-01") },
        { id: "w2", lastOpenedAt: null },
        { id: "w3", lastOpenedAt: new Date("2026-12-03") },
        { id: "w4", lastOpenedAt: new Date("2026-12-02") },
      ])
    ).toBe("w3")
  })
})

describe("getWorkspaceSwitcherState", () => {
  it("returns the workspaces and the active one", async () => {
    findMany.mockResolvedValue([
      {
        role: "OWNER",
        lastOpenedAt: null,
        workspace: { id: "w1", name: "Ada's workspace" },
      },
      {
        role: "MEMBER",
        lastOpenedAt: new Date("2026-12-03"),
        workspace: { id: "w2", name: "Team" },
      },
    ])

    await expect(getWorkspaceSwitcherState("u1")).resolves.toEqual({
      workspaces: [
        { id: "w1", name: "Ada's workspace", role: "OWNER" },
        { id: "w2", name: "Team", role: "MEMBER" },
      ],
      activeWorkspaceId: "w2",
    })
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    })
  })
})

describe("switchWorkspace", () => {
  it("marks the membership as opened and reports success", async () => {
    updateMany.mockResolvedValue({ count: 1 })
    const now = new Date("2026-12-04T10:00:00Z")

    await expect(switchWorkspace("u1", "w2", now)).resolves.toBe(true)
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", workspaceId: "w2" },
      data: { lastOpenedAt: now },
    })
  })

  it("returns false when the user is not a member", async () => {
    updateMany.mockResolvedValue({ count: 0 })
    await expect(switchWorkspace("u1", "other")).resolves.toBe(false)
  })
})

describe("createWorkspace", () => {
  it("creates a workspace owned by the user and makes it active", async () => {
    const ws = { id: "w9", name: "Team" }
    create.mockResolvedValue(ws)
    const now = new Date("2026-12-04T10:00:00Z")

    await expect(createWorkspace("u1", "Team", now)).resolves.toBe(ws)
    expect(create).toHaveBeenCalledWith({
      data: {
        name: "Team",
        members: {
          create: { userId: "u1", role: "OWNER", lastOpenedAt: now },
        },
      },
    })
  })
})
