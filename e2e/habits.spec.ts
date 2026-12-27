import { expect, test } from "./app"

test("adds a check habit from its examples and marks it done", async ({ app, page }) => {
  await app.openHome()
  await page.getByRole("link", { name: app.t("nav.habits") }).click()
  await expect(page.getByRole("heading", { name: app.t("habits.title") })).toBeVisible()

  await page.getByRole("button", { name: app.t("habits.add") }).click()
  await page.getByRole("button", { name: new RegExp(app.t("habits.kind.check")) }).click()
  const example = app.t("habits.examples.check").split("|")[0]
  await page.getByRole("button", { name: example, exact: true }).click()
  await page.getByRole("button", { name: app.t("habits.save") }).click()

  const card = page.getByRole("heading", { name: example, exact: true })
  await expect(card).toBeVisible()
  await page.getByRole("button", { name: app.t("habits.markDone") }).click()
  await expect(page.getByRole("button", { name: app.t("habits.doneToday") })).toBeVisible()
  await expect(page.getByText(app.t("habits.streak", { count: 1 }))).toBeVisible()
})
