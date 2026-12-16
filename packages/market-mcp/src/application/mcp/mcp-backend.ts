/**
 * MCP backend reporting: DSH 0.3.0+ uses host `ctx.mcpManager` and
 * `@deepseek-ai/dsh-mcp-client` exclusively (`backend: 'host'`).
 * This module probes the host client version and combines it with the
 * market's resolved download region for the plugin settings card.
 *
 * @module application/mcp-backend
 */

import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

import type { McpBackend } from '../../../../market-contracts/src/contracts/mcp.js'

export type { McpBackend }

/** What the host client probe reports: resolvability plus its version. */
export interface HostMcpClientProbe {
  available: boolean
  version?: string
}

/**
 * Probe whether the host's `dsh-mcp-client` is resolvable from this plugin's
 * module context, and at which version. Best effort: any failure reads as
 * "unavailable", which the mount path surfaces as a per-server diagnostic
 * when the host backend is selected.
 */
export async function probeHostMcpClient(): Promise<HostMcpClientProbe> {
  try {
    const require = createRequire(import.meta.url)
    const manifestPath = require.resolve('@deepseek-ai/dsh-mcp-client/package.json')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { version?: string }
    return { available: true, ...(manifest.version === undefined ? {} : { version: manifest.version }) }
  } catch {
    return { available: false }
  }
}
