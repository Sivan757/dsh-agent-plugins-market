import { expect, test } from '@playwright/test'
import { readHostTarget } from './support/host-target.js'
import { clickDismissingHostPrompts } from './support/market.js'

/**
 * Host Plugin Manager integration for `dsh-agent-plugins-market`:
 * 1. Bundle overview renders `docs/DETAIL.md` hero image cleanly instead of dumping `README.md`.
 * 2. Top-level bundle detail renders zero `[data-plugin-config]` blocks (all config is folded inside rows).
 * 3. Component list renders 6 rows (5 active by default, 1 disabled by default).
 * 4. Opening Market Core & Auto Translation rows shows their scoped configuration panels cleanly.
 * 5. Toggling Session Presets OFF and back ON updates `/api/agent-plugins/capabilities` live without error.
 */
test('plugin manager shows hero detail, 6 decoupled components, folded row config, and live toggle', async ({ page }) => {
  const baseUrl = readHostTarget().url
  await page.goto(baseUrl)
  await page.waitForLoadState('load')

  // Open Plugins panel from left navigation rail.
  await clickDismissingHostPrompts(page, page.getByRole('button', { name: 'Plugins' }).first())
  const pkgCard = page.locator('[data-plugin-package="dsh-agent-plugins-market"]')
  await expect(pkgCard).toBeVisible()
  await pkgCard.locator('button').first().click()

  const bundleDetail = page.locator('[data-plugin-detail="dsh-agent-plugins-market"]')
  await expect(bundleDetail).toBeVisible()

  // Host 0.4.0-rc.1 splits the detail into Settings and Overview tabs; earlier hosts
  // show both hero and component list at once. Select the tab when it exists.
  const overviewTab = bundleDetail.getByRole('tab', { name: 'Overview' })
  const hasDetailTabs = (await overviewTab.count()) > 0
  if (hasDetailTabs) await overviewTab.click()

  await test.step('renders hero image instead of full README and has no top-level bundle config', async () => {
    const heroImg = bundleDetail.locator('img[src*="preview"]')
    await expect(heroImg).toBeVisible()
    await expect.poll(async () => heroImg.evaluate(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true)
    await expect(bundleDetail.getByRole('heading', { name: 'Agent Plugins', exact: true })).toBeVisible()
    // Full README sections like "What it is" or raw markdown tables must NOT appear on the bundle detail page.
    await expect(bundleDetail.getByText('What it is', { exact: true })).toHaveCount(0)
    await expect(bundleDetail.locator('[data-plugin-config]')).toHaveCount(0)
  })

  if (hasDetailTabs) await bundleDetail.getByRole('tab', { name: 'Settings' }).click()

  const rowsSection = bundleDetail.locator('[data-plugin-rows]')

  await test.step('lists all 6 components with 5 enabled and 1 disabled by default', async () => {
    await expect(rowsSection.locator('li[data-plugin-row]')).toHaveCount(6)
    const coreRow = rowsSection.locator('li[data-plugin-row]').filter({ hasText: 'Agent Plugins' }).first()
    await expect(coreRow).toBeVisible()
    await expect(coreRow).not.toHaveAttribute('data-state', 'off')

    for (const mod of ['dsh-agent-plugins-market/presets', 'dsh-agent-plugins-market/agent-roles', 'dsh-agent-plugins-market/translation', 'dsh-agent-plugins-market/assistant']) {
      const row = rowsSection.locator('li[data-plugin-row]').filter({ hasText: mod }).first()
      await expect(row).toBeVisible()
      await expect(row).not.toHaveAttribute('data-state', 'off')
    }

    const autoUpdateRow = rowsSection.locator('li[data-plugin-row]').filter({ hasText: 'dsh-agent-plugins-market/auto-update' }).first()
    await expect(autoUpdateRow).toBeVisible()
    await expect(autoUpdateRow).toHaveAttribute('data-state', 'off')
  })

  await test.step('Market Core row opens slim core config without legacy feature switches', async () => {
    const coreRow = rowsSection.locator('li[data-plugin-row]').filter({ hasText: 'Agent Plugins' }).first()
    await coreRow.getByRole('button', { name: /Configure Agent Plugins/i }).click()

    const rowDetail = page.locator('[data-plugin-row-detail="dsh-agent-plugins-market#dsh-agent-plugins-market"]')
    await expect(rowDetail).toBeVisible()
    await expect(rowDetail.getByText('Download route', { exact: true })).toBeVisible()
    await expect(rowDetail.getByText('Project layouts', { exact: true })).toBeVisible()
    await expect(rowDetail.getByText('Auto-translate', { exact: true })).toHaveCount(0)
    await expect(rowDetail.getByText('Agent presets', { exact: true })).toHaveCount(0)
    await expect(rowDetail.getByText('Experience feedback', { exact: true })).toHaveCount(0)
    await expect(rowDetail.getByText('Background source updates', { exact: true })).toHaveCount(0)

    await rowDetail.locator('button[aria-label^="Back to"]').first().click()
    await expect(bundleDetail).toBeVisible()
  })

  await test.step('Auto Translation row opens translation cache config', async () => {
    const translationRow = rowsSection.locator('li[data-plugin-row]').filter({ hasText: 'dsh-agent-plugins-market/translation' }).first()
    await translationRow.getByRole('button', { name: /Configure Auto Translation/i }).click()

    const rowDetail = page.locator('[data-plugin-row-detail="dsh-agent-plugins-market#market-translation"]')
    await expect(rowDetail).toBeVisible()
    await expect(rowDetail.getByRole('button', { name: 'Reset cache' })).toBeVisible()

    await rowDetail.locator('button[aria-label^="Back to"]').first().click()
    await expect(bundleDetail).toBeVisible()
  })

  await test.step('toggling Session Presets updates live capabilities and restores cleanly', async () => {
    const presetsRow = rowsSection.locator('li[data-plugin-row]').filter({ hasText: 'dsh-agent-plugins-market/presets' }).first()
    const presetsSwitch = presetsRow.getByRole('switch')
    await expect(presetsSwitch).toHaveAttribute('aria-checked', 'true')

    const readCaps = async () =>
      page.evaluate(async () => {
        const res = await fetch('/api/agent-plugins/capabilities')
        return (await res.json()) as { presets: boolean; translation: boolean; assistant: boolean }
      })

    try {
      await presetsSwitch.click()
      await expect(presetsRow).toHaveAttribute('data-state', 'off')
      await expect.poll(async () => (await readCaps()).presets).toBe(false)
    } finally {
      if ((await presetsSwitch.getAttribute('aria-checked')) !== 'true') {
        await presetsSwitch.click()
      }
      await expect(presetsRow).not.toHaveAttribute('data-state', 'off')
      await expect.poll(async () => (await readCaps()).presets).toBe(true)
    }
  })
})
