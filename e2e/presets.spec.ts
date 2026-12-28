import { expect, test } from './support/market.js'

/**
 * The composer's Agent preset entry and the suggestion dialog it opens.
 *
 * The suggestion itself needs a model, so the one request the dialog sends is
 * answered with a fixed suggestion: the rows, their card anatomy, and the tick
 * that decides what gets created are what this spec pins. The suite installs
 * its own copy and removes it again, so the market's state is unchanged.
 */
test('the composer preset entry suggests a preset from the installed suite', async ({ market }) => {
  const page = market.page

  await test.step('install the seeded suite', async () => {
    await market.workspace.getByRole('button', { name: 'Refresh all' }).click()
    await expect(market.cards.first()).toBeVisible()
    await page.waitForTimeout(1000)
    const card = market.cards.filter({ hasText: 'demo-suite' })
    await expect(card).toHaveCount(1)
    if ((await card.getAttribute('data-resource-state')) !== 'active') {
      await card.getByRole('button', { name: 'Install', exact: true }).click()
      const confirm = page.getByRole('dialog', { name: 'Confirm install' })
      await expect(confirm).toBeVisible()
      await confirm.getByRole('button', { name: 'Install', exact: true }).click()
      await expect(confirm).toBeHidden()
      await expect(card).toHaveAttribute('data-resource-state', 'active')
    }
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await settings.getByRole('button', { name: 'Close', exact: true }).first().click()
    await expect(settings).toBeHidden()
  })

  await test.step('the composer carries the preset entry', async () => {
    await page.locator("button[aria-label='New session']").last().click()
    await page.waitForTimeout(1500)
    const entry = page.locator("[data-slot='conversation.input.left'] button[aria-haspopup='menu']").first()
    await expect(entry).toBeVisible()
    await expect(entry).toHaveAttribute('aria-label', 'Extension presets · Default')
    await entry.click()
    await expect(page.getByRole('menuitem', { name: 'Manage presets' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Manage presets' }).click()
  })

  await test.step('the suggestion renders one card per chosen row', async () => {
    const manager = page.getByRole('dialog', { name: 'Manage extension presets' })
    await expect(manager).toBeVisible()
    // The manager is the large frame: one width and height tier shared with the
    // details it opens, not a hand-set 800x800 exception.
    const managerBox = await manager.boundingBox()
    expect(managerBox?.width ?? 0).toBeGreaterThan(840)
    expect(managerBox?.width ?? 0).toBeLessThanOrEqual(900)
    expect(managerBox?.height ?? 0).toBeGreaterThan(740)
    await expect(manager.locator('[data-resource-id]').first()).toBeVisible()
    const ids = await manager.locator('[data-resource-id]').evaluateAll(list => list.map(card => card.getAttribute('data-resource-id')))
    expect(ids.length).toBeGreaterThan(0)
    await page.route('**/api/agent-plugins/ai-preset', route =>
      route.fulfill({
        json: {
          ok: true,
          name: 'Deck',
          enabledIds: ids.slice(0, 1),
          reason: 'Covers content and export.',
          usage: { inputTokens: 10, outputTokens: 5 }
        }
      })
    )
    await manager.getByRole('button', { name: 'Suggest a preset' }).click()
    const modal = page.getByRole('dialog', { name: 'Suggest a preset' })
    await expect(modal).toBeVisible()
    await modal.getByLabel('Purpose').fill('ppt')
    // One fixed frame: the purpose field spans the dialog, not the viewport,
    // and the reserved list area holds before any answer arrives.
    const modalBox = await modal.boundingBox()
    expect(modalBox?.width ?? 0).toBeGreaterThan(600)
    expect(modalBox?.width ?? 0).toBeLessThanOrEqual(660)
    expect(modalBox?.height ?? 0).toBeGreaterThan(440)
    expect(modalBox?.height ?? 0).toBeLessThanOrEqual(500)
    const purposeBox = await modal.getByLabel('Purpose').boundingBox()
    expect(purposeBox?.width ?? 0).toBeLessThan((modalBox?.width ?? 0) - 20)
    await expect(modal.getByText('Rows the model picks land here', { exact: false })).toBeVisible()
    const initialFooterLabels = await modal.locator('[class*="footer"] button').evaluateAll(list => list.map(btn => btn.textContent?.trim() ?? ''))
    expect(initialFooterLabels).toEqual(['Cancel', 'Suggest'])
    await modal.getByRole('button', { name: 'Suggest', exact: true }).click()
    await page.waitForTimeout(1200)
    const answeredBox = await modal.boundingBox()
    expect(Math.abs((answeredBox?.height ?? 0) - (modalBox?.height ?? 0))).toBeLessThanOrEqual(2)
    const readyFooterLabels = await modal.locator('[class*="footer"] button').evaluateAll(list => list.map(btn => btn.textContent?.trim() ?? ''))
    expect(readyFooterLabels).toEqual(['Cancel', 'Create this preset'])

    const rows = modal.locator('[data-resource-id]')
    await expect(rows).toHaveCount(1)
    const row = rows.first()
    // The dialog draws the same card the manager lists: identity, description,
    // counts and source, not a bare title.
    await expect(row).toContainText('demo-suite')
    await expect(row).toContainText('v0.1.0')
    await expect(row).toContainText('user')
    await expect(row).toContainText('Fixture plugin the Web UI suite lists, opens, installs and uninstalls.')
    await expect(row).toContainText('skills 1')
    await expect(row).toContainText('e2e-fixture')
    await expect(row).toHaveAttribute('data-resource-state', 'active')
    const box = await row.boundingBox()
    expect(box?.height ?? 0).toBeGreaterThan(60)
    expect(box?.height ?? 0).toBeLessThan(240)
    // The switch is the row's keep/drop control, as on every resource list.
    await modal.getByRole('switch', { name: 'Disable demo-suite' }).click()
    await expect(row).toHaveAttribute('data-resource-state', 'disabled')
    await modal.getByRole('switch', { name: 'Enable demo-suite' }).click()
    await expect(row).toHaveAttribute('data-resource-state', 'active')
    // The card opens the manager's own detail dialog over the suggestion.
    await row.click()
    const detail = page.getByRole('dialog', { name: 'demo-suite' })
    await expect(detail).toBeVisible()
    await expect(detail.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0)
    await expect(detail.getByRole('button', { name: 'Close', exact: true })).toHaveCount(1)
    await detail.getByRole('button', { name: 'Close', exact: true }).first().click()
    await expect(detail).toBeHidden()
    await expect(modal.getByRole('button', { name: 'Create this preset' })).toBeEnabled()
    // The dialog header's close control and the footer's Cancel share one label;
    // the footer action is the one this spec presses.
    await modal.getByRole('button', { name: 'Cancel' }).last().click()
    await expect(modal).toBeHidden()

    // Save a temporary preset and verify compact Delete ConfirmModal offers Cancel + Delete preset.
    await manager.getByRole('button', { name: 'Save as a new preset' }).click()
    await page.getByRole('menuitem', { name: 'Save as a new preset' }).click()
    const saveModal = page.getByRole('dialog', { name: 'Save preset' })
    await expect(saveModal).toBeVisible()
    await saveModal.getByLabel('Preset name').fill('TempPreset')
    await saveModal.getByRole('button', { name: 'Save preset', exact: true }).click()
    await expect(saveModal).toBeHidden()

    await manager.getByRole('button', { name: 'TempPreset', exact: true }).hover()
    await manager.getByRole('button', { name: 'Delete preset TempPreset' }).click()
    const deleteConfirm = page.getByRole('dialog', { name: 'Delete preset' })
    await expect(deleteConfirm).toBeVisible()
    const deleteBox = await deleteConfirm.boundingBox()
    expect(deleteBox?.width ?? 0).toBeLessThan(520)
    expect(deleteBox?.height ?? 0).toBeLessThan(400)
    const deleteFooterLabels = await deleteConfirm.locator('[class*="footer"] button').evaluateAll(list => list.map(btn => btn.textContent?.trim() ?? ''))
    expect(deleteFooterLabels).toEqual(['Cancel', 'Delete preset'])
    await deleteConfirm.getByRole('button', { name: 'Cancel', exact: true }).last().click()
    await expect(deleteConfirm).toBeHidden()

    await manager.getByRole('button', { name: 'TempPreset', exact: true }).hover()
    await manager.getByRole('button', { name: 'Delete preset TempPreset' }).click()
    await expect(deleteConfirm).toBeVisible()
    await deleteConfirm.getByRole('button', { name: 'Delete preset', exact: true }).last().click()
    await expect(deleteConfirm).toBeHidden()

    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
  })

  await test.step('uninstall the suite again', async () => {
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Agent Plugins' }).click()
    await expect(market.workspace).toBeVisible()
    await market.cards.filter({ hasText: 'demo-suite' }).locator('[data-card-open]').click()
    const detail = page.getByRole('dialog', { name: 'demo-suite' })
    await detail.getByRole('button', { name: 'Uninstall', exact: true }).click()
    const risk = page.getByRole('dialog', { name: 'Uninstall plugin' })
    await risk.getByRole('checkbox').check()
    await risk.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(risk).toBeHidden()
    await expect(market.cards.filter({ hasText: 'demo-suite' })).toHaveAttribute('data-resource-state', 'absent')
  })
})
