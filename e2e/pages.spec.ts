import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("create, rename and trash a page", async ({ page }) => {
  const title = `Meeting notes ${Date.now()}`

  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()

  // A new page opens untitled.
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const pageUrl = page.url()
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await expect(titleInput).toHaveValue("")
  await expect(titleInput).toHaveAttribute("placeholder", "Untitled")

  // Rename with the keyboard; Enter saves.
  await titleInput.fill(title)
  await titleInput.press("Enter")
  await expect(page).toHaveTitle(new RegExp(title))

  // The new title persists across reloads.
  await page.reload()
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue(
    title
  )

  // Move it to trash from the page menu, confirming in a dialog.
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  const dialog = page.getByRole("alertdialog", {
    name: "Move this page to trash?",
  })
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Move to trash" }).click()

  await expect(page).toHaveURL(/\/app$/)

  // The trashed page is gone.
  const response = await page.goto(pageUrl)
  expect(response?.status()).toBe(404)
})
