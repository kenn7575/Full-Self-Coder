import { expect, type Page, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

async function newPageWithBlocks(page: Page, lines: string[]) {
  await page.goto("/app")
  await page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("button", { name: "New page" })
    .click()
  await expect(page).toHaveURL(/\/app\/p\/[^/]+$/)
  const title = page.getByRole("textbox", { name: "Page title" })
  await title.fill(`Keys ${Date.now()}`)
  await title.press("Enter")
  const blocks = page.getByRole("textbox", { name: "Text block" })
  for (const [i, line] of lines.entries()) {
    if (i > 0) await page.keyboard.press("Enter")
    await expect(blocks).toHaveCount(i + 1)
    await expect(blocks.nth(i)).toBeFocused()
    await page.keyboard.type(line)
  }
  return blocks
}

function settled(page: Page) {
  return expect(
    page.getByRole("region", { name: "Page content" })
  ).toHaveAttribute("aria-busy", "false")
}

function caret(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLTextAreaElement
    return el.selectionStart
  })
}

test("arrow keys move the caret between blocks", async ({ page }) => {
  const blocks = await newPageWithBlocks(page, ["Alpha", "Beta", "Gamma"])

  // Up from the last block's first line goes to the end of the one above.
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBe(4)
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(0)).toBeFocused()

  // Down goes to the start of the block below.
  await page.keyboard.press("ArrowDown")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBe(0)

  // Left at the very start goes to the end of the previous block…
  await page.keyboard.press("ArrowLeft")
  await expect(blocks.nth(0)).toBeFocused()
  expect(await caret(page)).toBe(5)
  // …and Right at the very end goes to the start of the next.
  await page.keyboard.press("ArrowRight")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBe(0)

  // Within a block the caret moves as usual.
  await page.keyboard.press("ArrowRight")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBe(1)

  // Nothing above the first block or below the last: focus stays.
  await blocks.nth(0).focus()
  await page.keyboard.press("Home")
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(0)).toBeFocused()
  await blocks.nth(2).focus()
  await page.keyboard.press("End")
  await page.keyboard.press("ArrowDown")
  await expect(blocks.nth(2)).toBeFocused()
})

test("ArrowUp moves within a wrapped line before leaving the block", async ({
  page,
}) => {
  const long = "word ".repeat(80).trim()
  const blocks = await newPageWithBlocks(page, ["Above", long])

  // The caret is on the last row of a wrapped line: Up stays in the block.
  await page.keyboard.press("End")
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBeGreaterThan(0)

  // From the top row, Up carries on into the block above.
  await page.keyboard.press("Control+Home")
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(0)).toBeFocused()
})

test("arrow keys step over a divider", async ({ page }) => {
  const blocks = await newPageWithBlocks(page, ["Above"])
  await page.keyboard.press("Enter")
  await expect(blocks).toHaveCount(2)
  await expect(blocks.nth(1)).toBeFocused()
  await page.keyboard.type("---")
  const divider = page.getByRole("group", { name: "Divider" })
  await expect(divider).toHaveCount(1)
  await expect(blocks.nth(1)).toBeFocused()
  await page.keyboard.type("Below")
  await expect(blocks).toHaveCount(2)

  await page.keyboard.press("Home")
  await page.keyboard.press("ArrowUp")
  await expect(divider).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(blocks.nth(0)).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(divider).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(blocks.nth(1)).toBeFocused()
})

test("Enter splits a block at the caret and Backspace joins it back", async ({
  page,
}) => {
  const blocks = await newPageWithBlocks(page, ["Hello world"])

  // Enter in the middle moves the rest of the text into a new block.
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("Enter")
  await expect(blocks).toHaveCount(2)
  await expect(blocks.nth(0)).toHaveValue("Hello")
  await expect(blocks.nth(1)).toHaveValue(" world")
  await expect(blocks.nth(1)).toBeFocused()
  expect(await caret(page)).toBe(0)
  await settled(page)

  await page.reload()
  await expect(blocks).toHaveCount(2)
  await expect(blocks.nth(0)).toHaveValue("Hello")
  await expect(blocks.nth(1)).toHaveValue(" world")

  // Backspace at the start of a block joins it onto the one above.
  await blocks.nth(1).focus()
  await page.keyboard.press("Home")
  await page.keyboard.press("Backspace")
  await expect(blocks).toHaveCount(1)
  await expect(blocks.nth(0)).toHaveValue("Hello world")
  await expect(blocks.nth(0)).toBeFocused()
  expect(await caret(page)).toBe(5)
  await settled(page)

  await page.reload()
  await expect(blocks).toHaveCount(1)
  await expect(blocks.nth(0)).toHaveValue("Hello world")
})
