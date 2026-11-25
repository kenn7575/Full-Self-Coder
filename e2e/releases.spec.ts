import { expect, test } from "@playwright/test"

test("releases page lists releases or a friendly empty/error state", async ({
  page,
}) => {
  await page.goto("/releases")
  await expect(
    page.getByRole("heading", { level: 1, name: "Releases" })
  ).toBeVisible()

  const item = page.getByTestId("release-item").first()
  const empty = page.getByText("No releases yet.")
  const error = page.getByText("Couldn't load releases right now.")
  await expect(item.or(empty).or(error).first()).toBeVisible()
})
