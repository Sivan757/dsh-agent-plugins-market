/**
 * MCP use cases: the flat service inventory over host `ctx.mcpManager` + plugin
 * declarations, per-server overrides (including `toolLoading` and tool allow/deny),
 * host `restart` / `probe`, and explicit OAuth authorization delegation.
 *
 * Server configuration is edited through saved overrides — a suite's own
 * `mcp.json` stays source-owned and is never rewritten. Personal standalone MCP
 * configuration is owned by this plugin in `~/.agents/mcp.json` and edited in
 * place; only its policy/enable switches live in overrides.
 */
import { qualifiedSuiteId, SWITCH_SETTLE_MS } from '../../../market-catalog/src/index.js'
import { isDirectory } from '../../../market-catalog/src/index.js'
import { discoverSuitesInSource } from '../../../market-catalog/src/index.js'
import type { McpStatusPayload } from './mcp/mcp-status.js'
import type { McpAuthorizeResult, ServerConfigPayload, ServerPolicyPayload } from '../../../market-contracts/src/contracts/market.js'
import type { DiscoveredSuite, Suite } from '../../../market-contracts/src/model/types.js'
import type { McpBackend, McpMountDiagnostic } from '../../../market-contracts/src/contracts/mcp.js'
import { probeHostMcpClient } from './mcp/mcp-backend.js'
import { proxyMismatchFor } from './mcp/proxy-hint.js'
import { declaredMcpPolicy, namespaceMcpPolicy, resolveMcpPolicy, type ResolvedMcpPolicy } from './mcp/mcp-config.js'
import { addUserMcpServer, assertUserMcpServerName, loadUserMcpSuite, removeUserMcpServer, saveUserMcpServer, USER_MCP_SOURCE, USER_MCP_SUITE } from './mcp/mcp-direct-config.js'
import {
  applyOverride,
  loadSuiteOverrides,
  mergeOverridePatch,
  parseMcpPolicyPatch,
  saveSuiteOverrides,
  withoutPolicyFields,
  type McpPolicyPatch,
  type McpServerOverride,
  type McpSuiteOverrides
} from './mcp/mcp-overrides.js'
import { redactMcpConfig, redactMcpOverrides } from '../../../market-contracts/src/redaction.js'
import { buildMcpStatus, declaresAuthHeader } from './mcp/mcp-status.js'
import { resolveRegion } from '../../../market-catalog/src/index.js'
import { restoreRedactedConfig, validateServerMcp } from './mcp/validation.js'
import { withSplitCommand } from './mcp/mcp-command-line.js'
import type { CatalogContext } from '../../../market-catalog/src/index.js'
import type { CatalogPorts, Localization, LocalizeFields, McpBackendInfo } from '../../../market-contracts/src/ports/ports.js'
import type { SourceStore } from '../../../market-catalog/src/index.js'

/** One resolved service configuration plus the MCP policy behind it. */
interface ResolvedServerConfig {
  key: string
  suiteKey: string
  root: string
  value: Record<string, unknown>
  policy?: ResolvedMcpPolicy
  override?: McpServerOverride
  declaredAuth?: boolean
}

export class McpService {
  /** Latest MCP mount diagnostics (suiteId -> reasons), fed by host reconcile. */
  diagnostics: McpMountDiagnostic[] = []

  constructor(
    private readonly context: CatalogContext,
    private readonly ports: CatalogPorts,
    private readonly sources: SourceStore,
    private readonly localizeFields: LocalizeFields,
    private readonly switchSettleMs: number = SWITCH_SETTLE_MS
  ) {}

  /** Build the flat MCP service inventory for the status surface. */
  async status(installedOnly = false): Promise<McpStatusPayload> {
    const snapshot = installedOnly ? await this.context.snapshots.readInstalledCatalog() : await this.context.snapshots.readUserCatalog()
    const userMcp = typeof this.context.agentsRoot === 'string' && this.context.agentsRoot !== '' ? await loadUserMcpSuite(this.context.agentsRoot) : undefined
    const suites = userMcp !== undefined && Object.keys(userMcp.mcp.servers).length > 0 ? [...snapshot.suites, userMcp] : snapshot.suites
    const localization: Localization = { locale: this.ports.localePreference(), localizeFields: this.localizeFields }
    const demanded = this.ports.mcpDemandedMounts?.() ?? []
    const connections = this.ports.mcpConnections?.() ?? []
    const hostServers = this.ports.mcpHostServers?.() ?? []
    const payload = buildMcpStatus(suites, this.diagnostics, this.ports.mcpToolSnapshot(), await this.allOverrides(suites), localization, demanded, connections, hostServers)
    const userSuiteId = qualifiedSuiteId(USER_MCP_SOURCE, USER_MCP_SUITE)
    for (const entry of payload.entries) {
      if (entry.suiteId === userSuiteId) {
        entry.kind = 'direct'
        entry.managed = true
      }
    }
    const backend = await this.backend()
    payload.backend = backend
    const oauthAvailable = this.reauthorizeAvailable()
    for (const entry of payload.entries) {
      const auth = entry.config?.auth as { enabled?: boolean } | undefined
      if (entry.canReauthorize === undefined) {
        const oauthConfigured = auth?.enabled === true
        const oauthChallenged =
          entry.authorizationPending === true ||
          entry.authorizationUrl !== undefined ||
          entry.connection?.reason === 'authorization-pending' ||
          (entry.state === 'needs-credentials' && entry.code !== 'missing-credential') ||
          hasAuthChallengeReason(entry.reason ?? entry.connection?.error, entry.causes)
        entry.canReauthorize =
          oauthAvailable &&
          (entry.kind === 'plugin' || entry.managed === true || entry.hostManaged === true) &&
          entry.transport === 'streamable-http' &&
          auth?.enabled !== false &&
          !declaresAuthHeader(entry.config) &&
          !['disabled', 'foreign', 'orphaned'].includes(entry.state) &&
          (oauthConfigured || oauthChallenged)
      }
      const mismatch = proxyMismatchFor(entry.endpoint, { code: entry.code, reason: entry.reason, causes: entry.causes }, process.env)
      if (mismatch !== undefined) entry.proxyMismatch = mismatch
    }
    return payload
  }

  /** Read one editable plugin MCP service without credential literals. */
  async serverConfig(id: string): Promise<ServerConfigPayload> {
    const config = await this.resolveServerConfig(id)
    const payload: ServerConfigPayload = { kind: 'mcp', id, key: config.key, editable: true, config: redactMcpConfig(config.value) as Record<string, unknown> }
    payload.backend = await this.backend()
    if (config.policy !== undefined) payload.policy = serverPolicyPayload(config.policy, config.override, config.declaredAuth)
    return payload
  }

  /** Validate one personal MCP declaration without persisting it. */
  async validatePersonalServer(name: string, config: unknown): Promise<void> {
    assertUserMcpServerName(name)
    await validateServerMcp(this.context.agentsRoot, name, config, { userOwned: true })
  }

  /** Add one personal MCP server to `~/.agents/mcp.json` without replacing its siblings. */
  async addServer(name: string, config: unknown): Promise<void> {
    return this.context.enqueue(async () => {
      assertUserMcpServerName(name)
      const server = await validateServerMcp(this.context.agentsRoot, name, config, { userOwned: true })
      const existing = await loadUserMcpSuite(this.context.agentsRoot)
      if (existing.errors.length > 0) throw new Error(existing.errors.join('; '))
      if (Object.hasOwn(existing.mcp.servers, name)) throw new Error(`MCP server "${name}" already exists in ~/.agents/mcp.json`)
      await addUserMcpServer(this.context.agentsRoot, name, server)
      await this.context.notifyChanged()
    })
  }

  /** Remove one personal MCP server from `~/.agents/mcp.json` and drop its stored policy. */
  async removeServer(name: string): Promise<void> {
    return this.context.enqueue(async () => {
      await removeUserMcpServer(this.context.agentsRoot, name)
      const suiteKey = qualifiedSuiteId(USER_MCP_SOURCE, USER_MCP_SUITE)
      const overrides = await loadSuiteOverrides(this.context.dataRoot, suiteKey)
      if (Object.hasOwn(overrides, name)) {
        delete overrides[name]
        await saveSuiteOverrides(this.context.dataRoot, suiteKey, overrides)
      }
      await this.context.notifyChanged()
    })
  }

  /** Validate a complete replacement before writing; plugin checkouts remain untouched. */
  async saveServerConfig(id: string, config: unknown, policy?: unknown): Promise<void> {
    return this.context.enqueue(async () => {
      const current = await this.resolveServerConfig(id)
      const value = withSplitCommand(restoreRedactedConfig(config, current.value)) as Record<string, unknown>
      const patch = parseMcpPolicyPatch(policy)
      const userDirect = current.suiteKey === qualifiedSuiteId(USER_MCP_SOURCE, USER_MCP_SUITE)
      const server = await validateServerMcp(current.root, current.key, value, userDirect ? { userOwned: true } : undefined)
      const overrides = await loadSuiteOverrides(this.context.dataRoot, current.suiteKey)
      const existing = overrides[current.key] ?? {}
      // Personal declarations live in ~/.agents/mcp.json; an old override config must not mask a later file edit.
      if (userDirect) await saveUserMcpServer(this.context.agentsRoot, current.key, server)
      const next: McpServerOverride = userDirect ? {} : { config: server }
      if (existing.enabled !== undefined) next.enabled = existing.enabled
      applyAuth(next, patch.auth, existing.auth)
      applyToolList(next, patch.disabledTools, existing.disabledTools)
      applyTimeout(next, 'toolCallTimeoutMs', patch.toolCallTimeoutMs, existing.toolCallTimeoutMs)
      applyTimeout(next, 'startupTimeoutMs', patch.startupTimeoutMs, existing.startupTimeoutMs)
      applyToolLoading(next, patch.toolLoading, existing.toolLoading)
      if (Object.keys(next).length > 0) overrides[current.key] = next
      else delete overrides[current.key]
      await saveSuiteOverrides(this.context.dataRoot, current.suiteKey, overrides)
      await this.context.notifyChanged()
    })
  }

  /** One suite's persisted MCP overrides, addressed by qualified suite id. */
  async overrides(sourceId: string, suiteId: string): Promise<McpSuiteOverrides> {
    const suiteKey = qualifiedSuiteId(sourceId, suiteId)
    const snapshot = await this.context.snapshots.readUserCatalog()
    if (!snapshot.suites.some(suite => suite.sourceId === sourceId && suite.id === suiteId)) throw new Error(`suite "${suiteKey}" not found`)
    return redactMcpOverrides(await loadSuiteOverrides(this.context.dataRoot, suiteKey))
  }

  /** Set or clear one server's MCP override and remount it. */
  async setOverride(sourceId: string, suiteId: string, serverKey: string, override: McpServerOverride | null): Promise<void> {
    await this.updateServerOverride(sourceId, suiteId, serverKey, current => (override === null ? null : mergeOverridePatch(current ?? {}, override)))
  }

  /** Enable or disable one declared server, addressed by the source-qualified suite id. */
  async setServerEnabled(suiteKey: string, serverKey: string, enabled: boolean): Promise<void> {
    const { sourceId, suiteId } = splitSuiteKey(suiteKey)
    await this.setOverride(sourceId, suiteId, serverKey, { enabled })
  }

  /** Allow or deny one tool of a declared server, addressed by the source-qualified suite id. */
  async setServerToolEnabled(suiteKey: string, serverKey: string, tool: string, enabled: boolean): Promise<void> {
    const { sourceId, suiteId } = splitSuiteKey(suiteKey)
    if (tool === '') throw new Error('tool name is required')
    await this.updateServerOverride(sourceId, suiteId, serverKey, current => {
      const denied = new Set(current?.disabledTools ?? [])
      if (enabled) denied.delete(tool)
      else denied.add(tool)
      const next: McpServerOverride = { ...(current ?? {}) }
      if (denied.size === 0) delete next.disabledTools
      else next.disabledTools = [...denied]
      return Object.keys(next).length === 0 ? null : next
    })
  }

  private async updateServerOverride(
    sourceId: string,
    suiteId: string,
    serverKey: string,
    mutate: (current: McpServerOverride | undefined) => McpServerOverride | null
  ): Promise<void> {
    return this.context.enqueue(async () => {
      const suiteKey = qualifiedSuiteId(sourceId, suiteId)
      if (sourceId === USER_MCP_SOURCE && suiteId === USER_MCP_SUITE) {
        const userSuite = await loadUserMcpSuite(this.context.agentsRoot)
        if (userSuite.mcp.servers[serverKey] === undefined) throw new Error(`server "${serverKey}" is not defined in ~/.agents/mcp.json`)
      } else {
        const source = this.context.state.sources.find(entry => entry.id === sourceId)
        if (source === undefined) throw new Error(`unknown source "${sourceId}"`)
        const checkout = this.sources.checkoutPath(source)
        if (!(await isDirectory(checkout))) await this.sources.acquire(source)
        const suites: DiscoveredSuite[] = await discoverSuitesInSource(checkout, sourceId, 'user', source.url)
        const suite = suites.find(entry => entry.id === suiteId)
        if (suite === undefined) throw new Error(`suite "${suiteId}" not found in source "${sourceId}"`)
        if (suite.mcp?.servers[serverKey] === undefined) throw new Error(`server "${serverKey}" is not defined by suite "${suiteId}"`)
      }
      const overrides = await loadSuiteOverrides(this.context.dataRoot, suiteKey)
      const next = mutate(overrides[serverKey])
      if (next === null) delete overrides[serverKey]
      else overrides[serverKey] = next
      await saveSuiteOverrides(this.context.dataRoot, suiteKey, overrides)
      await this.context.notifyChanged()
      await this.context.refreshSettled(this.switchSettleMs)
    })
  }

  /** Re-run the MCP reconcile pass: retries failed mounts and clears residual tools. */
  async retryMounts(): Promise<void> {
    this.ports.mcpRemountAll()
    await this.context.notifyChanged()
    await this.context.refreshSettled()
  }

  /** Restart one named server in the host `mcpManager`, or rebuild its plugin mount. */
  async restartServer(serverName: string): Promise<void> {
    const inHost = this.ports.mcpHostServers?.().some(entry => entry.name === serverName) === true
    if (inHost && this.ports.mcpHostRestart !== undefined) {
      await this.ports.mcpHostRestart(serverName)
      return
    }
    const owner = this.ports.mcpServerOwner(serverName)
    if (owner !== undefined) {
      this.ports.mcpRemount(owner.suiteId, owner.serverKey)
      await this.context.notifyChanged()
      await this.context.refreshSettled()
      return
    }
    await this.retryMounts()
  }

  /** Probe one named server via host `mcpManager` without disturbing its live instance. */
  async probeServer(serverName: string): Promise<Record<string, unknown>> {
    const inHost = this.ports.mcpHostServers?.().some(entry => entry.name === serverName) === true
    if (inHost && this.ports.mcpHostProbe !== undefined) {
      return this.ports.mcpHostProbe(serverName)
    }
    if (this.ports.mcpLocalProbe !== undefined) {
      const local = await this.ports.mcpLocalProbe(serverName)
      if (local !== undefined) return local
    }
    if (this.ports.mcpHostProbe !== undefined) return this.ports.mcpHostProbe(serverName)
    throw new Error('host MCP probe is unavailable in this profile')
  }

  /** Active MCP backend (`host`). */
  async backend(): Promise<McpBackend> {
    return this.ports.mcpBackend()
  }

  /** Live probe of the host MCP client and download-region setting for the plugin config card. */
  async backendInfo(): Promise<McpBackendInfo> {
    const [backend, hostClient, regionSetting] = await Promise.all([this.ports.mcpBackend(), probeHostMcpClient(), this.ports.downloadRegion()])
    return { backend, hostClient, downloadRegion: { setting: regionSetting, effective: resolveRegion(regionSetting, this.ports.localePreference()) } }
  }

  /**
   * Trigger host-managed browser OAuth authorization (`ctx.mcpManager.startAuthorization`),
   * optionally signing out first (`reset: true`) to replace an existing grant without
   * racing the host manager's own credential deletion and remount lifecycle.
   */
  async reauthorize(serverName: string, reset = true): Promise<McpAuthorizeResult> {
    return this.context.enqueue(async () => {
      const owner = this.ports.mcpServerOwner(serverName)
      if (owner !== undefined) {
        const { sourceId, suiteId } = splitSuiteKey(owner.suiteId)
        const suite =
          sourceId === USER_MCP_SOURCE && suiteId === USER_MCP_SUITE
            ? await loadUserMcpSuite(this.context.agentsRoot)
            : (await this.context.snapshots.readUserCatalog()).suites.find(entry => entry.sourceId === sourceId && entry.id === suiteId)
        const server = suite?.mcp?.servers[owner.serverKey]
        if (suite !== undefined && server !== undefined && server.type === 'streamable-http') {
          const overrides = await loadSuiteOverrides(this.context.dataRoot, owner.suiteId)
          const existing = overrides[owner.serverKey]
          if (existing?.auth?.enabled !== true) {
            overrides[owner.serverKey] = {
              ...(existing ?? {}),
              auth: {
                enabled: true,
                ...(existing?.auth?.scope === undefined ? {} : { scope: existing.auth.scope }),
                ...(existing?.auth?.clientId === undefined ? {} : { clientId: existing.auth.clientId })
              }
            }
            await saveSuiteOverrides(this.context.dataRoot, owner.suiteId, overrides)
            await this.context.notifyChanged()
            await this.context.refreshSettled(this.switchSettleMs)
          }
        }
      }
      if (this.ports.mcpHostAuthorize !== undefined && this.ports.mcpHostServers?.().some(entry => entry.name === serverName)) {
        return this.ports.mcpHostAuthorize(serverName, reset)
      }
      if (reset) await this.ports.credentialsStore?.deleteGrantRecord(serverName)
      if (owner !== undefined) this.ports.mcpRemount(owner.suiteId, owner.serverKey)
      await this.context.notifyChanged()
      return {}
    })
  }

  /** Whether explicit OAuth re-authorization is supported in this composition. */
  reauthorizeAvailable(): boolean {
    return this.ports.mcpHostAuthorize !== undefined || this.ports.credentialsStore !== undefined
  }

  /** MCP overrides for a supplied runtime selection, or the full market catalog when omitted. */
  async allOverrides(suites?: readonly Suite[]): Promise<Map<string, McpSuiteOverrides>> {
    const map = new Map<string, McpSuiteOverrides>()
    for (const suite of suites ?? (await this.context.snapshots.readUserCatalog()).suites) {
      const suiteKey = qualifiedSuiteId(suite.sourceId, suite.id)
      const overrides = await loadSuiteOverrides(this.context.dataRoot, suiteKey)
      if (Object.keys(overrides).length > 0) map.set(suiteKey, overrides)
    }
    return map
  }

  private async resolveServerConfig(id: string): Promise<ResolvedServerConfig> {
    const userMcp = typeof this.context.agentsRoot === 'string' && this.context.agentsRoot !== '' ? await loadUserMcpSuite(this.context.agentsRoot) : undefined
    const suites = [...(await this.context.snapshots.readUserCatalog()).suites, ...(userMcp !== undefined && Object.keys(userMcp.mcp.servers).length > 0 ? [userMcp] : [])]
    for (const suite of suites) {
      const suiteKey = qualifiedSuiteId(suite.sourceId, suite.id)
      for (const [key, server] of Object.entries(suite.mcp?.servers ?? {})) {
        if (id !== `plugin:${suiteKey}/${key}`) continue
        const override = (await loadSuiteOverrides(this.context.dataRoot, suiteKey))[key]
        const declared = namespaceMcpPolicy(suite, key)
        return {
          key,
          suiteKey,
          root: suite.root,
          value: { ...withoutPolicyFields(applyOverride(server, override)) },
          policy: resolveMcpPolicy(declaredMcpPolicy(server, declared), override),
          ...(override === undefined ? {} : { override }),
          ...(declared?.auth?.enabled === undefined ? {} : { declaredAuth: declared.auth.enabled })
        }
      }
    }
    throw new Error('service configuration is not managed by this plugin')
  }
}

function splitSuiteKey(suiteKey: string): { sourceId: string; suiteId: string } {
  const separator = suiteKey.indexOf('/')
  if (separator <= 0) throw new Error(`invalid suite id "${suiteKey}"`)
  return { sourceId: suiteKey.slice(0, separator), suiteId: suiteKey.slice(separator + 1) }
}

function serverPolicyPayload(policy: ResolvedMcpPolicy, override: McpServerOverride | undefined, declaredAuth: boolean | undefined): ServerPolicyPayload {
  const userDenied = override?.disabledTools ?? null
  const userAuth = override?.auth?.enabled ?? null
  const suiteAuth = declaredAuth ?? null
  return {
    toolCallTimeout: policy.toolCallTimeout,
    startupTimeout: policy.startupTimeout,
    deniedTools: { user: userDenied, suite: policy.suiteDisabledTools ?? null, effective: policy.disabledTools ?? [] },
    auth: { user: userAuth, suite: suiteAuth, effective: userAuth ?? suiteAuth ?? false }
  }
}

function applyAuth(target: McpServerOverride, patch: McpPolicyPatch['auth'], stored: McpServerOverride['auth']): void {
  if (patch === undefined) {
    if (stored !== undefined) target.auth = stored
    return
  }
  if (patch !== null) target.auth = patch
}

function applyToolList(target: McpServerOverride, patch: string[] | null | undefined, stored: string[] | undefined): void {
  if (patch === undefined) {
    if (stored !== undefined) target.disabledTools = stored
    return
  }
  if (patch !== null && patch.length > 0) target.disabledTools = patch
}

function applyTimeout(target: McpServerOverride, field: 'toolCallTimeoutMs' | 'startupTimeoutMs', patch: number | null | undefined, stored: number | undefined): void {
  if (patch === undefined) {
    if (stored !== undefined) target[field] = stored
    return
  }
  if (patch !== null) target[field] = patch
}

function applyToolLoading(target: McpServerOverride, patch: McpPolicyPatch['toolLoading'], stored: McpServerOverride['toolLoading']): void {
  if (patch === undefined) {
    if (stored !== undefined) target.toolLoading = stored
    return
  }
  if (patch !== null) target.toolLoading = patch
}

const AUTH_CHALLENGE_PATTERN = /\b401\b|unauthorized|invalid[_ -]?token|authorization|oauth|auth required|requires auth/i

function hasAuthChallengeReason(reason: string | undefined, causes: readonly string[] | undefined): boolean {
  const text = [reason, ...(causes ?? [])].filter((line): line is string => typeof line === 'string' && line !== '').join('\n')
  return text !== '' && AUTH_CHALLENGE_PATTERN.test(text)
}
