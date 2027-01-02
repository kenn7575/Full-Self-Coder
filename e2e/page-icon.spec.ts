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
}

test("add, change and remove a page's emoji icon", async ({ page }) => {
  const title = `Icon ${Date.now()}`
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  const treeLink = sidebar
    .getByRole("navigation", { name: "Pages" })
    .getByRole("link", { name: title, exact: true })
  const picker = page.getByRole("dialog", { name: "Page icon" })

  await createNamedPage(page, title)
  await expect(treeLink.getByTestId("page-icon")).toHaveCount(0)

  // Add an icon with the keyboard.
  const addIcon = page.getByRole("button", { name: "Add icon" })
  await addIcon.focus()
  await page.keyboard.press("Enter")
  await expect(picker).toBeVisible()
  await picker.getByRole("button", { name: "Rocket" }).focus()
  await page.keyboard.press("Enter")
  await expect(picker).toBeHidden()

  const changeIcon = page.getByRole("button", { name: "Change icon" })
  await expect(changeIcon).toHaveText("🚀")
  await expect(treeLink.getByTestId("page-icon")).toHaveText("🚀")

  // It survives a reload.
  await page.reload()
  await expect(changeIcon).toHaveText("🚀")
  await expect(treeLink.getByTestId("page-icon")).toHaveText("🚀")

  // Change it; the current icon is marked as selected.
  await changeIcon.click()
  await expect(picker.getByRole("button", { name: "Rocket" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await picker.getByRole("button", { name: "Light bulb" }).click()
  await expect(changeIcon).toHaveText("💡")
  await expect(treeLink.getByTestId("page-icon")).toHaveText("💡")

  // Remove it.
  await changeIcon.click()
  await picker.getByRole("button", { name: "Remove icon" }).click()
  await expect(addIcon).toBeVisible()
  await expect(treeLink.getByTestId("page-icon")).toHaveCount(0)
  await page.reload()
  await expect(addIcon).toBeVisible()
})

test("Escape closes the icon picker without changing the icon", async ({
  page,
}) => {
  await createNamedPage(page, `Icon escape ${Date.now()}`)
  await page.getByRole("button", { name: "Add icon" }).click()
  const picker = page.getByRole("dialog", { name: "Page icon" })
  await expect(picker).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(picker).toBeHidden()
  await expect(page.getByRole("button", { name: "Add icon" })).toBeFocused()
})
