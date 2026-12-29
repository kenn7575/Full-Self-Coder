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

test("favourite a page, open it from the sidebar and unfavourite it", async ({
  page,
}) => {
  const title = `Favourite ${Date.now()}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const favourites = sidebar.getByRole("navigation", { name: "Favourites" })
  const star = page.getByRole("button", { name: "Favourite" })

  const url = await createNamedPage(page, title)
  await expect(star).toHaveAttribute("aria-pressed", "false")
  await expect(
    favourites.getByRole("link", { name: title, exact: true })
  ).toHaveCount(0)

  // Favourite it with the keyboard.
  await star.focus()
  await page.keyboard.press("Enter")
  await expect(star).toHaveAttribute("aria-pressed", "true")
  const favouriteLink = favourites.getByRole("link", {
    name: title,
    exact: true,
  })
  await expect(favouriteLink).toHaveAttribute("aria-current", "page")

  // It survives a reload, and the sidebar link opens the page.
  await page.goto("/app")
  await expect(favouriteLink).toBeVisible()
  await favouriteLink.click()
  await expect(page).toHaveURL(new RegExp(`${url}$`))
  await expect(star).toHaveAttribute("aria-pressed", "true")

  // Renaming the page renames its favourite.
  const titleInput = page.getByRole("textbox", { name: "Page title" })
  await titleInput.fill(`${title} renamed`)
  await titleInput.press("Enter")
  await expect(
    favourites.getByRole("link", { name: `${title} renamed`, exact: true })
  ).toBeVisible()

  // Unfavourite it.
  await star.click()
  await expect(star).toHaveAttribute("aria-pressed", "false")
  await expect(
    sidebar.getByRole("link", { name: `${title} renamed`, exact: true })
  ).toHaveCount(1)

  // Favourite again, then trashing the page drops it from favourites.
  await star.click()
  await expect(star).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Page actions" }).click()
  await page.getByRole("menuitem", { name: "Move to trash" }).click()
  await page
    .getByRole("alertdialog", { name: "Move this page to trash?" })
    .getByRole("button", { name: "Move to trash" })
    .click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(
    sidebar.getByRole("link", { name: `${title} renamed`, exact: true })
  ).toHaveCount(0)
})
