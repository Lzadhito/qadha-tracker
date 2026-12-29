import { spawn, type ChildProcess } from "node:child_process"
import { appendFileSync, cpSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Page } from "@playwright/test"
import { expect, test, type App } from "./app"
import type { SupabaseStub } from "./supabase-stub"

// Loads the app once online and waits until the whole shell is cached.
async function installShell(app: App) {
  await app.openHome()
  await app.expectRemaining("subuh", 10)
  await app.page.evaluate(() => navigator.serviceWorker.ready)
}

async function goOffline(app: App, supabase: SupabaseStub) {
  supabase.offline = true
  await app.page.context().setOffline(true)
}

async function goOnline(app: App, supabase: SupabaseStub) {
  supabase.offline = false
  await app.page.context().setOffline(false)
}

test("starts offline with the last known counts", async ({ app, page, supabase }) => {
  await installShell(app)
  await goOffline(app, supabase)
  await page.goto("/")
  await expect(app.heading("habits.title")).toBeVisible()
  await page.getByRole("link", { name: app.t("nav.qadha") }).click()
  await expect(app.homeTitle()).toBeVisible()
  await app.expectRemaining("subuh", 10)
})

test("opens a deep link offline", async ({ app, page, supabase }) => {
  await installShell(app)
  await goOffline(app, supabase)
  await page.goto("/settings/about")
  await expect(app.heading("about.title")).toBeVisible()
})

test("logs and undoes offline, then syncs each log once", async ({ app, page, supabase }) => {
  await installShell(app)
  await goOffline(app, supabase)
  await app.logButton("subuh").click()
  await app.logButton("subuh").click()
  await app.logButton("isya").click()
  await app.undoButton("isya").click()
  await app.expectPending(2)

  await page.reload()
  await app.expectPending(2)
  await app.expectRemaining("subuh", 8)
  await app.expectTodayCount("subuh", 2)
  expect(supabase.added("prayer_ledger", "qadha")).toHaveLength(0)

  await goOnline(app, supabase)
  await app.expectPending(0)
  await app.expectRemaining("subuh", 8)
  expect(supabase.added("prayer_ledger", "qadha").map((r) => r.prayer)).toEqual(["subuh", "subuh"])
})

test("undoes a synced log offline", async ({ app, supabase }) => {
  supabase.seedPrayer({ prayer: "asar", anchor: "asar", entry_type: "qadha", amount: -1, logged_at: "2026-03-12T08:00:00Z" })
  await installShell(app)
  await app.expectTodayCount("asar", 1)
  await goOffline(app, supabase)
  await app.undoButton("asar").click()
  await app.expectTodayCount("asar", 0)
  await app.expectRemaining("asar", 10)
  await goOnline(app, supabase)
  await expect.poll(() => supabase.added("prayer_ledger", "qadha").length).toBe(0)
  await app.expectPending(0)
})

test.describe("a new deploy", () => {
  let dir: string
  let server: ChildProcess

  test.beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "qadha-deploy-"))
    cpSync("build/client", dir, { recursive: true })
  })
  test.afterEach(() => {
    server.kill()
    rmSync(dir, { recursive: true, force: true })
  })

  // Opens the app under the control of the first deploy's worker.
  async function openFirstDeploy(app: App, page: Page, port: number) {
    server = spawn("bun", ["scripts/serve.mjs"], { env: { ...process.env, SERVE_DIR: dir, PORT: String(port) } })
    const url = `http://localhost:${port}/`
    await expect.poll(() => fetch(url).then((r) => r.ok, () => false)).toBe(true)
    await page.goto(`${url}log`)
    await expect(app.homeTitle()).toBeVisible()
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await expect(app.homeTitle()).toBeVisible()
    return url
  }
  const deployNext = () => appendFileSync(join(dir, "sw.js"), "\n// next deploy")
  const waiting = (page: Page) =>
    page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)

  test("is found when the open app comes back into view, and waits for Reload", async ({ app, page }, testInfo) => {
    await openFirstDeploy(app, page, 4300 + testInfo.workerIndex)
    await app.homeTitle().click()
    let loads = 0
    page.on("load", () => loads++)

    deployNext()
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
    await expect(page.getByText(app.t("common.updateAvailable"))).toBeVisible()
    expect(loads).toBe(0)
    await app.button("common.reload").click()
    await expect.poll(() => loads).toBe(1)
    await expect(app.homeTitle()).toBeVisible()
    expect(await waiting(page)).toBe(false)
  })

  test("is applied by itself when the app was just opened", async ({ app, page }, testInfo) => {
    await openFirstDeploy(app, page, 4500 + testInfo.workerIndex)
    deployNext()
    let loads = 0
    page.on("load", () => loads++)
    await page.reload()
    await expect.poll(() => loads).toBe(2)
    await expect(app.homeTitle()).toBeVisible()
    expect(await waiting(page)).toBe(false)
    await page.waitForTimeout(1000)
    expect(loads).toBe(2) // and only once
  })

  test("is applied at once on a page this build does not have", async ({ app, page }, testInfo) => {
    const port = 4400 + testInfo.workerIndex
    const url = await openFirstDeploy(app, page, port)

    deployNext()
    let loads = 0
    page.on("load", () => loads++)
    await page.goto(`${url}a-page-from-the-next-deploy`)
    await expect.poll(() => loads).toBe(2)
    await expect(page.getByText(app.t("common.notFound"))).toBeVisible()
    expect(await waiting(page)).toBe(false)
    await page.waitForTimeout(1000)
    expect(loads).toBe(2) // no reload loop when the page really does not exist
  })
})
