import { expect, type Page, test } from "@playwright/test"

import { SWITCHER_STORAGE_STATE } from "./global-setup"

// The active workspace is stored per user, so switching it would change
// what every other spec sees in the sidebar while they run in parallel.
// These tests use their own user (created in global setup) instead of the
// shared e2e user.
test.use({ storageState: SWITCHER_STORAGE_STATE })
// Both tests change the switcher user's active workspace.
test.describe.configure({ mode: "serial" })

const PERSONAL = "Switcher's workspace"

function switcher(page: Page) {
  return page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: /^Switch workspace/ })
}

test("sidebar header shows the active workspace", async ({ page }) => {
  await page.goto("/app")
  await expect(switcher(page)).toBeVisible()
  await expect(switcher(page)).toContainText(/\S/)
})

test("create a workspace, then switch back with the keyboard", async ({
  page,
}) => {
  const name = `Team ${Date.now()}`

  await page.goto("/app")
  await switcher(page).click()
  await page.getByRole("menuitem", { name: "Create workspace" }).click()
  await expect(page).toHaveURL(/\/app\/workspaces\/new$/)

  // A blank name is rejected with an inline error.
  await page.getByRole("button", { name: "Create workspace" }).click()
  await expect(page.getByText("Enter a workspace name.")).toBeVisible()

  await page.getByLabel("Workspace name").fill(name)
  await page.getByRole("button", { name: "Create workspace" }).click()

  // The new workspace becomes the active one.
  await expect(page).toHaveURL(/\/app$/)
  await expect(switcher(page)).toContainText(name)

  // Switch back to the personal workspace using only the keyboard.
  await switcher(page).focus()
  await page.keyboard.press("Enter")
  const personal = page.getByRole("menuitemradio", { name: PERSONAL })
  await expect(personal).toBeVisible()
  await expect(
    page.getByRole("menuitemradio", { name, checked: true })
  ).toBeVisible()
  await personal.focus()
  await page.keyboard.press("Enter")

  await expect(switcher(page)).toContainText(PERSONAL)

  // The choice persists across reloads.
  await page.reload()
  await expect(switcher(page)).toContainText(PERSONAL)
})
