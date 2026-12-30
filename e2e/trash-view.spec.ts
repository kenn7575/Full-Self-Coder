import { expect, test, type Page } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

async function renameCurrentPage(page: Page, title: string) {
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await titleInput.fill(title)
  await titleInput.press("Enter")
  await expect(
    page
      .getByRole("navigation", { name: "Pages" })
      .getByRole("link", { name: title, exact: true })
  ).toBeVisible()
}

async function moveCurrentPageToTrash(page: Page) {
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  await page
    .getByRole("alertdialog", { name: "Move this page to trash?" })
    .getByRole("button", { name: "Move to trash" })
    .click()
  await expect(page).toHaveURL(/\/app$/)
}

test("restore a page from trash, then delete it forever, with the keyboard", async ({
  page,
}) => {
  const stamp = Date.now()
  const parentTitle = `Binned ${stamp}`
  const childTitle = `Binned child ${stamp}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const tree = sidebar.getByRole("navigation", { name: "Pages" })
  const trashList = page.getByRole("list", { name: "Trashed pages" })
  const parentRow = trashList
    .getByRole("listitem")
    .filter({ hasText: parentTitle })

  // A page with a sub-page, moved to trash together.
  await page.goto("/app")
  await sidebar.getByRole("button", { name: "New page" }).click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await renameCurrentPage(page, parentTitle)
  const parentUrl = new URL(page.url()).pathname
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Add sub-page" }).click()
  await expect(page).not.toHaveURL(new RegExp(`${parentUrl}$`))
  await renameCurrentPage(page, childTitle)
  const childUrl = new URL(page.url()).pathname
  await page.goto(parentUrl)
  await moveCurrentPageToTrash(page)

  // Open the trash from the sidebar with the keyboard.
  await sidebar.getByRole("link", { name: "Trash", exact: true }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/app\/trash$/)
  await expect(page.getByRole("heading", { name: "Trash" })).toBeVisible()
  await expect(parentRow).toHaveCount(1)
  await expect(parentRow).toContainText("Trashed")
  // The sub-page went with its parent, so it isn't listed on its own.
  await expect(
    trashList.getByRole("listitem").filter({ hasText: childTitle })
  ).toHaveCount(0)

  // Restore brings back the page and its sub-page.
  await parentRow.getByRole("button", { name: "Restore" }).focus()
  await page.keyboard.press("Enter")
  await expect(parentRow).toHaveCount(0)
  await expect(
    tree.getByRole("link", { name: parentTitle, exact: true })
  ).toBeVisible()
  await page.goto(childUrl)
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue(
    childTitle
  )
  await page.goto(parentUrl)
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue(
    parentTitle
  )

  // Trash it again and delete it forever, after confirming.
  await moveCurrentPageToTrash(page)
  await page.goto("/app/trash")
  await parentRow.getByRole("button", { name: "Delete forever" }).focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this page forever?",
  })
  await expect(dialog).toContainText("can't be undone")
  // Cancelling keeps it.
  await dialog.getByRole("button", { name: "Cancel" }).press("Enter")
  await expect(dialog).toBeHidden()
  await expect(parentRow).toHaveCount(1)

  await parentRow.getByRole("button", { name: "Delete forever" }).click()
  await dialog.getByRole("button", { name: "Delete forever" }).press("Enter")
  await expect(dialog).toBeHidden()
  await expect(parentRow).toHaveCount(0)
  expect((await page.goto(parentUrl))?.status()).toBe(404)
  expect((await page.goto(childUrl))?.status()).toBe(404)
})
