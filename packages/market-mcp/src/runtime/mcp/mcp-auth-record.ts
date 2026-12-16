/**
 * Credential record keys for MCP OAuth grants.
 *
 * Host `0.3.0` (`@deepseek-ai/dsh-mcp-client`) stores OAuth grants under the
 * `mcp-client` scope (`credentialKey('mcp-client', id)`). Legacy grants written
 * by the retired pre-0.3.0 bridge live under `mcp-auth`, so `deleteMcpAuthGrant`
 * cleans both scopes.
 *
 * @module runtime/mcp-auth-record
 */
import { credentialKey, type CredentialKey } from '@deepseek-ai/dsh-credentials'

/** Legacy pre-0.3.0 OAuth credential scope. */
export const MCP_AUTH_RECORD_SCOPE = 'mcp-auth'
/** Host `0.3.0` (`@deepseek-ai/dsh-mcp-client`) OAuth credential scope. */
export const HOST_MCP_OAUTH_SCOPE = 'mcp-client'

/** The credentials seam surface a grant is dropped through. */
interface GrantRecordStore {
  deleteRecord?(key: CredentialKey): Promise<void>
}

/**
 * Fold a `serverName` into a credential-key id segment (`[a-z0-9-]+`).
 * One linear pass over the characters so untrusted server names never cost quadratic time.
 */
export function mcpAuthRecordId(serverName: string): string {
  const folded = foldSegment(serverName.toLowerCase(), character => (character >= 'a' && character <= 'z') || (character >= '0' && character <= '9') || character === '-')
  return folded === '' ? 'server' : folded
}

function foldSegment(value: string, keep: (character: string) => boolean): string {
  const parts: string[] = []
  let rejected = false
  for (const character of value) {
    if (keep(character)) {
      if (rejected && parts.length > 0) parts.push('-')
      rejected = false
      parts.push(character)
    } else {
      rejected = true
    }
  }
  let folded = parts.join('')
  while (folded.startsWith('-')) folded = folded.slice(1)
  while (folded.endsWith('-')) folded = folded.slice(0, -1)
  return folded
}

/** Host 0.3.0 OAuth credential key for one plugin MCP server (`mcp-client/<folded-name>`). */
export function hostMcpCredentialKey(serverName: string): CredentialKey {
  return credentialKey(HOST_MCP_OAUTH_SCOPE, mcpAuthRecordId(serverName))
}

/** Legacy pre-0.3.0 OAuth grant key (`mcp-auth/<folded-name>`). */
export function mcpAuthRecordKey(serverName: string): CredentialKey {
  return credentialKey(MCP_AUTH_RECORD_SCOPE, mcpAuthRecordId(serverName))
}

/**
 * Drop one MCP server's OAuth grant record from both the host (`mcp-client`)
 * and legacy (`mcp-auth`) credential scopes.
 */
export async function deleteMcpAuthGrant(store: unknown, serverName: string): Promise<void> {
  const records = store as GrantRecordStore | undefined
  if (typeof records?.deleteRecord !== 'function') throw new Error('credentials service is not mounted')
  await Promise.all([records.deleteRecord(hostMcpCredentialKey(serverName)), records.deleteRecord(mcpAuthRecordKey(serverName))])
}
