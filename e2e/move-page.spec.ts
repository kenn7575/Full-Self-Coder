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

test("move a page under another page and back to the top level", async ({
  page,
}) => {
  const stamp = Date.now()
  const targetTitle = `Move target ${stamp}`
  const movedTitle = `Moved ${stamp}`
  const tree = page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("navigation", { name: "Pages" })
  const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" })

  const targetUrl = await createNamedPage(page, targetTitle)
  const movedUrl = await createNamedPage(page, movedTitle)

  // Move the page under the target, using the keyboard in the submenu.
  await page.getByRole("button", { name: "Page actions" }).click()
  await page
    .getByRole("menuitem", { name: "Move to", exact: true })
    .press("ArrowRight")
  await expect(
    page.getByRole("menuitemradio", { name: "Top level" })
  ).toHaveAttribute("aria-checked", "true")
  await page
    .getByRole("menuitemradio", { name: targetTitle, exact: true })
    .press("Enter")

  // The tree nests it under the target, and the breadcrumbs show the target.
  const targetItem = tree.getByRole("listitem").filter({
    has: page.getByRole("link", { name: targetTitle, exact: true }),
  })
  await expect(
    targetItem.getByRole("link", { name: movedTitle, exact: true })
  ).toHaveAttribute("aria-current", "page")
  await expect(
    breadcrumbs.getByRole("link", { name: targetTitle })
  ).toHaveAttribute("href", targetUrl)
  await expect(page).toHaveURL(new RegExp(`${movedUrl}$`))

  // The target's own menu can't move it under its new sub-page.
  await page.goto(targetUrl)
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to", exact: true }).click()
  await expect(
    page.getByRole("menuitemradio", { name: "Top level" })
  ).toBeVisible()
  await expect(
    page.getByRole("menuitemradio", { name: targetTitle, exact: true })
  ).toHaveCount(0)
  await expect(
    page.getByRole("menuitemradio", { name: movedTitle, exact: true })
  ).toHaveCount(0)
  await page.keyboard.press("Escape")

  // Move it back to the top level.
  await page.goto(movedUrl)
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to", exact: true }).click()
  await expect(
    page.getByRole("menuitemradio", { name: targetTitle, exact: true })
  ).toHaveAttribute("aria-checked", "true")
  await page.getByRole("menuitemradio", { name: "Top level" }).click()
  await expect(
    targetItem.getByRole("link", { name: movedTitle, exact: true })
  ).toHaveCount(0)
  await expect(
    tree.getByRole("link", { name: movedTitle, exact: true })
  ).toBeVisible()
  await expect(
    breadcrumbs.getByRole("link", { name: targetTitle })
  ).toHaveCount(0)

  // Clean up.
  for (const url of [movedUrl, targetUrl]) {
    await page.goto(url)
    await page.getByRole("button", { name: "Page actions" }).click()
    await page.getByRole("menuitem", { name: "Move to trash" }).click()
    await page
      .getByRole("alertdialog", { name: "Move this page to trash?" })
      .getByRole("button", { name: "Move to trash" })
      .click()
    await expect(page).toHaveURL(/\/app$/)
  }
})
