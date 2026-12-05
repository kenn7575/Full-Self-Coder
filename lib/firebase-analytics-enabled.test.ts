import { describe, expect, it } from "vitest"
import { shouldEnableAnalytics } from "./firebase-analytics-enabled"

const CONFIG = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "key",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:2:web:3",
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: "G-ABC123",
}

describe("shouldEnableAnalytics", () => {
  it("is on for Vercel production with full web config", () => {
    expect(shouldEnableAnalytics({ VERCEL_ENV: "production", ...CONFIG })).toBe(
      true
    )
  })

  it("is off without a measurement id, api key or app id", () => {
    for (const key of Object.keys(CONFIG)) {
      expect(
        shouldEnableAnalytics({ VERCEL_ENV: "production", ...CONFIG, [key]: "" })
      ).toBe(false)
    }
  })

  it("is off for Vercel previews", () => {
    expect(shouldEnableAnalytics({ VERCEL_ENV: "preview", ...CONFIG })).toBe(
      false
    )
  })

  it("is off locally and with the emulators", () => {
    expect(shouldEnableAnalytics({ NODE_ENV: "production", ...CONFIG })).toBe(
      false
    )
    expect(
      shouldEnableAnalytics({
        VERCEL_ENV: "production",
        NEXT_PUBLIC_FIREBASE_EMULATORS: "true",
        ...CONFIG,
      })
    ).toBe(false)
    expect(shouldEnableAnalytics({})).toBe(false)
  })
})
