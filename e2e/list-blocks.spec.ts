import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("markdown shortcuts start bulleted and numbered lists that continue on Enter", async ({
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
  const bullets = content.getByRole("textbox", { name: "Bulleted list item" })
  const numbered = content.getByRole("textbox", {
    name: /^Numbered list item \d+$/,
  })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // "- " starts a bulleted list, without the "-".
  await page.keyboard.type("- Milk")
  await expect(bullets).toHaveCount(1)
  await expect(bullets).toHaveValue("Milk")
  await expect(bullets).toBeFocused()

  // Enter continues the list with another bullet.
  await page.keyboard.press("Enter")
  await expect(bullets).toHaveCount(2)
  await expect(bullets.nth(1)).toBeFocused()
  await page.keyboard.type("Eggs")

  // Enter on an empty item ends the list: it becomes plain text in place.
  await page.keyboard.press("Enter")
  await expect(bullets).toHaveCount(3)
  await expect(bullets.nth(2)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(bullets).toHaveCount(2)
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()

  // "1. " starts a numbered list, numbered from 1.
  await page.keyboard.type("1. First")
  await expect(numbered).toHaveCount(1)
  await expect(
    content.getByRole("textbox", { name: "Numbered list item 1" })
  ).toHaveValue("First")
  await page.keyboard.press("Enter")
  await expect(
    content.getByRole("textbox", { name: "Numbered list item 2" })
  ).toBeFocused()
  await page.keyboard.type("Second")
  await expect(
    content.getByRole("textbox", { name: "Numbered list item 2" })
  ).toHaveValue("Second")
  await expect(content.getByText("2.", { exact: true })).toBeVisible()

  // Blur saves; wait for it to reach the server before reloading.
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Types and text persist across reloads.
  await page.reload()
  await expect(bullets).toHaveCount(2)
  await expect(bullets.nth(0)).toHaveValue("Milk")
  await expect(bullets.nth(1)).toHaveValue("Eggs")
  await expect(numbered).toHaveCount(2)
  await expect(
    content.getByRole("textbox", { name: "Numbered list item 2" })
  ).toHaveValue("Second")

  // Backspace at the start of a list item turns it back into text, and the
  // numbering after it restarts.
  const first = content.getByRole("textbox", { name: "Numbered list item 1" })
  await first.click()
  await first.press("Home")
  await page.keyboard.press("Backspace")
  await expect(numbered).toHaveCount(1)
  await expect(
    content.getByRole("textbox", { name: "Numbered list item 1" })
  ).toHaveValue("Second")
  await expect(text).toHaveValue("First")
  await expect(text).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(text).toHaveValue("First")
  await expect(numbered).toHaveCount(1)
})
