import { describe, expect, it } from "vitest"
import { shouldEnableSentry } from "./sentry-enabled"

const DSN = "https://key@o1.ingest.sentry.io/1"

describe("shouldEnableSentry", () => {
  it("is on for Vercel production with a DSN", () => {
    expect(
      shouldEnableSentry({ VERCEL_ENV: "production", NEXT_PUBLIC_SENTRY_DSN: DSN })
    ).toBe(true)
  })

  it("is off for Vercel production without a DSN", () => {
    expect(shouldEnableSentry({ VERCEL_ENV: "production" })).toBe(false)
    expect(
      shouldEnableSentry({ VERCEL_ENV: "production", NEXT_PUBLIC_SENTRY_DSN: "" })
    ).toBe(false)
  })

  it("is off for Vercel previews", () => {
    expect(
      shouldEnableSentry({ VERCEL_ENV: "preview", NEXT_PUBLIC_SENTRY_DSN: DSN })
    ).toBe(false)
  })

  it("is off locally, even for a production build", () => {
    expect(
      shouldEnableSentry({ NODE_ENV: "production", NEXT_PUBLIC_SENTRY_DSN: DSN })
    ).toBe(false)
    expect(shouldEnableSentry({})).toBe(false)
  })
})
