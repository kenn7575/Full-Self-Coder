import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("typing after / filters the slash menu", async ({ page }) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)

  await page.getByRole("button", { name: "Start writing" }).click()
  const content = page.getByRole("region", { name: "Page content" })
  const text = content.getByRole("textbox", { name: "Text block" })
  const menu = page.getByRole("listbox", { name: "Turn into" })
  const options = menu.getByRole("option")
  await expect(text).toBeFocused()

  // Typing after the slash narrows the list, highlighting the first match.
  await page.keyboard.type("/head")
  await expect(menu).toBeVisible()
  await expect(options).toHaveCount(3)
  await expect(options.first()).toHaveAccessibleName(/^Heading 1/)
  await expect(options.first()).toHaveAttribute("aria-selected", "true")
  const firstId = await options.first().getAttribute("id")
  await expect(text).toHaveAttribute("aria-activedescendant", firstId!)

  // Spaces and case don't matter; Enter picks the match and the typed
  // query goes with the slash.
  await page.keyboard.type("ING 2")
  await expect(options).toHaveCount(1)
  await expect(options.first()).toHaveAccessibleName(/^Heading 2/)
  await page.keyboard.press("Enter")
  await expect(menu).toBeHidden()
  const heading = content.getByRole("textbox", { name: "Heading 2" })
  await expect(heading).toBeFocused()
  await expect(heading).toHaveValue("")
  await page.keyboard.type("Plans")

  // Aliases work: "todo" finds the to-do list, picked with Tab.
  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("/todo")
  await expect(options).toHaveCount(1)
  await page.keyboard.press("Tab")
  const todo = content.getByRole("textbox", { name: "To-do" })
  await expect(todo).toBeFocused()
  await expect(todo).toHaveValue("")
  await page.keyboard.type("Buy milk")

  // Deleting the query brings the whole list back.
  await page.keyboard.press("Enter")
  await expect(todo.nth(1)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("/qu")
  await expect(options).toHaveCount(1)
  await page.keyboard.press("Backspace")
  await page.keyboard.press("Backspace")
  await expect(options).toHaveCount(11)

  // Escape closes the menu and keeps what was typed.
  await page.keyboard.type("call")
  await expect(options).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(text).toHaveValue("/call")

  // No match says so; a space after it closes the menu and keeps the text.
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Backspace")
  await page.keyboard.type("Note /xyz")
  await expect(menu).toBeVisible()
  await expect(options).toHaveCount(0)
  await expect(menu).toContainText("No results")
  await page.keyboard.type(" ")
  await expect(menu).toBeHidden()
  await page.keyboard.type("later")
  await expect(text).toHaveValue("Note /xyz later")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Everything persists across a reload.
  await page.reload()
  await expect(heading).toHaveValue("Plans")
  await expect(todo).toHaveValue("Buy milk")
  await expect(text).toHaveValue("Note /xyz later")
})
