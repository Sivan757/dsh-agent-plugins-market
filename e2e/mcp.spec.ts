import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from './support/market.js'
import { readHostTarget } from './support/host-target.js'

const agentsHome = (): string => join(readHostTarget().home, 'agents-home')
const userMcpFile = (): string => join(agentsHome(), 'mcp.json')

function userMcpServers(): Record<string, unknown> {
  try {
    const document = JSON.parse(readFileSync(userMcpFile(), 'utf8')) as { mcpServers?: Record<string, unknown> }
    return document.mcpServers ?? {}
  } catch {
    return {}
  }
}

test('adds, edits, and deletes a personal MCP server in ~/.agents/mcp.json', async ({ market }) => {
  await market.workspace.getByRole('tab', { name: 'MCP', exact: true }).click()
  await expect(market.workspace.getByRole('tabpanel', { name: 'MCP' })).toBeVisible()
  await expect(market.workspace.getByText('Manage plugin and personal MCP servers and tool controls.')).toBeVisible()

  // Add through the form. When conversational creation is available the plus
  // opens a menu; without it the same button opens the form directly.
  await market.workspace.getByRole('button', { name: 'Add connector' }).click()
  await market.page.waitForTimeout(150)
  const createViaForm = market.page.getByRole('menuitem', { name: 'Create via form' })
  if ((await createViaForm.count()) > 0) await createViaForm.click()

  const createDialog = market.page.getByRole('dialog', { name: 'New MCP server' })
  await expect(createDialog).toBeVisible()
  await createDialog.getByLabel('Server name').fill('e2e-echo')
  await createDialog.getByLabel(/^Command/).fill('node')
  await createDialog.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(createDialog).toBeHidden()

  const card = market.workspace.locator('[data-resource-id="plugin:@user-mcp/user-mcp/e2e-echo"]')
  await expect(card).toBeVisible()
  await expect.poll(() => userMcpServers()['e2e-echo']).toMatchObject({ type: 'stdio', command: 'node' })

  // Edit writes the declaration back to the file, not to an override only.
  await card.getByRole('button', { name: 'Edit e2e-echo' }).click({ force: true })
  const editDialog = market.page.getByRole('dialog', { name: 'Edit MCP server' })
  await expect(editDialog).toBeVisible()
  await editDialog.getByLabel(/^Command/).fill('npm')
  await editDialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => (userMcpServers()['e2e-echo'] as { command?: string }).command).toBe('npm')
  await editDialog.getByRole('button', { name: 'Cancel', exact: true }).last().click()
  await expect(editDialog).toBeHidden()

  // Remove the personal declaration from its detail dialog.
  await card.locator('[data-card-open]').click()
  const detail = market.page.getByRole('dialog', { name: 'e2e-echo' })
  await expect(detail).toBeVisible()
  await detail.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(detail.getByText('Remove "e2e-echo" from ~/.agents/mcp.json? This cannot be undone.')).toBeVisible()
  const deleteConfirm = detail.getByRole('alert').filter({ hasText: 'Remove "e2e-echo" from ~/.agents/mcp.json?' })
  await deleteConfirm.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(detail).toBeHidden()
  await expect(card).toHaveCount(0)
  await expect.poll(() => Object.hasOwn(userMcpServers(), 'e2e-echo')).toBe(false)
})
