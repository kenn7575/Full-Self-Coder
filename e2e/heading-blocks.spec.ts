import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("markdown shortcuts turn blocks into headings, Backspace turns them back", async ({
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
  const h1 = content.getByRole("textbox", { name: "Heading 1" })
  const h2 = content.getByRole("textbox", { name: "Heading 2" })
  const h3 = content.getByRole("textbox", { name: "Heading 3" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // "# " at the start of a block turns it into a heading, without the "#".
  await page.keyboard.type("# Big title")
  await expect(h1).toHaveCount(1)
  await expect(h1).toHaveValue("Big title")
  await expect(h1).toBeFocused()

  // Enter after a heading continues with plain text.
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  await page.keyboard.type("## Section")
  await expect(h2).toHaveValue("Section")

  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("### Detail")
  await expect(h3).toHaveValue("Detail")

  await page.keyboard.press("Enter")
  await expect(text).toBeFocused()
  await page.keyboard.type("Body text")
  // Blur saves; wait for it to reach the server before reloading.
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Types and text persist across reloads.
  await page.reload()
  await expect(h1).toHaveValue("Big title")
  await expect(h2).toHaveValue("Section")
  await expect(h3).toHaveValue("Detail")
  await expect(text).toHaveValue("Body text")

  // Backspace at the start of a heading turns it back into text.
  await h2.click()
  await h2.press("Home")
  await page.keyboard.press("Backspace")
  await expect(h2).toHaveCount(0)
  await expect(text).toHaveCount(2)
  await expect(text.first()).toHaveValue("Section")
  await expect(text.first()).toBeFocused()
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  await expect(h2).toHaveCount(0)
  await expect(text.first()).toHaveValue("Section")
  await expect(h1).toHaveValue("Big title")
})
