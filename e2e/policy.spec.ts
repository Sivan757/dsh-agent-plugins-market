import { createServer, type Server } from 'node:http'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from './support/market.js'

const SCREENSHOT_DIR = process.env.POLICY_SCREENSHOT_DIR

async function capturePolicyScreenshot(page: import('@playwright/test').Page, filename: string): Promise<void> {
  if (SCREENSHOT_DIR === undefined || SCREENSHOT_DIR === '') return
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SCREENSHOT_DIR, filename) })
}

async function startPolicyServer(handler: () => { status: number; body: unknown; requireToken?: string }): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const spec = handler()
    if (spec.requireToken !== undefined && req.headers.authorization !== `Bearer ${spec.requireToken}`) {
      res.writeHead(401, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unauthorized' }))
      return
    }
    res.writeHead(spec.status, { 'content-type': 'application/json' })
    res.end(typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('failed to bind ephemeral policy server')
  return {
    url: `http://127.0.0.1:${address.port}/policy.json`,
    close: () => new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())))
  }
}

async function unbindPolicyViaApi(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(async () => {
    await fetch('/api/agent-plugins/policy/unbind', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{}'
    })
  })
}

async function setColorScheme(page: import('@playwright/test').Page, scheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme })
  await page.evaluate(target => {
    if (target === 'dark') document.body.setAttribute('data-ds-dark-theme', 'true')
    else document.body.removeAttribute('data-ds-dark-theme')
  }, scheme)
  await page.waitForTimeout(200)
}

test('inline policy v2 bind shows governance posture and trust message on non-managed install', async ({ market }) => {
  try {
    await market.workspace.getByRole('button', { name: 'Team Policy' }).click()
    const dialog = market.page.getByRole('dialog', { name: 'Team & Organization Policy' })
    await expect(dialog).toBeVisible()

    await dialog.getByRole('tab', { name: 'Paste / Upload JSON' }).click()
    const inlinePolicy = {
      schemaVersion: '2.0.0',
      orgId: 'acme-corp',
      orgName: 'Acme Corp',
      revision: 'v2-inline-1',
      managedSources: [],
      extensions: { required: [], recommended: [], blocked: [] },
      governance: {
        allowUserSources: true,
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: false,
        strictKnownMarketplaces: [{ source: 'github', repo: 'acme/*' }],
        blockedMarketplaces: [{ source: 'hostPattern', hostPattern: '^.*\\.untrusted\\.local$' }],
        strictPluginOnlyCustomization: ['hooks', 'mcp'],
        trustMessage: 'Verify community plugins carefully before installing.'
      }
    }
    await dialog.getByLabel('Policy JSON document').fill(JSON.stringify(inlinePolicy))
    await dialog.getByRole('button', { name: 'Bind & sync' }).click()
    await expect(dialog).toBeHidden()

    const banner = market.workspace.getByRole('region', { name: 'Team Policy' })
    await expect(banner).toContainText('Acme Corp · rev v2-inline-1 · Baseline Guarded')

    await banner.getByRole('button', { name: 'Details' }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Strict known marketplaces (1)')
    await expect(dialog).toContainText('Blocked marketplaces (1)')
    await expect(dialog).toContainText('Restricted direct customization: hooks, mcp')
    await dialog.getByRole('button', { name: 'Cancel' }).last().click()
    await expect(dialog).toBeHidden()

    await market.workspace.getByRole('button', { name: 'Refresh all' }).click()
    await expect(market.cards.first()).toBeVisible()
    await market.cards.first().getByRole('button', { name: 'Install' }).click()

    const installDialog = market.page.getByRole('dialog', { name: 'Confirm install' })
    await expect(installDialog).toBeVisible()
    const trustBanner = installDialog.locator('[data-policy-trust-banner="true"]')
    await expect(trustBanner).toBeVisible()
    await expect(trustBanner).toContainText('Organization trust notice')
    await expect(trustBanner).toContainText('Verify community plugins carefully before installing.')
    await capturePolicyScreenshot(market.page, 'policy-trust-banner-light.png')

    await installDialog.getByRole('button', { name: 'Cancel' }).last().click()
    await expect(installDialog).toBeHidden()
  } finally {
    await unbindPolicyViaApi(market.page)
  }
})

test('URL policy bind with Bearer token, High-Risk approval, Doctor diagnostics, and fail-closed warning', async ({ market }) => {
  let failRemote = false
  const remotePolicy = {
    schemaVersion: '2.0.0',
    orgId: 'sec-org',
    orgName: 'SecOps Team',
    revision: 'v2-remote-7',
    managedSources: [],
    extensions: { required: [], recommended: [], blocked: [] },
    governance: {
      allowUserSources: true,
      allowExternalHooks: true,
      allowExternalStdioMcp: true,
      allowHttpArchives: false,
      forceRemoteRefresh: true,
      cacheMaxAgeHours: 12,
      managedInstructions: 'Enforce organization review on external integrations.'
    }
  }
  const server = await startPolicyServer(() =>
    failRemote ? { status: 503, body: { error: 'Policy server offline' } } : { status: 200, body: remotePolicy, requireToken: 'secret-e2e-token' }
  )

  try {
    await market.workspace.getByRole('button', { name: 'Team Policy' }).click()
    const dialog = market.page.getByRole('dialog', { name: 'Team & Organization Policy' })
    await expect(dialog).toBeVisible()

    await dialog.getByLabel('Policy URL (https://, http://, or dsh://agent-plugins/policy)').fill(server.url)
    await dialog.getByLabel('Bearer token (optional, for authenticated policy endpoints)').fill('secret-e2e-token')
    await dialog.getByRole('button', { name: 'Bind & sync' }).click()
    await expect(dialog).toBeHidden()

    const banner = market.workspace.getByRole('region', { name: 'Team Policy' })
    await expect(banner).toContainText('SecOps Team · rev v2-remote-7')
    await expect(banner).toContainText('Approval required')

    await banner.getByRole('button', { name: 'Details' }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('High-risk policy change requires approval')
    await expect(dialog).toContainText('Bearer token bound')
    await expect(dialog).not.toContainText('secret-e2e-token')

    await setColorScheme(market.page, 'light')
    await capturePolicyScreenshot(market.page, 'policy-modal-overview-light.png')

    await dialog.getByRole('tab', { name: 'Doctor' }).click()
    await expect(dialog).toContainText('Winning layer')
    await expect(dialog).toContainText('User subscription')
    await expect(dialog).toContainText('Drop-in files')
    await expect(dialog).toContainText('Seed directories')
    await expect(dialog).toContainText('Fresh')

    await dialog.getByRole('tab', { name: 'Overview & Subscribe' }).click()
    await dialog.getByRole('button', { name: 'Approve & Enable' }).click()
    await expect(dialog).toBeHidden()
    await expect(banner).not.toContainText('Approval required')

    failRemote = true
    await banner.getByRole('button', { name: 'Sync now' }).click()
    await expect(banner).toContainText('Fail-closed blocked')

    await banner.getByRole('button', { name: 'Details' }).click()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('tab', { name: 'Doctor' }).click()
    await expect(dialog).toContainText('Fail-closed blocked')
    await expect(dialog).toContainText('Strict remote refresh (forceRemoteRefresh) is enabled')
    await expect(dialog).toContainText('Structured diagnostics (2)')
    await expect(dialog).toContainText('Remote policy sync failed while forceRemoteRefresh is enabled.')
    await setColorScheme(market.page, 'dark')
    await capturePolicyScreenshot(market.page, 'policy-modal-doctor-dark.png')
    await setColorScheme(market.page, 'light')
    await dialog.getByRole('button', { name: 'Cancel' }).last().click()
    await expect(dialog).toBeHidden()
  } finally {
    await setColorScheme(market.page, 'light')
    await unbindPolicyViaApi(market.page)
    await server.close()
  }
})
