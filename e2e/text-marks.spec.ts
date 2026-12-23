import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("Ctrl/Cmd+B, I and E format selected text, shown once the block is left", async ({
  page,
}) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await page.getByRole("button", { name: "Start writing" }).click()
  const content = page.getByRole("region", { name: "Page content" })
  const block = content.getByRole("textbox", { name: "Text block" })
  await expect(block).toBeFocused()
  await page.keyboard.type("Make this bold")

  // Select "bold" and make it bold, then italic too, then not italic.
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft")
  await page.keyboard.press("ControlOrMeta+b")
  await expect(block).toHaveValue("Make this **bold**")
  await page.keyboard.press("ControlOrMeta+i")
  await expect(block).toHaveValue("Make this **_bold_**")
  await page.keyboard.press("ControlOrMeta+i")
  await expect(block).toHaveValue("Make this **bold**")

  // With nothing selected, Ctrl/Cmd+E starts inline code at the caret.
  await page.keyboard.press("End")
  await page.keyboard.type(" and ")
  await page.keyboard.press("ControlOrMeta+e")
  await page.keyboard.type("code()")
  await expect(block).toHaveValue("Make this **bold** and `code()`")

  // Leaving the block shows the formatting instead of the markers.
  const formatted = content.locator("[data-marks]")
  await expect(formatted).toHaveCount(0)
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(formatted.locator("strong")).toHaveText("bold")
  await expect(formatted.locator("code")).toHaveText("code()")
  await expect(formatted).toHaveText("Make this bold and code()")
  await expect(content).toHaveAttribute("aria-busy", "false")

  // It is saved, and clicking the block edits the marked-up text again.
  await page.reload()
  await expect(formatted.locator("strong")).toHaveText("bold")
  await block.click()
  await expect(block).toBeFocused()
  await expect(formatted).toHaveCount(0)
  await expect(block).toHaveValue("Make this **bold** and `code()`")
})
