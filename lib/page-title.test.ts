import { describe, expect, it } from "vitest"

import {
  displayPageTitle,
  PAGE_TITLE_MAX_LENGTH,
  parsePageTitle,
} from "./page-title"

describe("displayPageTitle", () => {
  it("shows the title", () => {
    expect(displayPageTitle("Roadmap")).toBe("Roadmap")
  })

  it("shows Untitled for an empty title", () => {
    expect(displayPageTitle("")).toBe("Untitled")
    expect(displayPageTitle("   ")).toBe("Untitled")
  })
})

describe("parsePageTitle", () => {
  it("trims the title", () => {
    expect(parsePageTitle("  Meeting notes ")).toEqual({
      title: "Meeting notes",
    })
  })

  it("accepts an empty title (untitled page)", () => {
    expect(parsePageTitle("   ")).toEqual({ title: "" })
  })

  it("rejects a non-string value", () => {
    expect(parsePageTitle(42)).toEqual({ error: "Invalid page title." })
  })

  it("rejects a title over the max length", () => {
    expect(parsePageTitle("x".repeat(PAGE_TITLE_MAX_LENGTH + 1))).toEqual({
      error: `Use ${PAGE_TITLE_MAX_LENGTH} characters or fewer.`,
    })
    expect(parsePageTitle("x".repeat(PAGE_TITLE_MAX_LENGTH))).toEqual({
      title: "x".repeat(PAGE_TITLE_MAX_LENGTH),
    })
  })
})
