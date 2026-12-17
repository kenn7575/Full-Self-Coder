import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("--- adds a divider, Backspace on it removes it", async ({ page }) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  await page.getByRole("button", { name: "Start writing" }).click()
  const content = page.getByRole("region", { name: "Page content" })
  const divider = content.getByRole("group", { name: "Divider" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()
  await page.keyboard.type("Above the line")
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(2)

  // "---" on its own turns the block into a divider and starts a text
  // block below it, ready for typing.
  await page.keyboard.type("---")
  await expect(divider).toHaveCount(1)
  await expect(content.getByRole("separator")).toBeVisible()
  await expect(text).toHaveCount(2)
  await expect(text.nth(1)).toBeFocused()
  await expect(text.nth(1)).toHaveValue("")
  await page.keyboard.type("Below the line")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // The divider and the text around it persist across reloads, in order.
  await page.reload()
  await expect(divider).toHaveCount(1)
  await expect(text).toHaveCount(2)
  await expect(text.nth(0)).toHaveValue("Above the line")
  await expect(text.nth(1)).toHaveValue("Below the line")
  const boxes = await Promise.all([
    text.nth(0).boundingBox(),
    divider.boundingBox(),
    text.nth(1).boundingBox(),
  ])
  expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y)
  expect(boxes[1]!.y).toBeLessThan(boxes[2]!.y)

  // Backspace in an empty block after the divider lands on the divider;
  // Enter there adds a text block below it.
  await divider.click()
  await expect(divider).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(3)
  await expect(text.nth(1)).toBeFocused()
  await page.keyboard.press("Backspace")
  await expect(text).toHaveCount(2)
  await expect(divider).toBeFocused()

  // Backspace on a focused divider deletes it; the block above takes focus.
  await page.keyboard.press("Backspace")
  await expect(divider).toHaveCount(0)
  await expect(text.nth(0)).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(divider).toHaveCount(0)
  await expect(text).toHaveCount(2)
  await expect(text.nth(0)).toHaveValue("Above the line")
  await expect(text.nth(1)).toHaveValue("Below the line")
})
