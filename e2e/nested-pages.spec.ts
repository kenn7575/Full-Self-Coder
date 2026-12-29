import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("create a sub-page under a page and see it nested in the tree", async ({
  page,
}) => {
  const stamp = Date.now()
  const parentTitle = `Parent ${stamp}`
  const childTitle = `Child ${stamp}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const tree = sidebar.getByRole("navigation", { name: "Pages" })
  const titleInput = page.getByRole("textbox", { name: "Page title" })

  // Create and name the parent page.
  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const parentUrl = new URL(page.url()).pathname
  await titleInput.fill(parentTitle)
  await titleInput.press("Enter")
  await expect(tree.getByRole("link", { name: parentTitle })).toBeVisible()

  // Add a sub-page from the page menu, using the keyboard.
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Add sub-page" }).press("Enter")
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await expect(page).not.toHaveURL(new RegExp(`${parentUrl}$`))
  const childUrl = new URL(page.url()).pathname
  await expect(titleInput).toHaveValue("")
  await titleInput.fill(childTitle)
  await titleInput.press("Enter")

  // The sub-page is listed inside the parent's tree item, as the current page.
  const parentItem = tree
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: parentTitle, exact: true }) })
  const childLink = parentItem.getByRole("link", { name: childTitle })
  await expect(childLink).toHaveAttribute("aria-current", "page")
  await expect(childLink).toHaveAttribute("href", childUrl)

  // Trashing the parent trashes its sub-page too.
  await page.goto(parentUrl)
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  const dialog = page.getByRole("alertdialog", {
    name: "Move this page to trash?",
  })
  await expect(dialog).toContainText("sub-pages")
  await dialog.getByRole("button", { name: "Move to trash" }).click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(tree.getByRole("link", { name: parentTitle })).toHaveCount(0)
  await expect(tree.getByRole("link", { name: childTitle })).toHaveCount(0)
  const response = await page.goto(childUrl)
  expect(response?.status()).toBe(404)
})
