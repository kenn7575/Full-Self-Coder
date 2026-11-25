import { describe, expect, it } from "vitest"
import { buildCommands } from "./vercel-build.mjs"

describe("buildCommands", () => {
  it("runs migrations on production", () => {
    expect(buildCommands({ VERCEL_ENV: "production" })).toEqual([
      "npx prisma migrate deploy",
      "npx next build",
    ])
  })

  it("skips migrations on preview", () => {
    expect(buildCommands({ VERCEL_ENV: "preview" })).toEqual(["npx next build"])
  })

  it("skips migrations when VERCEL_ENV unset", () => {
    expect(buildCommands({})).toEqual(["npx next build"])
  })
})
