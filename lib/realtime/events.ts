import "server-only"

import { getFirebaseAdmin } from "@/lib/firebase-admin"

export type RealtimeEvent = {
  type: string
  entityType: string
  entityId: string
  workspaceId: string
  actorId: string
}

const TTL_MS = 24 * 60 * 60 * 1000
const BATCH_LIMIT = 500

export function buildEventDoc(e: RealtimeEvent, now: Date) {
  return { ...e, at: now, expireAt: new Date(now.getTime() + TTL_MS) }
}

/** Writes one id-only event per unique user to users/{uid}/events/{auto}. */
export async function publishEvents(
  userIds: string[],
  e: RealtimeEvent
): Promise<void> {
  const unique = [...new Set(userIds)]
  if (unique.length === 0) return

  const { firestore } = getFirebaseAdmin()
  const data = buildEventDoc(e, new Date())

  for (let i = 0; i < unique.length; i += BATCH_LIMIT) {
    const batch = firestore.batch()
    for (const uid of unique.slice(i, i + BATCH_LIMIT)) {
      batch.set(firestore.collection(`users/${uid}/events`).doc(), data)
    }
    await batch.commit()
  }
}
