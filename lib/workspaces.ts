import "server-only"

import * as Sentry from "@sentry/nextjs"

import type { WorkspaceRole } from "@/lib/generated/prisma/client"
import { prisma } from "@/lib/prisma"

export type WorkspaceSummary = {
  id: string
  name: string
  role: WorkspaceRole
}

/** "Ada Lovelace" -> "Ada's workspace". */
export function personalWorkspaceName(userName: string) {
  const firstName = userName.trim().split(/\s+/)[0]
  return firstName ? `${firstName}'s workspace` : "My workspace"
}

/**
 * Returns the user's personal workspace, creating it (with the user as
 * owner) if it doesn't exist yet. Safe to call repeatedly and concurrently:
 * `personalOwnerId` is unique, so a losing concurrent create is resolved by
 * reading the winner's row.
 */
export async function ensurePersonalWorkspace(user: {
  id: string
  name: string
}) {
  try {
    return await prisma.workspace.upsert({
      where: { personalOwnerId: user.id },
      update: {},
      create: {
        name: personalWorkspaceName(user.name),
        personalOwnerId: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    const existing = await prisma.workspace.findUnique({
      where: { personalOwnerId: user.id },
    })
    if (!existing) throw error
    return existing
  }
}

/**
 * better-auth `user.create.after` hook. The user row already exists, so a
 * failure here must not fail sign-up: it is reported, and the dashboard
 * creates the workspace lazily via `ensurePersonalWorkspace`.
 */
export async function createPersonalWorkspaceOnSignUp(user: {
  id: string
  name: string
}) {
  try {
    await ensurePersonalWorkspace(user)
  } catch (error) {
    Sentry.captureException(error)
  }
}

/** Workspaces the user belongs to, oldest membership first. */
export async function listWorkspacesForUser(
  userId: string
): Promise<WorkspaceSummary[]> {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  })
  return memberships.map(({ role, workspace }) => ({
    id: workspace.id,
    name: workspace.name,
    role,
  }))
}

export const WORKSPACE_NAME_MAX_LENGTH = 64

/** Validates a user-entered workspace name (e.g. from a form field). */
export function parseWorkspaceName(
  raw: unknown
): { name: string } | { error: string } {
  const name = typeof raw === "string" ? raw.trim() : ""
  if (!name) return { error: "Enter a workspace name." }
  if (name.length > WORKSPACE_NAME_MAX_LENGTH) {
    return { error: `Use ${WORKSPACE_NAME_MAX_LENGTH} characters or fewer.` }
  }
  return { name }
}

/**
 * The user's active workspace: the most recently opened one, or the first
 * (oldest membership, i.e. the personal workspace) if none was ever opened.
 */
export function pickActiveWorkspaceId(
  memberships: { id: string; lastOpenedAt: Date | null }[]
): string | null {
  let active: { id: string; lastOpenedAt: Date | null } | null = null
  for (const m of memberships) {
    if (!m.lastOpenedAt) continue
    if (!active?.lastOpenedAt || m.lastOpenedAt > active.lastOpenedAt) {
      active = m
    }
  }
  return active?.id ?? memberships[0]?.id ?? null
}

export type WorkspaceSwitcherState = {
  workspaces: WorkspaceSummary[]
  activeWorkspaceId: string | null
}

/** The user's workspaces (oldest membership first) and the active one. */
export async function getWorkspaceSwitcherState(
  userId: string
): Promise<WorkspaceSwitcherState> {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  })
  return {
    workspaces: memberships.map(({ role, workspace }) => ({
      id: workspace.id,
      name: workspace.name,
      role,
    })),
    activeWorkspaceId: pickActiveWorkspaceId(
      memberships.map((m) => ({
        id: m.workspace.id,
        lastOpenedAt: m.lastOpenedAt,
      }))
    ),
  }
}

/**
 * Makes `workspaceId` the user's active workspace. Scoped to the user's own
 * membership, so it returns false (and changes nothing) for a workspace the
 * user does not belong to.
 */
export async function switchWorkspace(
  userId: string,
  workspaceId: string,
  now = new Date()
): Promise<boolean> {
  const { count } = await prisma.workspaceMember.updateMany({
    where: { userId, workspaceId },
    data: { lastOpenedAt: now },
  })
  return count > 0
}

/** Creates a workspace owned by the user and makes it their active one. */
export async function createWorkspace(
  userId: string,
  name: string,
  now = new Date()
) {
  return prisma.workspace.create({
    data: {
      name,
      members: {
        create: { userId, role: "OWNER", lastOpenedAt: now },
      },
    },
  })
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  )
}
