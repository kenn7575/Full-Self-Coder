import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("signed-in user sees the app page", async ({ page }) => {
  await page.goto("/app")
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByText("E2E User").first()).toBeVisible()
})
