import { describe, expect, it } from "vitest"

import { isToggleSidebarShortcut } from "./sidebar"

const base = {
  key: "\\",
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
}

describe("isToggleSidebarShortcut", () => {
  it("matches Ctrl+\\ and Cmd+\\", () => {
    expect(isToggleSidebarShortcut({ ...base, ctrlKey: true })).toBe(true)
    expect(isToggleSidebarShortcut({ ...base, metaKey: true })).toBe(true)
  })

  it("ignores a bare backslash", () => {
    expect(isToggleSidebarShortcut(base)).toBe(false)
  })

  it("ignores other keys with the modifier", () => {
    expect(isToggleSidebarShortcut({ ...base, key: "b", ctrlKey: true })).toBe(
      false
    )
  })

  it("ignores the shortcut with Shift or Alt held", () => {
    expect(
      isToggleSidebarShortcut({ ...base, ctrlKey: true, shiftKey: true })
    ).toBe(false)
    expect(
      isToggleSidebarShortcut({ ...base, ctrlKey: true, altKey: true })
    ).toBe(false)
  })
})
