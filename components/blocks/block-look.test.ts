import { describe, expect, it } from "vitest"

import { blockLook } from "./block-look"

describe("blockLook", () => {
  it("describes a text block with the shortcut hint", () => {
    expect(blockLook("text")).toEqual({
      label: "Text block",
      placeholder:
        'Type something… (# heading, - list, [] to-do, > toggle, " quote, ! callout, ``` code, --- divider)',
      className: "",
      marker: null,
    })
  })

  it("describes a toggle", () => {
    expect(blockLook("toggle")).toEqual({
      label: "Toggle",
      placeholder: "Toggle",
      className: "",
      marker: null,
    })
  })

  it("sets a quote off with a bar on its left", () => {
    expect(blockLook("quote")).toEqual({
      label: "Quote",
      placeholder: "Quote",
      className: "rounded-none border-l-[3px] border-foreground pl-3",
      marker: null,
    })
  })

  it("boxes a callout on a tinted background behind a lightbulb", () => {
    expect(blockLook("callout")).toEqual({
      label: "Callout",
      placeholder: "Callout",
      className: "",
      marker: "💡",
      rowClassName: "rounded-md bg-muted px-2 py-1.5",
    })
  })

  it("sets code in a monospace font on a tinted box", () => {
    expect(blockLook("code")).toEqual({
      label: "Code",
      placeholder: "Code",
      className: "rounded-md bg-muted px-3 py-2 font-mono text-sm",
      marker: null,
    })
  })

  it("names a divider", () => {
    expect(blockLook("divider")).toEqual({
      label: "Divider",
      placeholder: "",
      className: "",
      marker: null,
    })
  })

  it("falls back to a text block for unknown types", () => {
    expect(blockLook("mystery").label).toBe("Text block")
  })

  it("sizes each heading level", () => {
    expect(blockLook("heading_1")).toEqual({
      label: "Heading 1",
      placeholder: "Heading 1",
      className: "mt-6 text-3xl leading-tight font-bold",
      marker: null,
    })
    expect(blockLook("heading_2")).toEqual({
      label: "Heading 2",
      placeholder: "Heading 2",
      className: "mt-4 text-2xl leading-tight font-semibold",
      marker: null,
    })
    expect(blockLook("heading_3")).toEqual({
      label: "Heading 3",
      placeholder: "Heading 3",
      className: "mt-2 text-xl leading-snug font-semibold",
      marker: null,
    })
  })

  it("gives a bulleted item a bullet marker", () => {
    expect(blockLook("bulleted_list")).toEqual({
      label: "Bulleted list item",
      placeholder: "List",
      className: "",
      marker: "•",
    })
  })

  it("numbers a numbered item in its label and marker", () => {
    expect(blockLook("numbered_list", 3)).toEqual({
      label: "Numbered list item 3",
      placeholder: "List",
      className: "",
      marker: "3.",
    })
  })

  it("labels a to-do without a text marker (it shows a checkbox)", () => {
    expect(blockLook("to_do")).toEqual({
      label: "To-do",
      placeholder: "To-do",
      className: "",
      marker: null,
    })
  })
})
