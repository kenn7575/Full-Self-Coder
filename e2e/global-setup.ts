import { chromium, type FullConfig, request } from "@playwright/test"

import { seedTestUser, TEST_USER } from "../scripts/seed-test-user.mjs"

/**
 * A second test user for specs that change per-user state every other spec
 * can see (like the active workspace). Specs run in parallel, so doing that
 * with the shared test user would break whatever else is running.
 */
export const SWITCHER_USER = {
  email: "e2e-switcher@fsc.test",
  password: "e2e-switcher-password-123",
  name: "Switcher User",
}
export const SWITCHER_STORAGE_STATE = "e2e/.auth/switcher.json"

// Seeds the test users, signs them in and saves their sessions.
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

  await signInSwitcherUser(baseURL)
}

/** Signs up (or, if it already exists, signs in) the switcher user. */
async function signInSwitcherUser(baseURL: string) {
  // better-auth rejects requests without a matching origin.
  const context = await request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL },
  })
  try {
    // Signing up also signs in.
    const signUp = await context.post("/api/auth/sign-up/email", {
      data: SWITCHER_USER,
    })
    if (!signUp.ok()) {
      const signIn = await context.post("/api/auth/sign-in/email", {
        data: { email: SWITCHER_USER.email, password: SWITCHER_USER.password },
      })
      if (!signIn.ok()) {
        throw new Error(
          `Signing in the switcher user failed (${signIn.status()}): ${await signIn.text()}`
        )
      }
    }
    await context.storageState({ path: SWITCHER_STORAGE_STATE })
  } finally {
    await context.dispose()
  }
}
