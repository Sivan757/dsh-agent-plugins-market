/**
 * Read-only compatibility loader for personal MCP declarations in
 * `<agentsRoot>/mcp.json` (`~/.agents/mcp.json`).
 *
 * Personal standalone MCP configuration is migrating toward Host Connectors
 * (`@deepseek-ai/dsh-mcp-manager/server`). While that surface matures and lacks
 * an `~/.agents/mcp.json` importer, this loader keeps existing user-authored
 * servers operational under their top-level server names and yields gracefully
 * whenever a same-named server is configured in Host Connectors.
 *
 * @module application/mcp/mcp-direct-config
 */
import { join } from 'node:path'
import { MCP_SCHEMA_ID, readJsonFile, validateMcpJson } from '../../../../market-catalog/src/index.js'
import { effectiveSurfaces, type McpSuiteConfig, type Suite } from '../../../../market-contracts/src/model/types.js'

export const USER_MCP_SOURCE = '@user-mcp'
export const USER_MCP_SUITE = 'user-mcp'

/** Whether one suite represents the user's personal `~/.agents/mcp.json` compatibility file. */
export function isUserMcpSuite(suite: Pick<Suite, 'sourceId' | 'id'>): boolean {
  return suite.sourceId === USER_MCP_SOURCE && suite.id === USER_MCP_SUITE
}

/** The user's personal MCP declaration file: `<agentsRoot>/mcp.json`. */
export function userMcpPath(agentsRoot: string): string {
  return join(agentsRoot, 'mcp.json')
}

/**
 * Load `<agentsRoot>/mcp.json` with per-server fault isolation: one malformed
 * entry is recorded in `errors` without dropping healthy sibling servers.
 */
export async function loadUserMcpSuite(agentsRoot: string): Promise<Suite & { mcp: McpSuiteConfig }> {
  const path = userMcpPath(agentsRoot)
  let mcp: McpSuiteConfig = { schema: MCP_SCHEMA_ID, servers: {} }
  const errors: string[] = []
  try {
    const raw = await readJsonFile(path)
    if (raw !== undefined) {
      const loaded = await validateUserMcpPerServer(agentsRoot, raw)
      mcp = loaded.config
      errors.push(...loaded.errors)
    }
  } catch (error) {
    errors.push(`mcp.json: ${error instanceof Error ? error.message : String(error)}`)
  }
  return {
    sourceId: USER_MCP_SOURCE,
    id: USER_MCP_SUITE,
    root: agentsRoot,
    manifest: { layout: 'agent-plugin-v1', path, id: USER_MCP_SUITE, name: USER_MCP_SUITE },
    skills: [],
    mcp,
    surfaces: { skills: 0, mcp: Object.keys(mcp.servers).length, commands: 0, agents: 0, hooks: 0, lsp: 0 },
    dimension: 'user',
    enabled: true,
    activeSurfaces: effectiveSurfaces({ skills: false, hooks: false, commands: false, agents: false, lsp: false }),
    installedAt: 'user',
    errors
  }
}

async function validateUserMcpPerServer(agentsRoot: string, raw: unknown): Promise<{ config: McpSuiteConfig; errors: string[] }> {
  if (!isRecord(raw)) return { config: { schema: MCP_SCHEMA_ID, servers: {} }, errors: ['mcp.json: root must be a JSON object'] }
  const document = raw['$schema'] === undefined ? { ...raw, $schema: MCP_SCHEMA_ID } : raw
  const whole = await validateMcpJson(agentsRoot, document, { packageRules: false })
  if (whole.config !== undefined && whole.errors.length === 0) {
    return { config: whole.config, errors: [] }
  }
  const rawServers = raw['mcpServers']
  if (!isRecord(rawServers)) {
    return { config: { schema: MCP_SCHEMA_ID, servers: {} }, errors: whole.errors.map(err => `mcp.json: ${err}`) }
  }
  const servers: McpSuiteConfig['servers'] = {}
  const errors: string[] = []
  const schema = typeof raw['$schema'] === 'string' && raw['$schema'] !== '' ? raw['$schema'] : MCP_SCHEMA_ID
  for (const [key, entry] of Object.entries(rawServers)) {
    const single = await validateMcpJson(agentsRoot, { $schema: schema, mcpServers: { [key]: entry } }, { packageRules: false })
    if (single.config !== undefined && single.errors.length === 0 && single.config.servers[key] !== undefined) {
      servers[key] = single.config.servers[key]
    } else {
      errors.push(`mcp.json (${key}): ${single.errors.join('; ') || 'invalid server configuration'}`)
    }
  }
  return { config: { schema, servers }, errors }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
