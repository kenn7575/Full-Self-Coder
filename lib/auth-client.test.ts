import { afterEach, describe, expect, it, vi } from "vitest"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe("signInWithGitHub", () => {
  it("returns an error instead of rejecting when the network request fails", async () => {
    // Safari/iOS reports a dropped fetch as `TypeError: Load failed`.
    // better-fetch captures `fetch` when the client is created, so stub it
    // before importing the module.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Load failed"))
    )
    const { signInWithGitHub } = await import("@/lib/auth-client")

    const result = await signInWithGitHub("/app")

    expect(result.data).toBeNull()
    expect(result.error?.message).toMatch(/network/i)
  })
})
