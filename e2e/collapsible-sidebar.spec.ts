import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("collapse and expand the sidebar with the button and Ctrl+\\, remembered across reloads", async ({
  page,
}) => {
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const toggle = page.getByRole("button", { name: "Toggle sidebar" })

  await page.goto("/app")
  await expect(sidebar).toBeVisible()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")

  // Collapse with the button.
  await toggle.click()
  await expect(sidebar).toBeHidden()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")

  // The collapsed state survives a reload.
  await page.reload()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(sidebar).toBeHidden()

  // The keyboard shortcut brings it back.
  await page.keyboard.press("ControlOrMeta+Backslash")
  await expect(sidebar).toBeVisible()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")

  // Collapsing with focus inside the sidebar moves focus to the toggle so
  // keyboard users are not stranded.
  await sidebar.getByRole("button", { name: "New page" }).focus()
  await page.keyboard.press("ControlOrMeta+Backslash")
  await expect(sidebar).toBeHidden()
  await expect(toggle).toBeFocused()

  // Expanding is remembered too.
  await page.keyboard.press("ControlOrMeta+Backslash")
  await expect(sidebar).toBeVisible()
  await page.reload()
  await expect(sidebar).toBeVisible()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
})
