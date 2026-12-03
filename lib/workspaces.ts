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

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  )
}
