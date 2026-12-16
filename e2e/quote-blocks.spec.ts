import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test('" starts a quote that holds several lines, Backspace turns it back', async ({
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
  const quote = content.getByRole("textbox", { name: "Quote" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // '" ' at the start of a block turns it into a quote, without the mark.
  await page.keyboard.type('" Simplicity is')
  await expect(quote).toHaveCount(1)
  await expect(quote).toHaveValue("Simplicity is")
  await expect(quote).toBeFocused()

  // Shift+Enter adds a line inside the quote.
  await page.keyboard.press("Shift+Enter")
  await page.keyboard.type("the ultimate sophistication.")
  await expect(quote).toHaveValue("Simplicity is\nthe ultimate sophistication.")

  // Enter after a quote continues with plain text.
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  await page.keyboard.type("After the quote")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Type and text, line break included, persist across reloads.
  await page.reload()
  await expect(quote).toHaveValue("Simplicity is\nthe ultimate sophistication.")
  await expect(text).toHaveValue("After the quote")

  // Backspace at the start of a quote turns it back into text.
  await quote.click()
  await quote.press("Control+Home")
  await page.keyboard.press("Backspace")
  await expect(quote).toHaveCount(0)
  await expect(text).toHaveCount(2)
  await expect(text.first()).toHaveValue(
    "Simplicity is\nthe ultimate sophistication."
  )
  await expect(text.first()).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(quote).toHaveCount(0)
  await expect(text.first()).toHaveValue(
    "Simplicity is\nthe ultimate sophistication."
  )
})
