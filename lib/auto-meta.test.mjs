import { describe, expect, it } from "vitest"
import { formatAutoMeta, parseAutoMeta } from "./auto-meta.mjs"

describe("auto-meta", () => {
  it("parses meta from body", () => {
    const body = 'x\n<!-- auto-meta: {"trigger":"fix","issue":3} -->'
    expect(parseAutoMeta(body)).toEqual({ trigger: "fix", issue: 3 })
  })

  it("returns null when absent", () => {
    expect(parseAutoMeta("just text")).toBeNull()
    expect(parseAutoMeta(null)).toBeNull()
    expect(parseAutoMeta(undefined)).toBeNull()
  })

  it("returns null for malformed json", () => {
    expect(parseAutoMeta("<!-- auto-meta: {oops -->")).toBeNull()
  })

  it("returns null for non-object json", () => {
    expect(parseAutoMeta("<!-- auto-meta: [1,2] -->")).toBeNull()
    expect(parseAutoMeta("<!-- auto-meta: null -->")).toBeNull()
    expect(parseAutoMeta("<!-- auto-meta: 5 -->")).toBeNull()
  })

  it("uses the last marker when several exist", () => {
    const body = `${formatAutoMeta({ round: 1 })}\ntext\n${formatAutoMeta({ round: 2 })}`
    expect(parseAutoMeta(body)).toEqual({ round: 2 })
  })

  it("tolerates whitespace inside the comment", () => {
    expect(parseAutoMeta('<!--   auto-meta:   {"a":1}   -->')).toEqual({ a: 1 })
  })

  it("round-trips format to parse", () => {
    const meta = { trigger: "sentry", source: "abc", round: 2 }
    expect(formatAutoMeta(meta)).toBe(
      `<!-- auto-meta: ${JSON.stringify(meta)} -->`
    )
    expect(parseAutoMeta(`body\n${formatAutoMeta(meta)}`)).toEqual(meta)
  })
})
