import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { readHostTarget } from './host-target.js'

/** The opened market surface and the selectors every spec shares. */
export interface Market {
  page: Page
  /** The workspace root: one tab row and the active panel. */
  workspace: Locator
  /** The Market tab's suite cards. */
  cards: Locator
}

/**
 * Close the dialogs a fresh host opens before the shell is usable.
 *
 * An isolated home has no credentials yet, so the host greets it with the
 * get-started gate; the preview notice, when it appears, carries the same
 * close control. Both are host surfaces, not the market's.
 */
export async function dismissHostPrompts(page: Page): Promise<void> {
  const dialogs = page.locator('[role="dialog"]:visible')
  let quiet = 0
  let seenDialog = false
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const count = await dialogs.count()
    if (count === 0) {
      quiet += 1
      // Host 0.4.0-rc.1 mounts its "Get started" dialog after first paint. Wait
      // up to 4.8s for it to appear; after a close, two quiet reads (0.6s) suffice.
      if (quiet >= (seenDialog ? 2 : 16)) return
      await page.waitForTimeout(300)
      continue
    }
    seenDialog = true
    quiet = 0
    const dialog = dialogs.last()
    const close = dialog.getByRole('button', { name: 'Close' })
    const proceed = dialog.getByRole('button', { name: /continue/i })
    const control = (await close.count()) > 0 ? close.first() : (await proceed.count()) > 0 ? proceed.first() : undefined
    if (control === undefined) {
      const title = await dialog.getAttribute('aria-label')
      throw new Error(`host dialog "${title ?? 'unknown'}" has no close control; the suite cannot reach the shell`)
    }
    try {
      await control.click({ timeout: 5_000 })
    } catch {
      // Transient host prompt closed or re-rendered while clicking; re-check visible dialogs.
    }
    await page.waitForTimeout(400)
  }
  throw new Error('the host kept a prompt dialog open after 48 close attempts')
}

/**
 * Click a control after clearing any host onboarding dialog. Starting with host
 * 0.4.0-rc.1 the "Get started" dialog can mount a second after first paint, after
 * a quiet `dismissHostPrompts` pass already returned; retry the click after
 * dismissing again so the suite does not depend on that mount timing.
 */
export async function clickDismissingHostPrompts(page: Page, target: Locator): Promise<void> {
  let lastError: unknown
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await dismissHostPrompts(page)
    try {
      await target.click({ timeout: 2_000 })
      return
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

/**
 * Reach the market: open Settings from the account menu, then the Agent
 * Plugins section, and wait for the workspace to mount.
 */
async function openMarket(page: Page): Promise<void> {
  await page.goto(readHostTarget().url)
  await page.waitForLoadState('load')
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  await clickDismissingHostPrompts(page, page.getByRole('button', { name: 'Account menu' }))
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).waitFor()
  await page.getByRole('button', { name: 'Agent Plugins' }).click()
  await page.locator('[data-agent-plugins-workspace]').waitFor()
}

/**
 * The suite's one local source is seeded by `e2e/host.mjs`; nothing is
 * installed. Each spec opens the same surface and asserts one behaviour.
 */
export const test = base.extend<{ market: Market }>({
  market: async ({ page }, use) => {
    await openMarket(page)
    const workspace = page.locator('[data-agent-plugins-workspace]')
    await use({ page, workspace, cards: workspace.locator('[data-resource-surface="market"]') })
  }
})

export { expect }
