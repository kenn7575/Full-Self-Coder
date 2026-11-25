import { describe, expect, it } from "vitest"

import { isTestAuthEnabled } from "@/lib/test-auth"

describe("isTestAuthEnabled", () => {
  it("is disabled by default", () => {
    expect(isTestAuthEnabled({})).toBe(false)
  })

  it("is enabled when flag set off-Vercel", () => {
    expect(isTestAuthEnabled({ E2E_AUTH_ENABLED: "true" })).toBe(true)
  })

  it("is disabled on Vercel even when flag set", () => {
    expect(isTestAuthEnabled({ E2E_AUTH_ENABLED: "true", VERCEL: "1" })).toBe(
      false
    )
  })
})
