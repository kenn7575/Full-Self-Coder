import { chromium, type FullConfig } from "@playwright/test"

import { seedTestUser, TEST_USER } from "../scripts/seed-test-user.mjs"

// Seeds the test user, signs in through the form and saves the session.
export default async function globalSetup(config: FullConfig) {
  const { baseURL, channel } = config.projects[0].use
  if (!baseURL) throw new Error("baseURL is required for e2e global setup")

  await seedTestUser(baseURL)

  const browser = await chromium.launch({ channel })
  try {
    const page = await browser.newPage({ baseURL })
    await page.goto("/sign-in")
    await page.getByLabel("Test email").fill(TEST_USER.email)
    await page.getByLabel("Test password").fill(TEST_USER.password)
    await page.getByRole("button", { name: "Sign in as test user" }).click()
    await page.waitForURL("**/app")
    await page.context().storageState({ path: "e2e/.auth/user.json" })
  } finally {
    await browser.close()
  }
}
