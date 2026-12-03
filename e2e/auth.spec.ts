import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("signed-in user sees the app page", async ({ page }) => {
  await page.goto("/app")
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByText("E2E User").first()).toBeVisible()
})

test("signed-in user has a personal workspace", async ({ page }) => {
  await page.goto("/app")
  const workspaces = page.getByRole("region", { name: "Workspaces" })
  await expect(workspaces).toBeVisible()
  const item = workspaces.getByRole("listitem").filter({
    hasText: "E2E's workspace",
  })
  await expect(item).toHaveCount(1)
  await expect(item).toContainText("Owner")
})

test("app header links to the releases page", async ({ page }) => {
  await page.goto("/app")
  const nav = page.getByRole("navigation", { name: "Main" })
  await nav.getByRole("link", { name: "Releases" }).click()
  await expect(page).toHaveURL(/\/releases$/)
  await expect(
    page.getByRole("heading", { level: 1, name: "Releases" })
  ).toBeVisible()
})
