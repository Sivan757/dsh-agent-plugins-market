import type { TranslationFields } from '../../../../market-contracts/src/contracts/translation.js'
import type { McpSuiteOverrides } from './mcp-overrides.js'
import { credentialRefsInServer, effectiveMcpServers, deriveServerName } from './mcp-config.js'
import { isUserMcpSuite } from './mcp-direct-config.js'
import type {
  HostMcpServerSnapshot,
  McpConnectionObservation,
  McpDemandedMount,
  McpStatusEntry,
  McpStatusCode,
  McpStatusPayload,
  McpStatusState,
  McpStatusTool
} from '../../../../market-contracts/src/contracts/mcp-status.js'
import type { Localization, McpToolSnapshot } from '../../../../market-contracts/src/ports/ports.js'
import { redactMcpConfig, redactUrl } from '../../../../market-contracts/src/redaction.js'
import { qualifiedSuiteId } from '../../../../market-catalog/src/index.js'
import type { McpServer, Suite } from '../../../../market-contracts/src/model/types.js'

export type { McpStatusEntry, McpStatusPayload, McpStatusKind, McpStatusState } from '../../../../market-contracts/src/contracts/mcp-status.js'
export type { McpToolSnapshot }

export interface McpDiagnostic {
  suiteId: string
  serverKey: string
  reason: string
  code?: McpStatusCode
  causes?: string[]
  /** How long the mount attempt took, in milliseconds, when the registry timed it. */
  mountMs?: number
  credentialRefs?: string[]
}

/**
 * Whether one effective configuration supplies its own Authorization header.
 *
 * Such a server authenticates with that header: the browser authorization a
 * re-authorize would restart is not the path it uses, so the action is not
 * offered for it.
 */
export function declaresAuthHeader(config: Record<string, unknown> | undefined): boolean {
  const headers = config?.['headers']
  if (typeof headers !== 'object' || headers === null) return false
  return Object.keys(headers).some(name => name.toLowerCase() === 'authorization')
}

/**
 * Build status rows from discovered plugin MCP definitions and observed tool names.
 *
 * Each tool's description is translated on the way out; a service name and a
 * tool's own `name` are call identifiers and are never translated. The
 * callback is optional: a caller that omits it gets the upstream text, which is
 * what the contract's absent translated field means.
 * @param suites - the discovered suites whose MCP declarations form the inventory.
 * @param diagnostics - the latest mount diagnostics, keyed by suite and server.
 * @param observed - the live host tool registry snapshot.
 * @param overrides - persisted per-server overrides, keyed by qualified suite id.
 * @param localization - the locale this whole inventory renders in and the
 * resolver bound to it, when the deployment translates at all. Resolved once by
 * the caller: a server and each of its tools is localized from this one value,
 * never from a fresh read of the host preference.
 * @param demanded - the suite/server pairs a live session's selection keeps
 * mounted. The mount pass merged them in as `enabled: true`, so a stored
 * `enabled: false` beside live tools has two possible causes: this demand, or
 * a teardown that failed. Only the caller knows the demand, so it travels
 * here; an omitted list means nothing is demanded and every such row keeps
 * reading as an orphan.
 * @returns the status payload with every translatable field carrying its translation.
 */
export function buildMcpStatus(
  suites: Suite[],
  diagnostics: McpDiagnostic[],
  observed: readonly McpToolSnapshot[],
  overrides: Map<string, McpSuiteOverrides> = new Map(),
  localization?: Localization,
  demanded: readonly McpDemandedMount[] = [],
  connections: readonly McpConnectionObservation[] = [],
  hostServers: readonly HostMcpServerSnapshot[] = []
): McpStatusPayload {
  // Keyed by the derived serverName, which is also what the bridge publishes:
  // the suite/server key the row carries is a different identity.
  const connectionByServer = new Map(connections.map(observation => [observation.serverName, observation]))
  const hostByServer = new Map(hostServers.map(item => [item.name, item]))
  const entries: McpStatusEntry[] = []
  // Counted so a caller can re-read until the translated text lands, exactly as
  // the market overview reports its own pending count.
  let translationPending = 0
  const localize = (id: string, fields: { name?: string; description?: string }): TranslationFields => {
    if (localization === undefined) return {}
    const result = localization.localizeFields('mcp', id, fields, localization.locale)
    translationPending += result.pending
    return result.fields
  }
  const claimedServers = new Set<string>()
  const knownServerNames = new Set<string>()
  const knownDefinitions = new Map<string, { suite: Suite; serverKey: string; server: McpServer }>()
  for (const suite of suites) {
    if (suite.mcp === undefined) continue
    for (const [serverKey, server] of Object.entries(suite.mcp.servers)) {
      // Every status key is source-qualified: two sources may ship the same
      // suite id, and the inventory must not conflate them. The derived
      // serverName itself is shared by design — see `deriveServerName`.
      const serverName = deriveServerName(suite, serverKey)
      knownServerNames.add(serverName)
      knownDefinitions.set(serverName, { suite, serverKey, server })
    }
  }
  for (const hostEntry of hostServers) knownServerNames.add(hostEntry.name)
  const diagnosticsByKey = new Map(diagnostics.map(diagnostic => [`${diagnostic.suiteId}\u0000${diagnostic.serverKey}`, diagnostic]))
  // One demand identity per suite/server, joined the same way diagnostics are:
  // suite ids carry a slash, so the separator cannot be one.
  const demandedKeys = new Set(demanded.map(mount => `${mount.suiteId}\u0000${mount.serverKey}`))
  const observedByServer = groupObservedTools(observed, knownServerNames)

  for (const suite of suites) {
    // This is an operational inventory, not a configuration audit: suite MCP
    // definitions only appear after their suite is both installed and enabled.
    if (suite.mcp === undefined || suite.installedAt === undefined || !suite.enabled) continue
    const suiteKey = qualifiedSuiteId(suite.sourceId, suite.id)
    for (const { serverKey, server: effective, override, enabled, credentialRefs: refs, policy } of effectiveMcpServers(suite, overrides.get(suiteKey))) {
      const serverName = deriveServerName(suite, serverKey)
      const tools = observedByServer.get(serverName) ?? []
      const diagnostic = diagnosticsByKey.get(`${suiteKey}\u0000${serverKey}`)
      const hostView = hostByServer.get(serverName)
      // When a personal ~/.agents/mcp.json server is superseded by a same-named Host Connectors row,
      // yield cleanly to the host-managed row instead of rendering duplicate cards.
      if (isUserMcpSuite(suite) && diagnostic?.code === 'foreign-mount' && hostView !== undefined) continue
      claimedServers.add(serverName)
      const credentialRefs = [...new Set([...refs, ...(diagnostic?.credentialRefs ?? [])])].sort()
      // The declaration stays on the inventory when an override disables it:
      // the panel shows what the suite ships and how the user changed it.
      const disabled = !enabled || suite.activeSurfaces.mcp === false
      // Live tools under a stored switch-off are the observed truth either way.
      // What differs is the cause: session demand keeps the mount, which is the
      // user's own selection speaking, not a teardown that left registrations
      // behind. A real diagnostic still wins, so a failed mount underneath the
      // demand is never explained away as demand.
      const presetDemand = disabled && tools.length > 0 && diagnostic === undefined && demandedKeys.has(`${suiteKey}\u0000${serverKey}`)
      const orphaned = disabled && tools.length > 0 && !presetDemand
      // A duplicate copy shares the live serverName, so observed tools land
      // on it too — that does not make it connected: its own diagnostic says
      // another source's mount is the one serving.
      const servedElsewhere = diagnostic?.code === 'duplicate-mount'
      // A supervisor's live phase outranks the tool snapshot: tools stay
      // registered while a dropped connection is retried, so a dead server
      // would otherwise read as connected with stale tools. A mount diagnostic
      // still wins — that row never came up at all.
      const connection = diagnostic === undefined && !orphaned && !disabled ? connectionByServer.get(serverName) : undefined
      const hostStatus = diagnostic === undefined && !orphaned && !disabled ? hostView?.status : undefined
      const effectiveConnection: McpConnectionObservation | undefined =
        connection ?? (hostStatus?.state === 'connecting' ? { serverName, phase: 'connecting', since: Date.now(), attempt: hostStatus.attempt, maxAttempts: 0 } : undefined)
      const connectionLost = effectiveConnection !== undefined && effectiveConnection.phase !== 'connected'
      const authorizationPending = hostStatus?.state === 'waiting-authorization'
      const authorizationUrl = hostView?.authorization?.authorizationUrl
      const state: McpStatusState =
        hostStatus?.state === 'waiting-authorization' || hostStatus?.state === 'waiting-credentials'
          ? 'needs-credentials'
          : hostStatus?.state === 'connecting'
            ? 'connecting'
            : hostStatus?.state === 'reconnecting'
              ? 'degraded'
              : hostStatus?.state === 'failed'
                ? 'failed'
                : hostStatus?.state === 'connected'
                  ? 'connected'
                  : connectionLost
                    ? effectiveConnection.phase === 'connecting'
                      ? 'connecting'
                      : effectiveConnection.phase === 'reconnecting'
                        ? 'degraded'
                        : 'failed'
                    : orphaned
                      ? 'orphaned'
                      : diagnostic?.code === 'missing-credential'
                        ? 'needs-credentials'
                        : servedElsewhere || diagnostic?.code === 'foreign-mount'
                          ? 'foreign'
                          : diagnostic !== undefined
                            ? 'failed'
                            : disabled
                              ? 'disabled'
                              : connection !== undefined || tools.length > 0
                                ? 'connected'
                                : 'degraded'
      // A diagnostic's reason keeps the code the mount pipeline gave it. The
      // notes this builder adds describe the declaration's own state — an
      // override switched it off, an override rewrote it, its surface is gone
      // while its tools remain, or the session's own selection keeps it
      // mounted — so each carries the matching state code for the panel to
      // localize.
      const orphanNote = orphaned ? 'MCP tools remain after this plugin surface was disabled' : undefined
      // The switch was honoured in the configuration and overruled at mount
      // time, so the row says which of the two won. The tools stay listed: they
      // are live, and hiding them would hide the demand too.
      const presetDemandNote = presetDemand
        ? 'this service is selected by the active session preset, which keeps it mounted; the panel switch cannot unmount it while that preset is active'
        : undefined
      const overrideNote = override === undefined || (state !== 'disabled' && tools.length > 0) ? undefined : disabled ? 'disabled by override' : 'modified by override'
      const hostReason =
        hostStatus?.state === 'waiting-authorization' || hostStatus?.state === 'waiting-credentials'
          ? hostStatus.lastError
          : hostStatus?.state === 'reconnecting' || hostStatus?.state === 'failed'
            ? hostStatus.lastError
            : undefined
      const reason = hostReason ?? (connectionLost ? effectiveConnection.error : (orphanNote ?? presetDemandNote ?? diagnostic?.reason ?? overrideNote))
      // A first connect is not a retry: it carries no retry code and nothing to
      // retry, so the panel shows the row as starting instead of offering it a
      // repair.
      const code: McpStatusCode | undefined = connectionLost
        ? effectiveConnection.phase === 'connecting'
          ? undefined
          : effectiveConnection.phase === 'failed'
            ? 'reconnect-stopped'
            : 'reconnecting'
        : orphanNote !== undefined
          ? 'orphaned-tools'
          : presetDemandNote !== undefined
            ? 'preset-demand'
            : (diagnostic?.code ?? (overrideNote === undefined ? undefined : disabled ? 'disabled-override' : 'modified-override'))
      entries.push({
        id: `plugin:${suiteKey}/${serverKey}`,
        name: serverName,
        kind: 'plugin',
        state,
        source: suite.manifest.name,
        suiteId: suiteKey,
        serverKey,
        transport: effective.type,
        endpoint: endpointOf(effective),
        config: redactMcpConfig(effective) as Record<string, unknown>,
        toolLoading: policy.toolLoading,
        ...(hostView !== undefined ? { hostManaged: true } : {}),
        ...(authorizationPending ? { authorizationPending: true } : {}),
        ...(authorizationUrl === undefined ? {} : { authorizationUrl }),
        // A demanded server keeps its tools on the row: they are live, and the
        // row says why. Only a plain override-off server has none to show.
        tools: disabled && !orphaned && !presetDemand ? [] : observedTools(tools, serverName, localization === undefined ? undefined : localize),
        ...(localization === undefined ? {} : localize(serverName, { name: serverName })),
        advertisedTools: hostStatus?.state === 'connected' ? hostStatus.toolCount > 0 : tools.length > 0,
        ...(hostStatus?.state === 'connected' ? { advertisedToolCount: hostStatus.toolCount } : {}),
        // A bridge that is still starting has nothing to retry: it is not an
        // outage, and the row clears by itself once the handshake lands.
        retryable:
          diagnostic?.code === 'mount-failed' ||
          diagnostic?.code === 'unmount-failed' ||
          hostStatus?.state === 'failed' ||
          (connectionLost && effectiveConnection.phase !== 'connecting'),
        ...(connectionLost ? { connection: effectiveConnection } : {}),
        ...(effective.type === 'stdio' || effective.auth !== undefined ? {} : { oauthDefault: true }),
        ...(policy.enabledTools === undefined ? {} : { suiteEnabledTools: policy.enabledTools }),
        ...(policy.suiteDisabledTools === undefined ? {} : { suiteDisabledTools: policy.suiteDisabledTools }),
        ...(override?.disabledTools === undefined ? {} : { userDisabledTools: override.disabledTools }),
        ...(code === undefined ? {} : { code }),
        ...(reason === undefined ? {} : { reason }),
        ...(diagnostic?.mountMs === undefined ? {} : { mountMs: diagnostic.mountMs }),
        ...(diagnostic?.causes === undefined ? {} : { causes: diagnostic.causes }),
        ...(credentialRefs.length === 0 ? {} : { credentialRefs })
      })
    }
  }

  // First-class host-configured MCP servers read from `ctx.mcpManager.list()`.
  for (const hostEntry of hostServers) {
    if (claimedServers.has(hostEntry.name)) continue
    claimedServers.add(hostEntry.name)
    const tools = observedByServer.get(hostEntry.name) ?? []
    const connection = connectionByServer.get(hostEntry.name)
    const hostState = mapHostEntryState(hostEntry.status)
    const hostReason = hostEntryReason(hostEntry.status)
    const authUrl = hostEntry.authorization?.authorizationUrl
    entries.push({
      id: `host:${hostEntry.name}`,
      name: hostEntry.name,
      kind: 'direct',
      hostManaged: true,
      state: hostState,
      transport: 'host',
      tools: observedTools(tools, hostEntry.name, localization === undefined ? undefined : localize),
      ...(localization === undefined ? {} : localize(hostEntry.name, { name: hostEntry.name })),
      ...(hostEntry.status.state === 'connected' ? { advertisedTools: hostEntry.status.toolCount > 0, advertisedToolCount: hostEntry.status.toolCount } : {}),
      ...(hostEntry.status.state === 'waiting-authorization' ? { authorizationPending: true } : {}),
      ...(authUrl === undefined ? {} : { authorizationUrl: authUrl }),
      ...(hostEntry.authorization !== undefined || hostEntry.status.state === 'waiting-authorization' ? { canReauthorize: true } : {}),
      ...(hostState === 'failed' || hostState === 'degraded' ? { retryable: true } : {}),
      ...(connection !== undefined ? { connection } : {}),
      ...(hostReason === undefined ? {} : { reason: hostReason })
    })
  }

  for (const [serverName, tools] of observedByServer) {
    if (claimedServers.has(serverName)) continue
    const stale = knownDefinitions.get(serverName)
    if (stale !== undefined) {
      const staleRefs = credentialRefsInServer(stale.server)
      const staleKey = qualifiedSuiteId(stale.suite.sourceId, stale.suite.id)
      entries.push({
        id: `orphaned:${staleKey}/${stale.serverKey}`,
        name: serverName,
        kind: 'plugin',
        state: 'orphaned',
        source: stale.suite.manifest.name,
        suiteId: staleKey,
        serverKey: stale.serverKey,
        transport: stale.server.type,
        endpoint: endpointOf(stale.server),
        config: redactMcpConfig(stale.server) as Record<string, unknown>,
        tools: observedTools(tools, serverName, localization === undefined ? undefined : localize),
        ...(localization === undefined ? {} : localize(serverName, { name: serverName })),
        reason: 'MCP tools remain after this plugin was disabled or uninstalled',
        code: 'orphaned-tools',
        ...(staleRefs.length === 0 ? {} : { credentialRefs: staleRefs })
      })
      continue
    }
    // A directly declared server is supervised by the same bridge, so its row
    // reports the live phase too: the tools of a dropped connection are stale.
    const connection = connectionByServer.get(serverName)
    const connectionLost = connection !== undefined && connection.phase !== 'connected'
    entries.push({
      id: `direct:${serverName}`,
      name: serverName,
      kind: 'direct',
      state: connectionLost ? (connection.phase === 'connecting' ? 'connecting' : connection.phase === 'reconnecting' ? 'degraded' : 'failed') : 'connected',
      transport: 'observed',
      tools: observedTools(tools, serverName, localization === undefined ? undefined : localize),
      ...(localization === undefined ? {} : localize(serverName, { name: serverName })),
      ...(connectionLost && connection.phase !== 'connecting'
        ? { retryable: true, code: connection.phase === 'failed' ? ('reconnect-stopped' as const) : ('reconnecting' as const), connection }
        : {}),
      ...(connectionLost && connection.phase === 'connecting' ? { connection } : {}),
      ...(connectionLost && connection.error !== undefined ? { reason: connection.error } : {})
    })
  }

  const totals = {
    all: entries.length,
    connected: entries.filter(entry => entry.state === 'connected').length,
    degraded: entries.filter(entry => entry.state === 'degraded').length,
    failed: entries.filter(entry => entry.state === 'failed').length,
    needsCredentials: entries.filter(entry => entry.state === 'needs-credentials').length,
    orphaned: entries.filter(entry => entry.state === 'orphaned').length,
    disabled: entries.filter(entry => entry.state === 'disabled').length,
    foreign: entries.filter(entry => entry.state === 'foreign').length
  }
  return {
    entries,
    observedAt: new Date().toISOString(),
    totals,
    directObservationOnly: true,
    ...(translationPending === 0 ? {} : { translationPending })
  }
}

/** One tool projection for the status wire: the input schema rides along only while it stays small. */
const MAX_SCHEMA_CHARS = 20_000

function observedTools(
  tools: readonly McpToolSnapshot[],
  serverId: string,
  localize: ((id: string, fields: { description?: string }) => TranslationFields) | undefined
): McpStatusTool[] {
  return tools.map(tool => ({
    name: tool.name,
    ...(tool.description === undefined ? {} : { description: tool.description }),
    ...(tool.parameters === undefined || JSON.stringify(tool.parameters).length > MAX_SCHEMA_CHARS ? {} : { parameters: tool.parameters }),
    // One tool per `<serverId>#<toolName>`: two servers may advertise the same
    // tool name with different descriptions, and the same server may describe
    // one tool differently from another.
    ...(localize === undefined ? {} : localize(`${serverId}#${tool.name}`, { description: tool.description }))
  }))
}

function groupObservedTools(observed: readonly McpToolSnapshot[], knownServerNames: ReadonlySet<string>): Map<string, McpToolSnapshot[]> {
  const grouped = new Map<string, McpToolSnapshot[]>()
  for (const tool of observed) {
    if (!tool.name.startsWith('mcp__')) continue
    let serverName: string | undefined
    let rawName: string | undefined
    // Plugin server names contain `__` themselves (`suite__server`), so use
    // known names first and choose the longest matching namespace.
    for (const candidate of knownServerNames) {
      const prefix = `mcp__${candidate}__`
      if (tool.name.startsWith(prefix) && (serverName === undefined || candidate.length > serverName.length)) {
        serverName = candidate
        rawName = tool.name.slice(prefix.length)
      }
    }
    if (serverName === undefined) {
      const parts = tool.name.split('__')
      if (parts.length < 3) continue
      serverName = parts[1]
      rawName = parts.slice(2).join('__')
    }
    if (serverName === undefined || rawName === undefined || rawName === '') continue
    const list = grouped.get(serverName) ?? []
    list.push({
      name: rawName,
      ...(tool.description === undefined ? {} : { description: tool.description }),
      ...(tool.parameters === undefined ? {} : { parameters: tool.parameters })
    })
    grouped.set(serverName, list)
  }
  return grouped
}

function mapHostEntryState(status: HostMcpServerSnapshot['status']): McpStatusState {
  switch (status.state) {
    case 'disabled':
      return 'disabled'
    case 'connected':
      return 'connected'
    case 'connecting':
      return 'connecting'
    case 'reconnecting':
      return 'degraded'
    case 'waiting-authorization':
    case 'waiting-credentials':
      return 'needs-credentials'
    case 'failed':
    case 'closed':
      return 'failed'
  }
}

function hostEntryReason(status: HostMcpServerSnapshot['status']): string | undefined {
  switch (status.state) {
    case 'waiting-authorization':
    case 'waiting-credentials':
    case 'reconnecting':
      return status.lastError
    case 'failed':
      return status.lastError
    case 'closed':
      return status.cleanupError
    default:
      return undefined
  }
}

function endpointOf(server: McpServer): string {
  if (server.type === 'stdio') {
    const safe = redactMcpConfig(server) as { command: string; args?: string[] }
    return [safe.command, ...(safe.args ?? [])].join(' ')
  }
  return redactUrl(server.url)
}
