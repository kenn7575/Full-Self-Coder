import { expect, type Locator, type Page, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

/** Drags a block by its handle onto the top or bottom edge of `target`. */
async function dragBlock(
  block: Locator,
  target: Locator,
  edge: "top" | "bottom"
) {
  await block.hover()
  const handle = block
    .locator("xpath=ancestor::*[@data-block-row][1]")
    .getByTitle("Drag to move")
  const box = (await target.boundingBox())!
  await handle.dragTo(target, {
    targetPosition: {
      x: box.width / 2,
      y: edge === "top" ? 2 : box.height - 2,
    },
  })
}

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
  await page.getByRole("textbox", { name: "Page title" }).focus()
  const content = page.getByRole("region", { name: "Page content" })
  await expect(content).toHaveAttribute("aria-busy", "false")
  return content
}

test("dragging a block by its handle reorders the page", async ({ page }) => {
  const content = await newPageWith(page, ["First", "Second", "Third"])
  const text = content.getByRole("textbox", { name: "Text block" })
  await expect(text).toHaveCount(3)

  // Third dropped on the top half of First goes above it.
  await dragBlock(text.nth(2), text.nth(0), "top")
  await expect(text.nth(0)).toHaveValue("Third")
  await expect(text.nth(1)).toHaveValue("First")
  await expect(text.nth(2)).toHaveValue("Second")
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Third dropped on the bottom half of Second goes below it.
  await dragBlock(text.nth(0), text.nth(2), "bottom")
  await expect(text.nth(0)).toHaveValue("First")
  await expect(text.nth(1)).toHaveValue("Second")
  await expect(text.nth(2)).toHaveValue("Third")
  await dragBlock(text.nth(0), text.nth(1), "bottom")
  await expect(text.nth(0)).toHaveValue("Second")
  await expect(text.nth(1)).toHaveValue("First")
  await expect(content).toHaveAttribute("aria-busy", "false")

  // The new order persists across a reload.
  await page.reload()
  await expect(text).toHaveCount(3)
  await expect(text.nth(0)).toHaveValue("Second")
  await expect(text.nth(1)).toHaveValue("First")
  await expect(text.nth(2)).toHaveValue("Third")
})

test("a block dragged next to a toggle's child moves inside the toggle", async ({
  page,
}) => {
  // "> " makes a toggle, and Enter in an open toggle writes inside it.
  const content = await newPageWith(page, ["Outside", "> Toggle", "Inside"])

  const group = content.getByRole("group", { name: "Inside toggle" })
  const inside = group.getByRole("textbox", { name: "Text block" })
  await expect(inside).toHaveCount(1)
  const outside = content.getByRole("textbox", { name: "Text block" }).first()
  await expect(outside).toHaveValue("Outside")

  await dragBlock(outside, inside.first(), "bottom")
  await expect(inside).toHaveCount(2)
  await expect(inside.nth(0)).toHaveValue("Inside")
  await expect(inside.nth(1)).toHaveValue("Outside")
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(inside).toHaveCount(2)
  await expect(inside.nth(1)).toHaveValue("Outside")
})
