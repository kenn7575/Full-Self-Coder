import { expect, test, type Page } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

async function createNamedPage(page: Page, title: string) {
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await titleInput.fill(title)
  await titleInput.press("Enter")
  await expect(
    sidebar.getByRole("link", { name: title, exact: true })
  ).toBeVisible()
  return new URL(page.url()).pathname
}

test("move a page to trash with the keyboard and see it hidden everywhere", async ({
  page,
}) => {
  const stamp = Date.now()
  const trashedTitle = `Trashed ${stamp}`
  const keptTitle = `Kept ${stamp}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const tree = sidebar.getByRole("navigation", { name: "Pages" })
  const favourites = sidebar.getByRole("navigation", { name: "Favourites" })

  const trashedUrl = await createNamedPage(page, trashedTitle)
  await page.getByRole("button", { name: "Favourite" }).click()
  await expect(
    favourites.getByRole("link", { name: trashedTitle, exact: true })
  ).toBeVisible()

  // Move it to trash using only the keyboard.
  await page.getByRole("button", { name: "Page actions" }).focus()
  await page.keyboard.press("Enter")
  await page.getByRole("menuitem", { name: "Move to trash" }).press("Enter")
  const dialog = page.getByRole("alertdialog", {
    name: "Move this page to trash?",
  })
  await expect(dialog).toContainText("Nothing is deleted")
  await dialog.getByRole("button", { name: "Move to trash" }).press("Enter")
  await expect(page).toHaveURL(/\/app$/)

  // It is gone from the page tree, favourites and its own URL.
  await expect(
    tree.getByRole("link", { name: trashedTitle, exact: true })
  ).toHaveCount(0)
  await expect(
    favourites.getByRole("link", { name: trashedTitle, exact: true })
  ).toHaveCount(0)
  const response = await page.goto(trashedUrl)
  expect(response?.status()).toBe(404)

  // It is no longer offered as a place to move other pages to.
  await createNamedPage(page, keptTitle)
  await page.getByRole("button", { name: "Page actions" }).click()
  await page
    .getByRole("menuitem", { name: "Move to", exact: true })
    .press("ArrowRight")
  await expect(
    page.getByRole("menuitemradio", { name: "Top level" })
  ).toBeVisible()
  await expect(
    page.getByRole("menuitemradio", { name: trashedTitle, exact: true })
  ).toHaveCount(0)
})
