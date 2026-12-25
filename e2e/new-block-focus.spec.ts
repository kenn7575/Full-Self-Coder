import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

// Regression: a new block used to grab focus when its save came back, even
// if focus had moved on meanwhile, closing a menu opened in the gap.
test("a new block doesn't steal focus from a menu opened while it saves", async ({
  page,
}) => {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const pageUrl = page.url()

  // Hold Server Action responses back so the menu opens before they land.
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  const landed: Promise<void>[] = []
  await page.route(pageUrl, (route) => {
    if (!route.request().headers()["next-action"]) return route.fallback()
    const done = (async () => {
      const response = await route.fetch()
      await held
      await route.fulfill({ response })
    })()
    landed.push(done)
    return done
  })

  const blocks = page.getByRole("textbox", { name: "Text block" })
  const title = page.getByRole("textbox", { name: "Page title" })
  await title.fill(`Focus race ${Date.now()}`)
  await title.press("Enter")

  await page.getByRole("button", { name: "Page actions" }).click()
  const addSubPage = page.getByRole("menuitem", { name: "Add sub-page" })
  await expect(addSubPage).toBeVisible()

  release()
  await expect(blocks).toHaveCount(1)
  await Promise.all(landed)
  await page.unroute(pageUrl)

  // The block was added, but the open menu kept focus.
  await expect(blocks.first()).not.toBeFocused()
  await expect(addSubPage).toBeVisible()
  await addSubPage.click()
  await expect(page).not.toHaveURL(pageUrl)
})
