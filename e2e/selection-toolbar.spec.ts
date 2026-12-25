import { expect, test } from "@playwright/test"

test.use({ storageState: "e2e/.auth/user.json" })

test("selecting text shows a toolbar that formats and links it", async ({
  page,
}) => {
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
  await page.keyboard.type("Hello world")

  // No selection, no toolbar.
  const toolbar = page.getByRole("toolbar", { name: "Text formatting" })
  await expect(toolbar).toBeHidden()

  // Select "world".
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft")
  await expect(toolbar).toBeVisible()
  const bold = toolbar.getByRole("button", { name: "Bold" })
  const italic = toolbar.getByRole("button", { name: "Italic" })
  await expect(bold).toHaveAttribute("aria-pressed", "false")

  await bold.click()
  await expect(block).toHaveValue("Hello **world**")
  await expect(block).toBeFocused()
  await expect(bold).toHaveAttribute("aria-pressed", "true")

  await italic.click()
  await expect(block).toHaveValue("Hello **_world_**")
  await expect(italic).toHaveAttribute("aria-pressed", "true")

  // Bold again takes it off, keeping the italic.
  await bold.click()
  await expect(block).toHaveValue("Hello _world_")
  await expect(bold).toHaveAttribute("aria-pressed", "false")

  // Code wraps the selection too.
  await toolbar.getByRole("button", { name: "Code" }).click()
  await expect(block).toHaveValue("Hello _`world`_")
  await toolbar.getByRole("button", { name: "Code" }).click()
  await expect(block).toHaveValue("Hello _world_")

  // Link asks for a URL; Escape backs out without changing anything.
  await toolbar.getByRole("button", { name: "Link" }).click()
  const url = toolbar.getByRole("textbox", { name: "Link URL" })
  await expect(url).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(url).toBeHidden()
  await expect(block).toBeFocused()
  await expect(block).toHaveValue("Hello _world_")

  // A bad URL is refused; a good one links the selection.
  await expect(toolbar).toBeVisible()
  await toolbar.getByRole("button", { name: "Link" }).click()
  await url.fill("javascript:alert(1)")
  await url.press("Enter")
  await expect(url).toHaveAttribute("aria-invalid", "true")
  await expect(block).toHaveValue("Hello _world_")
  await url.fill("example.com")
  await url.press("Enter")
  await expect(block).toHaveValue("Hello _[world](example.com)_")
  await expect(block).toBeFocused()
  await expect(toolbar).toBeHidden()

  // Collapsing a selection hides the toolbar.
  await page.keyboard.press("Shift+Home")
  await expect(toolbar).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(toolbar).toBeHidden()

  // Ctrl/Cmd+K opens the link field from the keyboard; Escape backs out.
  await page.keyboard.press("End")
  await page.keyboard.type(" more")
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft")
  await page.keyboard.press("ControlOrMeta+k")
  await expect(url).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(block).toBeFocused()
  await page.keyboard.press("ControlOrMeta+k")
  await expect(url).toBeFocused()
  await page.keyboard.type("a.io")
  await page.keyboard.press("Enter")
  await expect(block).toHaveValue("Hello _[world](example.com)_ [more](a.io)")
  await expect(block).toBeFocused()

  // The formatting is saved.
  await page.getByRole("textbox", { name: "Page title" }).focus()
  await expect(content).toHaveAttribute("aria-busy", "false")
  await page.reload()
  await expect(block).toHaveValue("Hello _[world](example.com)_ [more](a.io)")
})
