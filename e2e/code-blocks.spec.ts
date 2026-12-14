import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("``` starts a code block where Enter adds lines and Ctrl+Enter leaves it", async ({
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

  // Three backticks turn the text block into a code block, no space needed.
  await page.keyboard.type("```")
  await expect(code).toHaveValue("")
  await expect(code).toBeFocused()
  await expect(text).toHaveCount(0)
  // Code is not spell-checked.
  await expect(code).toHaveAttribute("spellcheck", "false")

  // Enter inside a code block is a new line, not a new block.
  await page.keyboard.type("function hi() {")
  await page.keyboard.press("Enter")
  await page.keyboard.type("  return 1")
  await page.keyboard.press("Enter")
  await page.keyboard.type("}")
  await expect(code).toHaveValue("function hi() {\n  return 1\n}")
  await expect(content.getByRole("textbox")).toHaveCount(1)

  // Ctrl+Enter leaves the code block for a new text block below it.
  await page.keyboard.press("Control+Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      (r.request().postData() ?? "").includes("After")
  )
  await page.keyboard.type("After")
  await saved
  await expect(content).toHaveAttribute("aria-busy", "false")

  // The code, with its line breaks and indentation, survives a reload.
  await page.reload()
  await expect(code).toHaveValue("function hi() {\n  return 1\n}")
  await expect(text).toHaveValue("After")

  // Backspace at the start turns the code block back into text.
  await code.click()
  await code.press("Control+Home")
  await page.keyboard.press("Backspace")
  await expect(code).toHaveCount(0)
  await expect(text).toHaveCount(2)
  await expect(text.first()).toHaveValue("function hi() {\n  return 1\n}")
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(code).toHaveCount(0)
  await expect(text).toHaveCount(2)
})
