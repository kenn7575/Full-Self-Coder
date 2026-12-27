import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("``` starts a code block that keeps lines and markup as typed", async ({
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
  const code = content.getByRole("textbox", { name: "Code" })
  const text = content.getByRole("textbox", { name: "Text block" })
  await expect(text).toBeFocused()

  // ``` at the start of a block turns it into a code block, without the mark.
  await page.keyboard.type("```")
  await expect(code).toHaveCount(1)
  await expect(code).toHaveValue("")
  await expect(code).toBeFocused()
  await expect(code).toHaveAttribute("spellcheck", "false")

  // Enter adds a line inside the block; "/" doesn't open the slash menu.
  await page.keyboard.type("// **not bold**")
  await page.keyboard.press("Enter")
  await page.keyboard.type("  return a / b")
  await expect(code).toHaveValue("// **not bold**\n  return a / b")
  await expect(page.getByRole("listbox", { name: "Turn into" })).toHaveCount(0)

  // Ctrl+Enter leaves the code block for a new text block below it.
  await page.keyboard.press("Control+Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  await page.keyboard.type("After the code")
  await expect(code).toHaveValue("// **not bold**\n  return a / b")

  // Out of editing, code shows its markup as typed, not formatted.
  await expect(content.locator("[data-marks]")).toHaveCount(0)
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Type and text, line break and indentation included, persist.
  await page.reload()
  await expect(code).toHaveValue("// **not bold**\n  return a / b")
  await expect(text).toHaveValue("After the code")
  await expect(content.locator("[data-marks]")).toHaveCount(0)

  // Backspace at the start of a code block turns it back into text.
  await code.click()
  await code.press("Control+Home")
  await page.keyboard.press("Backspace")
  await expect(code).toHaveCount(0)
  await expect(text.first()).toHaveValue("// **not bold**\n  return a / b")
  await expect(text.first()).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(code).toHaveCount(0)
  await expect(text.first()).toHaveValue("// **not bold**\n  return a / b")
})

test("the slash menu turns an empty block into code", async ({ page }) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  await page.getByRole("button", { name: "Start writing" }).click()
  const content = page.getByRole("region", { name: "Page content" })
  await expect(
    content.getByRole("textbox", { name: "Text block" })
  ).toBeFocused()
  await page.keyboard.type("/code")
  await expect(
    page.getByRole("listbox", { name: "Turn into" }).getByRole("option")
  ).toHaveCount(1)
  await page.keyboard.press("Enter")
  const code = content.getByRole("textbox", { name: "Code" })
  await expect(code).toBeFocused()
  await expect(code).toHaveValue("")
})
