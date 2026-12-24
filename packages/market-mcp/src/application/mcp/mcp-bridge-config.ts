/**
 * Resolved mount configuration types passed into the host MCP manager
 * (`@deepseek-ai/dsh-mcp-manager`) or host client (`@deepseek-ai/dsh-mcp-client`).
 *
 * @module application/mcp/mcp-bridge-config
 */
import type { McpServerPolicy } from '../../../../market-contracts/src/model/types.js'

/** Automatic-reconnect tuning passed through to the host client. */
export interface ReconnectConfig {
  enabled?: boolean
  initialDelayMs?: number
  maxDelayMs?: number
  maxAttempts?: number
}

/** Default timeout for individual MCP tool calls (ms). */
export const DEFAULT_TOOL_CALL_TIMEOUT_MS = 60_000

/** Default per-attempt startup budget (ms), matching `@deepseek-ai/dsh-mcp-manager`. */
export const DEFAULT_STARTUP_TIMEOUT_MS = 30_000

/** Valid `serverName`, kept below the public tool-name budget. */
export const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

/** OAuth 2.1 authorization preference resolved from suite declaration or user override. */
export interface OAuthConfig {
  enabled?: boolean
  scope?: string
  clientId?: string
}

/** Config for connecting to an MCP server via stdio. */
export interface StdioConfig extends McpServerPolicy {
  transport: 'stdio'
  serverName: string
  command: string
  args: string[]
  env: Record<string, string>
  cwd: string
  toolCallTimeoutMs: number
  failOnStartupError: boolean
  reconnect?: ReconnectConfig
}

/** Config for connecting to an MCP server over Streamable HTTP. */
export interface StreamableHttpConfig extends McpServerPolicy {
  transport: 'streamable-http'
  serverName: string
  url: string
  headers: Record<string, string>
  auth?: OAuthConfig
  toolCallTimeoutMs: number
  failOnStartupError: boolean
  reconnect?: ReconnectConfig
}

/** Configuration for one resolved MCP server mount. */
export type Config = StdioConfig | StreamableHttpConfig

const HOST_CREDENTIAL_EXACT = /^\$\{credential:[A-Za-z_][A-Za-z0-9_]*\}$/

/**
 * Whether any `${…}` substring in a resolved mount config is NOT a valid
 * `${credential:REF}` token. Host `dsh-mcp-manager` validates template syntax
 * unconditionally (`expandTemplates: true`), so portable v1 configs carrying
 * literal `${...}` strings route directly to `@deepseek-ai/dsh-mcp-client` with
 * `expandTemplates: false`.
 */
export function hasNonCredentialTemplate(config: Config): boolean {
  const values = config.transport === 'stdio' ? [config.command, ...config.args, config.cwd, ...Object.values(config.env)] : [config.url, ...Object.values(config.headers)]
  for (const value of values) {
    for (const match of value.matchAll(/\$\{[^}]*\}/g)) {
      if (!HOST_CREDENTIAL_EXACT.test(match[0])) return true
    }
  }
  return false
}
