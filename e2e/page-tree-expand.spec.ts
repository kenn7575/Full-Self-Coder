import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("expand and collapse a page's sub-pages, remembered across reloads", async ({
  page,
}) => {
  const stamp = Date.now()
  const parentTitle = `Folder ${stamp}`
  const childTitle = `Inside ${stamp}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const tree = sidebar.getByRole("navigation", { name: "Pages" })
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  const childLink = tree.getByRole("link", { name: childTitle })

  // Create a parent page with one sub-page.
  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const parentUrl = new URL(page.url()).pathname
  await titleInput.fill(parentTitle)
  await titleInput.press("Enter")
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Add sub-page" }).click()
  await expect(page).not.toHaveURL(new RegExp(`${parentUrl}$`))
  const childUrl = new URL(page.url()).pathname
  await titleInput.fill(childTitle)
  await titleInput.press("Enter")

  // The path to the new sub-page is expanded.
  const collapse = tree.getByRole("button", { name: `Collapse ${parentTitle}` })
  await expect(collapse).toHaveAttribute("aria-expanded", "true")
  await expect(childLink).toBeVisible()

  // Collapse it with the keyboard from the parent page.
  await page.goto(parentUrl)
  await collapse.focus()
  await page.keyboard.press("Enter")
  const expand = tree.getByRole("button", { name: `Expand ${parentTitle}` })
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await expect(childLink).toHaveCount(0)

  // The collapsed state survives a reload.
  await page.reload()
  await expect(expand).toBeVisible()
  await expect(childLink).toHaveCount(0)

  // Expanding is remembered too.
  await expand.click()
  await expect(childLink).toBeVisible()
  await page.reload()
  await expect(collapse).toBeVisible()
  await expect(childLink).toBeVisible()

  // Opening a sub-page directly reveals it even if its parent was collapsed.
  await collapse.click()
  await expect(childLink).toHaveCount(0)
  await page.goto(childUrl)
  await expect(childLink).toHaveAttribute("aria-current", "page")

  // Clean up.
  await page.goto(parentUrl)
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  await page
    .getByRole("alertdialog", { name: "Move this page to trash?" })
    .getByRole("button", { name: "Move to trash" })
    .click()
  await expect(page).toHaveURL(/\/app$/)
})
