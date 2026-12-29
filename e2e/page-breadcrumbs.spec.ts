import { expect, test, type Page } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

async function nameCurrentPage(page: Page, title: string) {
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await expect(titleInput).toHaveValue("")
  await titleInput.fill(title)
  await titleInput.press("Enter")
}

async function addSubPage(page: Page) {
  const before = page.url()
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Add sub-page" }).click()
  await expect(page).not.toHaveURL(before)
}

test("breadcrumbs show a page's ancestors and link to them", async ({
  page,
}) => {
  const stamp = Date.now()
  const rootTitle = `Crumb root ${stamp}`
  const middleTitle = `Crumb middle ${stamp}`
  const leafTitle = `Crumb leaf ${stamp}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const breadcrumb = page
    .getByRole("main")
    .getByRole("navigation", { name: "Breadcrumb" })

  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const rootUrl = new URL(page.url()).pathname
  await nameCurrentPage(page, rootTitle)

  // A top-level page's trail is just the page itself.
  await expect(breadcrumb.getByRole("listitem")).toHaveText([rootTitle])

  await addSubPage(page)
  const middleUrl = new URL(page.url()).pathname
  await nameCurrentPage(page, middleTitle)
  await addSubPage(page)
  await nameCurrentPage(page, leafTitle)

  // Ancestors outermost first, then the current page (not a link).
  await expect(breadcrumb.getByRole("listitem")).toHaveText([
    rootTitle,
    middleTitle,
    leafTitle,
  ])
  await expect(
    breadcrumb.getByRole("link", { name: rootTitle })
  ).toHaveAttribute("href", rootUrl)
  await expect(
    breadcrumb.getByRole("link", { name: middleTitle })
  ).toHaveAttribute("href", middleUrl)
  await expect(breadcrumb.getByText(leafTitle)).toHaveAttribute(
    "aria-current",
    "page"
  )
  await expect(breadcrumb.locator("a", { hasText: leafTitle })).toHaveCount(0)

  // Renaming an ancestor updates the trail.
  await page.goto(middleUrl)
  const renamed = `${middleTitle} renamed`
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await titleInput.fill(renamed)
  await titleInput.press("Enter")
  await expect(breadcrumb.getByRole("listitem")).toHaveText([
    rootTitle,
    renamed,
  ])

  // Following an ancestor crumb with the keyboard navigates to it.
  await breadcrumb.getByRole("link", { name: rootTitle }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(new RegExp(`${rootUrl}$`))
  await expect(breadcrumb.getByRole("listitem")).toHaveText([rootTitle])

  // Clean up: deleting the root deletes its sub-pages.
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  await page
    .getByRole("alertdialog", { name: "Move this page to trash?" })
    .getByRole("button", { name: "Move to trash" })
    .click()
  await expect(page).toHaveURL(/\/app$/)
})
