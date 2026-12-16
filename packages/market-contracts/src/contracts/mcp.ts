/**
 * MCP wire vocabulary shared by the host surface, the application services and
 * the runtime mounts: the backend selector and the diagnostic shape the status
 * payload carries. Contracts import nothing; these are data only. The mount
 * registries narrow `code` to their own failure-code unions at the source.
 * @module contracts/mcp
 */
import type { McpStatusCode } from './mcp-status.js'

/** The MCP mount backend the market uses: the host 0.3.0 `mcp-manager` / `dsh-mcp-client` runtime. */
export type McpBackend = 'host'

/**
 * What a secret-shaped value reads as once it crosses a status or editor
 * boundary. The client compares against it to tell a hidden literal from a
 * value it may show, so the placeholder is one shared constant rather than a
 * string literal on each side.
 */
export const REDACTED_VALUE = '[redacted]'

/** One MCP mount failure as the registries record it for the status surface. */
export interface McpMountDiagnostic {
  suiteId: string
  serverKey: string
  reason: string
  code?: McpStatusCode
  /** The messages under the failure's `cause` chain, outermost first. */
  causes?: string[]
  /**
   * How long the mount attempt took, in milliseconds.
   *
   * A failure that took ten seconds and a failure that took forty milliseconds read
   * the same in a one-line reason, and the difference decides what to look at: a
   * slow handshake, a proxy that never answers, or a configuration error.
   */
  mountMs?: number
  credentialRefs?: string[]
}
