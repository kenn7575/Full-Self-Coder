import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("[] starts a to-do list whose checkboxes tick by click or keyboard and persist", async ({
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
  const todos = content.getByRole("textbox", { name: "To-do" })
  const boxes = content.getByRole("checkbox", { name: "Done" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // "[] " starts a to-do, without the marker, unticked.
  await page.keyboard.type("[] Buy milk")
  await expect(todos).toHaveCount(1)
  await expect(todos).toHaveValue("Buy milk")
  await expect(todos).toBeFocused()
  await expect(boxes).toHaveCount(1)
  await expect(boxes.first()).not.toBeChecked()

  // Enter continues the list with another unticked to-do.
  await page.keyboard.press("Enter")
  await expect(todos).toHaveCount(2)
  await expect(todos.nth(1)).toBeFocused()
  await page.keyboard.type("Walk the dog")
  await expect(boxes.nth(1)).not.toBeChecked()

  // Ctrl+Enter ticks the focused to-do without leaving the text.
  await page.keyboard.press("Control+Enter")
  await expect(boxes.nth(1)).toBeChecked()
  await expect(todos.nth(1)).toBeFocused()
  await expect(todos).toHaveCount(2)

  // Clicking the checkbox ticks the first one.
  await boxes.first().click()
  await expect(boxes.first()).toBeChecked()

  // Enter on an empty to-do ends the list.
  await todos.nth(1).focus()
  await todos.nth(1).press("End")
  await page.keyboard.press("Enter")
  await expect(todos).toHaveCount(3)
  await expect(boxes.nth(2)).not.toBeChecked()
  await page.keyboard.press("Enter")
  await expect(todos).toHaveCount(2)
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()

  await expect(content).toHaveAttribute("aria-busy", "false")

  // Types, text and ticks persist across reloads.
  await page.reload()
  await expect(todos).toHaveCount(2)
  await expect(todos.nth(0)).toHaveValue("Buy milk")
  await expect(todos.nth(1)).toHaveValue("Walk the dog")
  await expect(boxes.nth(0)).toBeChecked()
  await expect(boxes.nth(1)).toBeChecked()

  // Unticking persists too.
  await boxes.nth(0).click()
  await expect(boxes.nth(0)).not.toBeChecked()
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(boxes.nth(0)).not.toBeChecked()
  await expect(boxes.nth(1)).toBeChecked()

  // Backspace at the start of a to-do turns it back into text.
  await todos.nth(1).click()
  await todos.nth(1).press("Home")
  await page.keyboard.press("Backspace")
  await expect(todos).toHaveCount(1)
  await expect(text).toHaveCount(2)
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(todos).toHaveCount(1)
  await expect(boxes).toHaveCount(1)
})
