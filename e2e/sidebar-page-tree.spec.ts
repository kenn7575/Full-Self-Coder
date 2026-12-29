import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("sidebar page tree lists, links and tracks the workspace's pages", async ({
  page,
}) => {
  const title = `Sidebar tree ${Date.now()}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const tree = sidebar.getByRole("navigation", { name: "Pages" })

  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const pageUrl = new URL(page.url()).pathname

  // The new page appears in the tree as the current page.
  const current = tree.locator('a[aria-current="page"]')
  await expect(current).toHaveText("Untitled")
  await expect(current).toHaveAttribute("href", pageUrl)

  // Renaming updates the tree entry.
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await titleInput.fill(title)
  await titleInput.press("Enter")
  const link = tree.getByRole("link", { name: title })
  await expect(link).toHaveAttribute("aria-current", "page")

  // From the dashboard the entry is no longer current, and following it
  // opens the page.
  await page.goto("/app")
  await expect(link).not.toHaveAttribute("aria-current", "page")
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${pageUrl}$`))
  await expect(titleInput).toHaveValue(title)

  // Deleting the page removes it from the tree.
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  await page
    .getByRole("alertdialog", { name: "Move this page to trash?" })
    .getByRole("button", { name: "Move to trash" })
    .click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(tree.getByRole("link", { name: title })).toHaveCount(0)
})
