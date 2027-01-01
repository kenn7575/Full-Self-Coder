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

test("find a page by title with Ctrl/Cmd+K and open it with the keyboard", async ({
  page,
}) => {
  const stamp = Date.now()
  const first = `Quickfind alpha ${stamp}`
  const second = `Quickfind beta ${stamp}`
  const firstUrl = await createNamedPage(page, first)
  const secondUrl = await createNamedPage(page, second)

  const dialog = page.getByRole("dialog", { name: "Search pages" })
  const search = dialog.getByRole("combobox", { name: "Search pages" })
  const options = dialog.getByRole("option")

  // The shortcut opens the dialog from anywhere, focused on the search field.
  await page.goto("/app")
  await page.keyboard.press("ControlOrMeta+k")
  await expect(dialog).toBeVisible()
  await expect(search).toBeFocused()

  // Typing filters by title; every word must match.
  await search.fill(`quickfind ${stamp}`)
  await expect(options).toHaveCount(2)
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "true")
  await search.fill(`beta ${stamp}`)
  await expect(options).toHaveCount(1)
  await expect(options.first()).toHaveText(second)

  // No match says so.
  await search.fill(`nothing-matches-${stamp}`)
  await expect(options).toHaveCount(0)
  await expect(dialog.getByRole("status")).toHaveText(
    "No pages match your search."
  )

  // Arrow keys move the highlight; Enter opens the highlighted page.
  await search.fill(`quickfind ${stamp}`)
  await page.keyboard.press("ArrowDown")
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true")
  await expect(search).toHaveAttribute(
    "aria-activedescendant",
    (await options.nth(1).getAttribute("id"))!
  )
  await page.keyboard.press("Enter")
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`${secondUrl}$`))

  // Escape closes it; reopening starts with an empty query.
  await page.keyboard.press("ControlOrMeta+k")
  await expect(search).toHaveValue("")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()

  // The sidebar button opens it too, and a click opens a result.
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "Search" })
    .click()
  await search.fill(first)
  await options.filter({ hasText: first }).click()
  await expect(page).toHaveURL(new RegExp(`${firstUrl}$`))
})

test("find a page by the text in its blocks and see where it matched", async ({
  page,
}) => {
  const stamp = Date.now()
  const title = `Blocksearch page ${stamp}`
  const url = await createNamedPage(page, title)

  // Enter in the title started the first block; write the text to search
  // for (formatting aside) there.
  const content = page.getByRole("region", { name: "Page content" })
  await expect(
    content.getByRole("textbox", { name: "Text block" })
  ).toBeFocused()
  await page.keyboard.type(`Agenda: **ship** the zebra${stamp} launch`)
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")

  const dialog = page.getByRole("dialog", { name: "Search pages" })
  const search = dialog.getByRole("combobox", { name: "Search pages" })
  const options = dialog.getByRole("option")

  await page.goto("/app")
  await page.keyboard.press("ControlOrMeta+k")

  // Words from the block text find the page, shown with the matching text.
  await search.fill(`ship zebra${stamp}`)
  await expect(options).toHaveCount(1)
  await expect(options.first()).toContainText(title)
  await expect(options.first()).toContainText(
    `Agenda: ship the zebra${stamp} launch`
  )

  // Text that appears nowhere still says so.
  await search.fill(`zebra${stamp} nowhere`)
  await expect(dialog.getByRole("status")).toHaveText(
    "No pages match your search."
  )

  // Enter opens the page found by its text.
  await search.fill(`zebra${stamp}`)
  await expect(options).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`${url}$`))
})
