import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("! starts a callout that holds several lines, Backspace turns it back", async ({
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
  const callout = content.getByRole("textbox", { name: "Callout" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // "! " at the start of a block turns it into a callout, without the mark.
  await page.keyboard.type("! Heads up:")
  await expect(callout).toHaveCount(1)
  await expect(callout).toHaveValue("Heads up:")
  await expect(callout).toBeFocused()
  await expect(content.getByText("💡")).toBeVisible()

  // Shift+Enter adds a line inside the callout.
  await page.keyboard.press("Shift+Enter")
  await page.keyboard.type("the office is closed on Friday.")
  await expect(callout).toHaveValue(
    "Heads up:\nthe office is closed on Friday."
  )

  // Enter after a callout continues with plain text.
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  await page.keyboard.type("After the callout")
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Type and text, line break included, persist across reloads.
  await page.reload()
  await expect(callout).toHaveValue(
    "Heads up:\nthe office is closed on Friday."
  )
  await expect(text).toHaveValue("After the callout")

  // Backspace at the start of a callout turns it back into text.
  await callout.click()
  await callout.press("Control+Home")
  await page.keyboard.press("Backspace")
  await expect(callout).toHaveCount(0)
  await expect(content.getByText("💡")).toHaveCount(0)
  await expect(text).toHaveCount(2)
  await expect(text.first()).toHaveValue(
    "Heads up:\nthe office is closed on Friday."
  )
  await expect(text.first()).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(callout).toHaveCount(0)
  await expect(text.first()).toHaveValue(
    "Heads up:\nthe office is closed on Friday."
  )
})
