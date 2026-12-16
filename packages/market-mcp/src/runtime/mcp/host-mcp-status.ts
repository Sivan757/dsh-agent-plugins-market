/**
 * Structural adapters between host `@deepseek-ai/dsh-mcp-manager` /
 * `@deepseek-ai/dsh-mcp-client` status views and this plugin's contracts.
 *
 * @module runtime/mcp/host-mcp-status
 */
import type { McpManagedServerStatus, McpManagedServerView } from '@deepseek-ai/dsh-mcp-manager/types'
import type { HostMcpServerSnapshot, McpConnectionLossReason, McpConnectionObservation } from '../../../../market-contracts/src/contracts/mcp-status.js'
import { redactErrorMessage } from '../../../../market-contracts/src/redaction.js'

/** Narrow host `@deepseek-ai/dsh-mcp-manager` view into browser-safe snapshot fields. */
export function toHostMcpSnapshot(view: McpManagedServerView): HostMcpServerSnapshot {
  return {
    name: view.name,
    configured: view.configured,
    status: narrowStatus(view.status),
    ...(view.authorization === undefined
      ? {}
      : {
          authorization: {
            phase: view.authorization.phase,
            ...(view.authorization.authorizationUrl === undefined ? {} : { authorizationUrl: view.authorization.authorizationUrl }),
            ...(view.authorization.lastError === undefined ? {} : { lastError: redactErrorMessage(view.authorization.lastError) })
          }
        })
  }
}

function narrowStatus(status: McpManagedServerStatus): HostMcpServerSnapshot['status'] {
  switch (status.state) {
    case 'disabled':
      return { state: 'disabled' }
    case 'closed':
      return { state: 'closed', ...(status.result.cleanupError === undefined ? {} : { cleanupError: redactErrorMessage(status.result.cleanupError) }) }
    case 'waiting-credentials':
      return { state: 'waiting-credentials', lastError: redactErrorMessage(status.lastError) }
    case 'waiting-authorization':
      return { state: 'waiting-authorization', reason: status.reason, lastError: redactErrorMessage(status.lastError) }
    case 'connecting':
      return { state: 'connecting', attempt: status.attempt }
    case 'connected':
      return { state: 'connected', toolCount: status.toolCount, connectedAt: status.connectedAt }
    case 'reconnecting':
      return {
        state: 'reconnecting',
        attempt: status.attempt,
        maxAttempts: status.maxAttempts,
        nextRetryAtMs: status.nextRetryAtMs,
        lastError: redactErrorMessage(status.lastError)
      }
    case 'failed': {
      const lastError = status.reason === 'cleanup' ? status.result.cleanupError : status.lastError
      return {
        state: 'failed',
        reason: status.reason,
        ...(lastError === undefined ? {} : { lastError: redactErrorMessage(lastError) })
      }
    }
  }
}

/**
 * Translate a host `McpManagedServerStatus` (or `McpConnectionStatus`) edge
 * into a {@link McpConnectionObservation} for `McpHealthMonitor`.
 */
export function hostStatusToConnectionObservation(
  serverName: string,
  status: McpManagedServerStatus | HostMcpServerSnapshot['status'],
  now = Date.now()
): McpConnectionObservation | undefined {
  switch (status.state) {
    case 'connecting':
      return { serverName, phase: 'connecting', since: now, attempt: status.attempt, maxAttempts: 0 }
    case 'connected':
      return { serverName, phase: 'connected', since: status.connectedAt, attempt: 0, maxAttempts: 0 }
    case 'reconnecting':
      return {
        serverName,
        phase: 'reconnecting',
        since: now,
        attempt: status.attempt,
        maxAttempts: status.maxAttempts,
        retryAt: status.nextRetryAtMs,
        error: redactErrorMessage(status.lastError),
        reason: 'attempt-failed'
      }
    case 'waiting-authorization':
      return {
        serverName,
        phase: 'failed',
        since: now,
        attempt: 1,
        maxAttempts: 1,
        error: redactErrorMessage(status.lastError),
        reason: 'authorization-pending'
      }
    case 'waiting-credentials':
      return {
        serverName,
        phase: 'failed',
        since: now,
        attempt: 1,
        maxAttempts: 1,
        error: redactErrorMessage(status.lastError),
        reason: 'attempt-failed'
      }
    case 'failed': {
      const error = 'result' in status ? status.result.cleanupError : 'lastError' in status ? status.lastError : undefined
      return {
        serverName,
        phase: 'failed',
        since: now,
        attempt: 1,
        maxAttempts: 1,
        ...(error === undefined ? {} : { error: redactErrorMessage(error) }),
        reason: mapFailureReason(status.reason)
      }
    }
    case 'disabled':
    case 'closed':
      return undefined
  }
}

function mapFailureReason(reason: string): McpConnectionLossReason {
  if (reason === 'reconnect-disabled') return 'reconnect-disabled'
  if (reason === 'gave-up') return 'gave-up'
  return 'attempt-failed'
}
