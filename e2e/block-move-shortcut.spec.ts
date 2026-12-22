import { expect, type Page, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

/** Opens a new page and types `lines` into it, one block each. */
async function newPageWith(page: Page, lines: string[]) {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await page.getByRole("button", { name: "Start writing" }).click()
  const focused = page.locator("textarea:focus")
  for (const [i, line] of lines.entries()) {
    if (i > 0) await page.keyboard.press("Enter")
    // Wait for the new, empty block to take focus before typing.
    await expect(focused).toHaveValue("")
    await page.keyboard.type(line)
  }
  const content = page.getByRole("region", { name: "Page content" })
  await expect(content).toHaveAttribute("aria-busy", "false")
  return content
}

test("Ctrl+Shift+Up and Down move the focused block", async ({ page }) => {
  const content = await newPageWith(page, ["First", "Second", "Third"])
  const text = content.getByRole("textbox", { name: "Text block" })
  await expect(text).toHaveCount(3)

  // The caret is in Third. Two steps up puts it at the top.
  await page.keyboard.press("ControlOrMeta+Shift+ArrowUp")
  await expect(text.nth(1)).toHaveValue("Third")
  await page.keyboard.press("ControlOrMeta+Shift+ArrowUp")
  await expect(text.nth(0)).toHaveValue("Third")
  await expect(text.nth(1)).toHaveValue("First")
  await expect(text.nth(2)).toHaveValue("Second")
  // Focus and caret stay with the moved block.
  await expect(text.nth(0)).toBeFocused()

  // Already at the top: nothing moves, and the text isn't selected.
  await page.keyboard.press("ControlOrMeta+Shift+ArrowUp")
  await expect(text.nth(0)).toHaveValue("Third")
  await page.keyboard.type("!")
  await expect(text.nth(0)).toHaveValue("Third!")

  // One step down.
  await page.keyboard.press("ControlOrMeta+Shift+ArrowDown")
  await expect(text.nth(0)).toHaveValue("First")
  await expect(text.nth(1)).toHaveValue("Third!")
  await expect(text.nth(1)).toBeFocused()

  // Leaving the block saves its text; the new order persists on reload.
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(text).toHaveCount(3)
  await expect(text.nth(0)).toHaveValue("First")
  await expect(text.nth(1)).toHaveValue("Third!")
  await expect(text.nth(2)).toHaveValue("Second")
})

test("a block steps over a whole toggle, and nested blocks stay inside", async ({
  page,
}) => {
  // "> " makes a toggle, and Enter in an open toggle writes inside it.
  const content = await newPageWith(page, ["Above", "> Toggle", "Inside"])
  const group = content.getByRole("group", { name: "Inside toggle" })
  const inside = group.getByRole("textbox", { name: "Text block" })
  await expect(inside).toHaveValue("Inside")
  const all = content.getByRole("textbox")

  // The nested block is the toggle's only child: it can't step out.
  await page.keyboard.press("ControlOrMeta+Shift+ArrowUp")
  await expect(inside).toHaveValue("Inside")
  await expect(inside).toBeFocused()

  // "Above" steps down past the toggle and everything inside it.
  await all.nth(0).focus()
  await page.keyboard.press("ControlOrMeta+Shift+ArrowDown")
  await expect(all.nth(0)).toHaveValue("Toggle")
  await expect(all.nth(1)).toHaveValue("Inside")
  await expect(all.nth(2)).toHaveValue("Above")
  await expect(inside).toHaveValue("Inside")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(all.nth(0)).toHaveValue("Toggle")
  await expect(inside).toHaveValue("Inside")
  await expect(all.nth(2)).toHaveValue("Above")
})
