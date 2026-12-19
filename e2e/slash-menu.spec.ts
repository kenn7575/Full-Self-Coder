import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("/ opens a menu of block types that turns the block into one", async ({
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
  const text = content.getByRole("textbox", { name: "Text block" })
  const menu = page.getByRole("listbox", { name: "Turn into" })
  await expect(text).toBeFocused()

  // "/" at the start of a block opens the menu with every block type,
  // the first one highlighted, while focus stays in the block.
  await page.keyboard.type("/")
  await expect(menu).toBeVisible()
  await expect(menu.getByRole("option")).toHaveCount(11)
  await expect(menu.getByRole("option", { name: /^Text/ })).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await expect(text).toBeFocused()
  const firstId = await menu.getByRole("option").first().getAttribute("id")
  await expect(text).toHaveAttribute("aria-activedescendant", firstId!)

  // Arrow keys move the highlight (wrapping), Enter picks it and the slash
  // is gone.
  await page.keyboard.press("ArrowUp")
  await expect(menu.getByRole("option", { name: /^Divider/ })).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await expect(
    menu.getByRole("option", { name: /^Heading 1/ })
  ).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Enter")
  await expect(menu).toBeHidden()
  const heading = content.getByRole("textbox", { name: "Heading 1" })
  await expect(heading).toBeFocused()
  await expect(heading).toHaveValue("")
  await page.keyboard.type("Plans")

  // Escape closes the menu and keeps the slash as typed text.
  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("/")
  await expect(menu).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(text).toHaveValue("/")
  await expect(text).toBeFocused()

  // A slash inside a word (and/or) doesn't open it.
  await page.keyboard.press("Backspace")
  await page.keyboard.type("and/or")
  await expect(menu).toBeHidden()
  await page.keyboard.press("Control+a")
  await page.keyboard.press("Backspace")

  // Picking with the mouse works too.
  await page.keyboard.type("/")
  await menu.getByRole("option", { name: /^To-do list/ }).click()
  const todo = content.getByRole("textbox", { name: "To-do" })
  await expect(todo).toBeFocused()
  await page.keyboard.type("Buy milk")

  // After text in a block, the chosen block goes below it instead.
  await page.keyboard.press("Enter")
  await expect(todo.nth(1)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("Remember /")
  await expect(menu).toBeVisible()
  await menu.getByRole("option", { name: /^Callout/ }).click()
  const callout = content.getByRole("textbox", { name: "Callout" })
  await expect(callout).toBeFocused()
  await expect(text).toHaveValue("Remember ")
  await page.keyboard.type("Bring an umbrella")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Everything persists across a reload, in order.
  await page.reload()
  await expect(heading).toHaveValue("Plans")
  await expect(todo).toHaveValue("Buy milk")
  await expect(text).toHaveValue("Remember ")
  await expect(callout).toHaveValue("Bring an umbrella")
  const boxes = await Promise.all(
    [heading, todo, text, callout].map((field) => field.boundingBox())
  )
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i - 1]!.y).toBeLessThan(boxes[i]!.y)
  }
})
