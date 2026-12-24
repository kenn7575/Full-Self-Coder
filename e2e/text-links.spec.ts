import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("links in text: paste a URL over a selection, open it by click or Alt+Enter", async ({
  page,
  context,
}) => {
  // Keep the test offline: answer the link target locally.
  await context.route("https://example.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Example</p>" })
  )

  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  await page.getByRole("button", { name: "Start writing" }).click()
  const content = page.getByRole("region", { name: "Page content" })
  const block = content.getByRole("textbox", { name: "Text block" })
  await expect(block).toBeFocused()
  await page.keyboard.type("Read the docs today")

  // Select "docs" and paste a URL over it.
  await block.evaluate((field: HTMLTextAreaElement) => {
    field.setSelectionRange(9, 13)
    const data = new DataTransfer()
    data.setData("text/plain", "https://example.com/docs")
    field.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true })
    )
  })
  await expect(block).toHaveValue(
    "Read the [docs](https://example.com/docs) today"
  )

  // Alt+Enter with the caret in the link opens it in a new tab.
  await block.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(11, 11)
  )
  const [keyPopup] = await Promise.all([
    page.waitForEvent("popup"),
    page.keyboard.press("Alt+Enter"),
  ])
  await expect(keyPopup).toHaveURL("https://example.com/docs")
  await keyPopup.close()
  await expect(block).toHaveValue(
    "Read the [docs](https://example.com/docs) today"
  )

  // Out of editing, the link shows as a link, and clicking it opens it.
  await page.getByRole("textbox", { name: "Page title" }).focus()
  const formatted = content.locator("[data-marks]")
  await expect(formatted).toHaveText("Read the docs today")
  const link = formatted.locator("a")
  await expect(link).toHaveText("docs")
  await expect(link).toHaveAttribute("href", "https://example.com/docs")
  await expect(content).toHaveAttribute("aria-busy", "false")

  await page.reload()
  const [clickPopup] = await Promise.all([
    page.waitForEvent("popup"),
    link.click(),
  ])
  await expect(clickPopup).toHaveURL("https://example.com/docs")
  await clickPopup.close()
  await expect(block).not.toBeFocused()

  // Clicking the rest of the block still edits it.
  await block.click({ position: { x: 4, y: 4 } })
  await expect(block).toBeFocused()
  await expect(block).toHaveValue(
    "Read the [docs](https://example.com/docs) today"
  )
})
