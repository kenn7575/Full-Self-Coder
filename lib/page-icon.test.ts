import { describe, expect, it } from "vitest"

import { PAGE_ICON_CHOICES, parsePageIcon } from "./page-icon"

const invalid = { error: "Choose a single emoji." }

describe("parsePageIcon", () => {
  it("accepts a single emoji", () => {
    expect(parsePageIcon("🚀")).toEqual({ icon: "🚀" })
  })

  it("accepts multi-code-point emoji as one icon", () => {
    expect(parsePageIcon("👩‍💻")).toEqual({ icon: "👩‍💻" })
    expect(parsePageIcon("🇩🇰")).toEqual({ icon: "🇩🇰" })
    expect(parsePageIcon("👍🏽")).toEqual({ icon: "👍🏽" })
    expect(parsePageIcon("❤️")).toEqual({ icon: "❤️" })
  })

  it("trims surrounding whitespace", () => {
    expect(parsePageIcon(" 📝 ")).toEqual({ icon: "📝" })
  })

  it("treats null and empty as no icon", () => {
    expect(parsePageIcon(null)).toEqual({ icon: null })
    expect(parsePageIcon("")).toEqual({ icon: null })
    expect(parsePageIcon("  ")).toEqual({ icon: null })
  })

  it("rejects text that isn't an emoji", () => {
    expect(parsePageIcon("a")).toEqual(invalid)
    expect(parsePageIcon("1")).toEqual(invalid)
    expect(parsePageIcon("#")).toEqual(invalid)
    expect(parsePageIcon("<script>")).toEqual(invalid)
  })

  it("rejects more than one emoji", () => {
    expect(parsePageIcon("🚀🚀")).toEqual(invalid)
    expect(parsePageIcon("🚀a")).toEqual(invalid)
  })

  it("rejects non-strings", () => {
    expect(parsePageIcon(42)).toEqual(invalid)
    expect(parsePageIcon(undefined)).toEqual(invalid)
  })

  it("rejects overlong input", () => {
    expect(parsePageIcon("👍".repeat(50))).toEqual(invalid)
  })
})

describe("PAGE_ICON_CHOICES", () => {
  it("offers only valid, distinct, labelled icons", () => {
    expect(PAGE_ICON_CHOICES.length).toBeGreaterThan(20)
    expect(new Set(PAGE_ICON_CHOICES.map((c) => c.emoji)).size).toBe(
      PAGE_ICON_CHOICES.length
    )
    for (const { emoji, label } of PAGE_ICON_CHOICES) {
      expect(parsePageIcon(emoji)).toEqual({ icon: emoji })
      expect(label.trim()).not.toBe("")
    }
  })
})
