import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("write, split and delete plain text blocks on a page", async ({
  page,
}) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  const blocks = page.getByRole("textbox", { name: "Text block" })

  // A new page has no blocks; Enter in the title starts writing.
  await expect(blocks).toHaveCount(0)
  const title = page.getByRole("textbox", { name: "Page title" })
  await title.fill(`Blocks ${Date.now()}`)
  await title.press("Enter")
  await expect(blocks).toHaveCount(1)
  await expect(blocks.first()).toBeFocused()

  // Type, then Enter adds a block below and moves focus into it.
  await page.keyboard.type("First line")
  await page.keyboard.press("Enter")
  await expect(blocks).toHaveCount(2)
  await expect(blocks.nth(1)).toBeFocused()
  await page.keyboard.type("Second line")

  // Shift+Enter keeps a line break inside the same block.
  await page.keyboard.press("Shift+Enter")
  await page.keyboard.type("still second")
  await expect(blocks).toHaveCount(2)

  // Enter in the middle of the page inserts between blocks.
  await blocks.first().click()
  await blocks.first().press("End")
  await page.keyboard.press("Enter")
  await expect(blocks).toHaveCount(3)
  await expect(blocks.nth(1)).toBeFocused()
  await page.keyboard.type("Inserted")
  // Blur saves.
  await title.focus()
  await expect(
    page.getByRole("region", { name: "Page content" })
  ).toHaveAttribute("aria-busy", "false")

  // Text and order persist across reloads.
  await page.reload()
  await expect(blocks).toHaveCount(3)
  await expect(blocks.nth(0)).toHaveValue("First line")
  await expect(blocks.nth(1)).toHaveValue("Inserted")
  await expect(blocks.nth(2)).toHaveValue("Second line\nstill second")

  // Backspace in an empty block deletes it and focuses the previous one.
  await blocks.nth(1).fill("")
  await blocks.nth(1).press("Backspace")
  await expect(blocks).toHaveCount(2)
  await expect(blocks.first()).toBeFocused()
  // Let the delete reach the server before reloading.
  await expect(
    page.getByRole("region", { name: "Page content" })
  ).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(blocks).toHaveCount(2)
  await expect(blocks.nth(0)).toHaveValue("First line")
  await expect(blocks.nth(1)).toHaveValue("Second line\nstill second")
})

test("text saves while typing, without leaving the block", async ({
  page,
}) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  await page.getByRole("button", { name: "Start writing" }).click()
  const blocks = page.getByRole("textbox", { name: "Text block" })
  await expect(blocks.first()).toBeFocused()

  // The block keeps focus; the save goes out once typing pauses.
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      (r.request().postData() ?? "").includes("Unsaved draft")
  )
  await page.keyboard.type("Unsaved draft")
  await saved
  await expect(blocks.first()).toBeFocused()

  await page.reload()
  await expect(blocks.first()).toHaveValue("Unsaved draft")
})

test("an empty page offers a button to start writing", async ({ page }) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  await page.getByRole("button", { name: "Start writing" }).click()
  const blocks = page.getByRole("textbox", { name: "Text block" })
  await expect(blocks).toHaveCount(1)
  await expect(blocks.first()).toBeFocused()
  await expect(page.getByRole("button", { name: "Start writing" })).toHaveCount(
    0
  )
})
