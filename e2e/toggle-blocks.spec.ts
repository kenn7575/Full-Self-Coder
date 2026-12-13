import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("> starts a toggle that hides and shows nested blocks, remembering its state", async ({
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
  const toggle = content.getByRole("textbox", { name: "Toggle" })
  const disclosure = content.getByRole("button", { name: "Toggle contents" })
  const inside = content.getByRole("group", { name: "Inside toggle" })
  const text = content.getByRole("textbox", { name: "Text block" })

  await expect(text).toBeFocused()

  // "> " turns the text block into an open, empty toggle.
  await page.keyboard.type("> FAQ")
  await expect(toggle).toHaveValue("FAQ")
  await expect(toggle).toBeFocused()
  await expect(disclosure).toHaveAttribute("aria-expanded", "true")
  await expect(
    content.getByRole("button", { name: "Empty toggle. Add a block inside" })
  ).toBeVisible()

  // Enter on an open toggle starts its first nested block.
  await page.keyboard.press("Enter")
  const nested = inside.getByRole("textbox", { name: "Text block" })
  await expect(nested).toHaveCount(1)
  await expect(nested).toBeFocused()
  await page.keyboard.type("Answer one")
  // Enter inside the toggle stays inside it.
  await page.keyboard.press("Enter")
  await expect(nested).toHaveCount(2)
  await expect(nested.nth(1)).toBeFocused()
  await page.keyboard.type("Answer two")

  // Clicking the arrow closes the toggle and hides what's inside.
  await disclosure.click()
  await expect(disclosure).toHaveAttribute("aria-expanded", "false")
  await expect(text).toHaveCount(0)

  // Reopening shows the text typed inside, without a reload.
  await disclosure.click()
  await expect(nested).toHaveCount(2)
  await expect(nested.nth(0)).toHaveValue("Answer one")
  await expect(nested.nth(1)).toHaveValue("Answer two")
  await disclosure.click()
  await expect(text).toHaveCount(0)

  // Enter on a closed toggle adds a block after it, not inside.
  await toggle.click()
  await toggle.press("End")
  await page.keyboard.press("Enter")
  await expect(text).toHaveCount(1)
  await expect(text).toBeFocused()
  // The save goes out once typing pauses.
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      (r.request().postData() ?? "").includes("After")
  )
  await page.keyboard.type("After")
  await saved
  await expect(content).toHaveAttribute("aria-busy", "false")

  // Text, nesting and the closed state survive a reload.
  await page.reload()
  await expect(toggle).toHaveValue("FAQ")
  await expect(disclosure).toHaveAttribute("aria-expanded", "false")
  await expect(text).toHaveCount(1)
  await expect(text).toHaveValue("After")

  // Ctrl+Enter while typing in the toggle opens it.
  await toggle.click()
  await page.keyboard.press("Control+Enter")
  await expect(disclosure).toHaveAttribute("aria-expanded", "true")
  await expect(nested).toHaveCount(2)
  await expect(nested.nth(0)).toHaveValue("Answer one")
  await expect(nested.nth(1)).toHaveValue("Answer two")
  await expect(text.last()).toHaveValue("After")

  await page.reload()
  await expect(disclosure).toHaveAttribute("aria-expanded", "true")
  await expect(nested).toHaveCount(2)

  // Backspace at the start turns the toggle into text; its blocks stay
  // nested under it.
  await toggle.click()
  await toggle.press("Home")
  await page.keyboard.press("Backspace")
  await expect(toggle).toHaveCount(0)
  await expect(disclosure).toHaveCount(0)
  await expect(text).toHaveCount(4)
  await expect(text.nth(1)).toHaveValue("Answer one")
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(text).toHaveCount(4)
  await expect(text.nth(0)).toHaveValue("FAQ")
})
