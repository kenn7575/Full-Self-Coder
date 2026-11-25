import { beforeEach, describe, expect, it, vi } from "vitest"

const sets: string[] = []
const commit = vi.fn(async () => {})
const batchFn = vi.fn(() => ({
  set: (ref: { path: string }) => {
    sets.push(ref.path)
  },
  commit,
}))
let autoId = 0

vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdmin: () => ({
    firestore: {
      batch: batchFn,
      collection: (path: string) => ({
        path,
        doc: () => ({ path: `${path}/auto${++autoId}` }),
      }),
    },
  }),
}))

import { buildEventDoc, publishEvents, type RealtimeEvent } from "./events"

const event: RealtimeEvent = {
  type: "page.updated",
  entityType: "page",
  entityId: "p1",
  workspaceId: "w1",
  actorId: "u9",
}

beforeEach(() => {
  sets.length = 0
  autoId = 0
  commit.mockClear()
  batchFn.mockClear()
})

describe("buildEventDoc", () => {
  it("sets expireAt 24h after now", () => {
    const now = new Date("2026-01-01T00:00:00Z")
    const doc = buildEventDoc(event, now)
    expect(doc.at).toEqual(now)
    expect(doc.expireAt).toEqual(new Date("2026-01-02T00:00:00Z"))
    expect(doc.entityId).toBe("p1")
  })
})

describe("publishEvents", () => {
  it("writes one doc per unique user", async () => {
    await publishEvents(["u1", "u2", "u1"], event)
    expect(sets).toHaveLength(2)
    expect(sets[0]).toMatch(/^users\/u1\/events\//)
    expect(sets[1]).toMatch(/^users\/u2\/events\//)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it("is a no-op for an empty list", async () => {
    await publishEvents([], event)
    expect(batchFn).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
  })

  it("chunks at 500 writes per batch", async () => {
    const ids = Array.from({ length: 501 }, (_, i) => `u${i}`)
    await publishEvents(ids, event)
    expect(commit).toHaveBeenCalledTimes(2)
    expect(sets).toHaveLength(501)
  })
})
