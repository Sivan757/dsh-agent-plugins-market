import { expect, test } from './support/market.js'

/** The workspace row, in the contract's display order. */
const WORKSPACE_TABS = ['Market', 'Skills', 'Experts', 'Shortcuts', 'Connectors', 'Language Engine', 'System prompt', 'Output styles', 'Hooks']

test('opens the Agent Plugins section with the whole workspace row', async ({ market }) => {
  await expect(market.workspace).toBeVisible()
  for (const name of WORKSPACE_TABS) await expect(market.workspace.getByRole('tab', { name, exact: true })).toBeVisible()
  await expect(market.workspace.getByRole('tabpanel', { name: 'Market' })).toBeVisible()
  await expect(market.workspace.getByRole('button', { name: 'Add source' })).toBeVisible()
  await expect(market.workspace.getByRole('button', { name: 'Refresh all' })).toBeVisible()
})

test('switches tabs in place without leaving the workspace', async ({ market }) => {
  await market.workspace.getByRole('tab', { name: 'Skills', exact: true }).click()
  await expect(market.workspace.getByRole('tabpanel', { name: 'Skills' })).toBeVisible()
  await expect(market.workspace).toBeVisible()
  await market.workspace.getByRole('tab', { name: 'Hooks', exact: true }).click()
  await expect(market.workspace.getByRole('tabpanel', { name: 'Hooks' })).toBeVisible()
  await market.workspace.getByRole('tab', { name: 'Market', exact: true }).click()
  await expect(market.workspace.getByRole('tabpanel', { name: 'Market' })).toBeVisible()
})

test('a hash deep link selects the tab it names and is spent', async ({ market }) => {
  await market.page.evaluate(() => {
    window.location.hash = '#/agent-plugins/outputStyles'
  })
  await expect(market.workspace.getByRole('tabpanel', { name: 'Output styles' })).toBeVisible()
  await expect.poll(async () => market.page.evaluate(() => window.location.hash)).toBe('')
})

test('reorders tabs immediately when dragging with the mouse in either direction', async ({ market }) => {
  const tabOrder = async (): Promise<string[]> =>
    market.workspace
      .getByRole('tablist')
      .first()
      .getByRole('tab')
      .evaluateAll(nodes => nodes.map(node => node.textContent?.trim() ?? ''))

  const dragTab = async (fromName: string, toName: string, grabRatio: number): Promise<void> => {
    const fromBox = await market.workspace.getByRole('tab', { name: fromName, exact: true }).boundingBox()
    const toBox = await market.workspace.getByRole('tab', { name: toName, exact: true }).boundingBox()
    expect(fromBox).not.toBeNull()
    expect(toBox).not.toBeNull()
    if (fromBox === null || toBox === null) return
    const startX = fromBox.x + fromBox.width * grabRatio
    const startY = fromBox.y + fromBox.height / 2
    const endX = toBox.x + toBox.width * 0.5
    const endY = toBox.y + toBox.height / 2
    await market.page.mouse.move(startX, startY)
    await market.page.mouse.down()
    await market.page.mouse.move(endX, endY, { steps: 6 })
    await market.page.mouse.up()
  }

  // Dragging right immediately from the left quarter of "Skills" onto "Shortcuts".
  await dragTab('Skills', 'Shortcuts', 0.2)
  await expect.poll(tabOrder).toEqual(['Market', 'Experts', 'Shortcuts', 'Skills', 'Connectors', 'Language Engine', 'System prompt', 'Output styles', 'Hooks'])

  // Dragging left immediately from the right quarter of "Skills" back onto "Experts".
  await dragTab('Skills', 'Experts', 0.8)
  await expect.poll(tabOrder).toEqual(WORKSPACE_TABS)

  // Clicking still switches tabs cleanly after drag-and-drop.
  await market.workspace.getByRole('tab', { name: 'Shortcuts', exact: true }).click()
  await expect(market.workspace.getByRole('tabpanel', { name: 'Shortcuts' })).toBeVisible()
})
