/**
 * Runtime MCP mounts: Host-first integration over `@deepseek-ai/dsh-mcp-manager`
 * (`ctx.mcpManager.register`) for global suite servers, and `@deepseek-ai/dsh-mcp-client`
 * (`McpClientHost`) for session/agent-scoped mounts or portable literal strings.
 *
 * Enterprise GPO policy checks (`policyFilter`), plugin data directory creation,
 * login-shell stdio PATH lookup, duplicate-mount deduplication, foreign-mount
 * collision detection, and per-server tool allow/deny guards are enforced here.
 *
 * @module runtime/mcp/mcp-mounts
 */
import type { Context } from '@deepseek-ai/cordis'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type { McpConnectionStatusHandle, McpProbeResult, McpServerInstance } from '@deepseek-ai/dsh-mcp-client'
import type { McpManagedServerView, McpServerRegistration } from '@deepseek-ai/dsh-mcp-manager'
import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { hasNonCredentialTemplate, type Config } from '../../application/mcp/mcp-bridge-config.js'
import { hostMcpCredentialKey } from './mcp-auth-record.js'
import { hostStatusToConnectionObservation } from './host-mcp-status.js'
import { forgetMcpConnection, recordMcpConnection } from './mcp-connection-registry.js'
import { mcpCredentialResolver } from './mcp-credentials.js'
import { toMcpMounts, type McpMountRequest } from '../../application/mcp/mcp-config.js'
import { isUserMcpSuite } from '../../application/mcp/mcp-direct-config.js'
import type { McpSuiteOverrides } from '../../application/mcp/mcp-overrides.js'
import type { McpBackend, McpMountDiagnostic } from '../../../../market-contracts/src/contracts/mcp.js'
import type { RuntimePolicyFilter } from '../../../../market-contracts/src/contracts/policy.js'
import type { Suite } from '../../../../market-contracts/src/model/types.js'
import { qualifiedSuiteId, suiteDataDir } from '../../../../market-catalog/src/index.js'
import { redactErrorMessage } from '../../../../market-contracts/src/redaction.js'
import {
  causeMessages,
  optionalService,
  resolveDeclaredCommand,
  RetryScheduler,
  SerialPassQueue,
  toolsServiceOf,
  type ExtensionMcpServerOwner,
  type ExtensionMcpTool
} from '../../../../market-runtime/src/index.js'

export type { McpMountDiagnostic }

/** Host 0.3.0+ tracks per-instance tool registrations natively via `McpConnectionStatusHandle.registers()`. */
export function supportsMcpSessionControl(_backend?: McpBackend): boolean {
  return true
}

interface ToolFilterPolicy {
  enabledTools?: readonly string[]
  disabledTools?: readonly string[]
}

interface LiveMount {
  suiteId: string
  serverKey: string
  serverName: string
  configFingerprint: string
  toolPolicy: ToolFilterPolicy
  statusHandle?: McpConnectionStatusHandle
  probeHost?: HostClientHostLike
  probeConfig?: unknown
  disposer: () => void | Promise<void>
}

interface HostManagerLike {
  list?(): McpManagedServerView[]
  register?(name: string, entry: McpServerRegistration): () => void
}

interface HostClientModuleLike {
  McpClientHost: new (ctx: Context) => HostClientHostLike
}

interface HostClientHostLike {
  validate(input: unknown, path: readonly string[]): unknown
  mount(config: unknown): McpServerInstance
  probe?(config: unknown): Promise<McpProbeResult>
}

interface ToolsRuntimeLike {
  getAll?(scope?: object): ReadonlyArray<{ name: string }>
  schemas?(scope?: object): ReadonlyArray<{ name: string }>
  get?(name: string, scope?: object): { readonly name: string } | undefined
  guard?(handler: (exec: { name: string; arguments?: unknown }) => string | undefined): () => void
  restrict?(filter: { deny?: string[] }): () => void
}

export class McpMountRegistry {
  private readonly live = new Map<string, LiveMount>()
  private readonly names = new Map<string, string>()
  private readonly credentialRefs = new Set<string>()
  private overridesProvider: () => Promise<Map<string, McpSuiteOverrides>> = async () => new Map()
  private toolNamesProvider: () => string[] = () => []
  private backendProvider: () => Promise<McpBackend> = async () => 'host'
  private entryFilter: (() => { allows(face: 'mcp', entryId: string): boolean }) | undefined
  private policyFilterProvider: (() => RuntimePolicyFilter | undefined) | undefined
  private readonly passes = new SerialPassQueue()
  private readonly retries: RetryScheduler
  private readonly forcedRemounts = new Set<string>()
  private readonly retiring = new Set<string>()
  private lastEnabled: Suite[] = []

  private guardDisposer: (() => void) | undefined
  private restrictDisposer: (() => void) | undefined
  private toolsChangeDisposer: (() => void) | undefined
  private ownedClientHost: HostClientHostLike | undefined

  constructor(
    private readonly ctx: Context,
    private readonly pluginDataRoot: string
  ) {
    this.retries = new RetryScheduler({
      replay: () => this.reconcile(this.lastEnabled),
      log: message => this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${message}`)
    })
  }

  /** Install the per-suite overrides provider (suiteId -> overrides). */
  setOverridesProvider(provider: () => Promise<Map<string, McpSuiteOverrides>>): void {
    this.overridesProvider = provider
  }

  /** Install the live model-facing tool-name provider (for foreign `mcp__<name>__` conflict detection). */
  setToolNamesProvider(provider: () => string[]): void {
    this.toolNamesProvider = provider
  }

  /** Install the backend provider (retained for adapter contract parity). */
  setBackendProvider(provider: () => Promise<McpBackend>): void {
    this.backendProvider = provider
  }

  /** Install the per-workspace entry filter read at wanted-row time. */
  setEntryFilter(filter: () => { allows(face: 'mcp', entryId: string): boolean }): void {
    this.entryFilter = filter
  }

  /** Install an enterprise policy filter governing blocked suites and external stdio MCP servers. */
  setPolicyFilter(filter: RuntimePolicyFilter | (() => RuntimePolicyFilter | undefined) | undefined): void {
    this.policyFilterProvider = typeof filter === 'function' ? filter : filter === undefined ? undefined : () => filter
  }

  /** Whether the last catalog snapshot uses one credential reference. */
  usesCredential(ref: string): boolean {
    return this.credentialRefs.has(ref)
  }

  /** Flag one mount for an explicit rebuild on the next reconcile. */
  forceRemount(suiteId: string, serverKey: string): void {
    this.forcedRemounts.add(mountKey(suiteId, serverKey))
  }

  /** Flag every live mount for a rebuild on the next reconcile. */
  forceRemountAll(): void {
    for (const key of this.live.keys()) this.forcedRemounts.add(key)
  }

  /** The mount key owning one derived serverName; undefined when not mounted here. */
  serverOwner(serverName: string): { suiteId: string; serverKey: string } | undefined {
    const owner = this.names.get(serverName)
    if (owner === undefined) return undefined
    const separator = owner.indexOf('\u0000')
    return { suiteId: owner.slice(0, separator), serverKey: owner.slice(separator + 1) }
  }

  /** Live mounted server identities for fallback prefix matching (e.g. on-demand agent-scoped tools). */
  serverOwners(): ExtensionMcpServerOwner[] {
    return [...this.live.values()].map(live => ({
      serverName: live.serverName,
      resourceId: 'mcp:plugin:' + live.suiteId + '/' + live.serverKey,
      suiteId: live.suiteId
    }))
  }

  /** Whether one public MCP tool name is permitted by the server's active enabledTools/disabledTools policy. */
  allowsToolName(toolName: string): boolean {
    const match = this.findLiveForToolName(toolName)
    if (match === undefined) return true
    return allowsMcpTool(match.live.toolPolicy, match.rawName)
  }

  /** Probe a live server mounted through direct `McpClientHost` fallback; undefined when not mounted here. */
  async probe(serverName: string): Promise<Record<string, unknown> | undefined> {
    for (const live of this.live.values()) {
      if (live.serverName !== serverName) continue
      if (typeof live.probeHost?.probe === 'function' && live.probeConfig !== undefined) {
        return { ...(await live.probeHost.probe(live.probeConfig)) }
      }
      return undefined
    }
    return undefined
  }

  /**
   * Current exact `ToolDefinition` ownership for session-scoped extension tool gating,
   * using host `statusHandle.registers(def)` when available and matching `serverName` prefix
   * for global `ctx.mcpManager` registrations.
   */
  toolOwnership(): ExtensionMcpTool[] {
    const scope = scopeOf(this.ctx)
    const tools = toolsServiceOf(this.ctx) as ToolsRuntimeLike | undefined
    if (tools === undefined) return []
    const definitions = collectScopeDefinitions(tools, scope)
    if (definitions.length === 0) return []

    const result: ExtensionMcpTool[] = []
    for (const live of this.live.values()) {
      const resourceId = 'mcp:plugin:' + live.suiteId + '/' + live.serverKey
      const prefix = `mcp__${live.serverName}__`
      for (const definition of definitions) {
        const owned = live.statusHandle !== undefined ? live.statusHandle.registers(definition as never) : definition.name.startsWith(prefix)
        if (!owned) continue
        result.push({ name: definition.name, definition, resourceId, suiteId: live.suiteId, scope })
      }
    }
    return result
  }

  /** Queue one reconciliation behind any in-flight mount/unmount pass. */
  reconcile(enabledSuites: Suite[]): Promise<McpMountDiagnostic[]> {
    return this.passes.run(() => this.reconcileNow(enabledSuites))
  }

  private async reconcileNow(enabledSuites: Suite[]): Promise<McpMountDiagnostic[]> {
    await this.backendProvider().catch(() => 'host' as const)
    this.lastEnabled = [...enabledSuites]
    const active = enabledSuites.filter(suite => suite.activeSurfaces.mcp !== false)
    const overrides = await this.overridesProvider()
    const resolver = mcpCredentialResolver(this.ctx)
    const manager = optionalService(this.ctx, 'mcpManager') as HostManagerLike | undefined
    const preserveCredentialTemplates = scopeOf(this.ctx) === undefined && typeof manager?.register === 'function' && hasHostCredentials(this.ctx)
    const wanted = new Map<string, { suite: Suite; serverKey: string; request: McpMountRequest }>()
    const diagnostics: McpMountDiagnostic[] = []
    const policy = this.policyFilterProvider?.()
    this.credentialRefs.clear()

    for (const suite of active) {
      const suiteKey = qualifiedSuiteId(suite.sourceId, suite.id)
      const blocked = policy?.blockedReason(suite.sourceId, suite.id)
      if (blocked !== undefined) {
        for (const serverKey of Object.keys(suite.mcp?.servers ?? {})) {
          diagnostics.push({
            suiteId: suiteKey,
            serverKey,
            reason: `Blocked by enterprise policy: ${blocked}`,
            code: 'policy-blocked'
          })
        }
        continue
      }
      const suiteOverrides = overrides.get(suiteKey)
      const { mounts, failures, credentialRefs } = await toMcpMounts(suite, this.pluginDataRoot, suiteOverrides, resolver, { preserveCredentialTemplates })
      for (const ref of credentialRefs) this.credentialRefs.add(ref)
      for (const failure of failures) {
        diagnostics.push({
          suiteId: suiteKey,
          serverKey: failure.serverKey,
          reason: failure.reason,
          ...(failure.code === undefined ? {} : { code: failure.code }),
          ...(failure.credentialRefs === undefined ? {} : { credentialRefs: failure.credentialRefs })
        })
      }
      for (const mount of mounts) {
        if (this.entryFilter?.().allows('mcp', `mcp:${mount.config.serverName}`) === false) continue
        if (mount.config.transport === 'stdio' && policy !== undefined && !policy.allowsStdioMcpForSuite(suite.sourceId)) {
          diagnostics.push({
            suiteId: mount.suiteId,
            serverKey: mount.serverKey,
            reason: 'Blocked by enterprise policy: external stdio MCP servers are disabled (allowExternalStdioMcp=false)',
            code: 'policy-blocked'
          })
          continue
        }
        wanted.set(mountKey(mount.suiteId, mount.serverKey), { suite, serverKey: mount.serverKey, request: mount })
      }
    }

    const removals = [...this.live].filter(([key]) => !wanted.has(key))
    for (const slot of await runBounded(removals, MOUNT_PASS_CONCURRENCY, ([key, live]) => this.unmountThenReport(key, live))) {
      if (slot.ok) diagnostics.push(slot.value)
      else diagnostics.push({ suiteId: slot.item[1].suiteId, serverKey: slot.item[1].serverKey, reason: `unmount failed: ${messageOf(slot.error)}`, code: 'unmount-failed' })
    }

    const claims = new Map<string, string>()
    const additions: Addition[] = []
    const claimants: Addition[] = []
    for (const [key, entry] of wanted) {
      const live = this.live.get(key)
      if (live !== undefined && !this.forcedRemounts.has(key) && live.configFingerprint === fingerprintOf(entry.request)) {
        live.toolPolicy = toolPolicyOf(entry.request.config)
        this.retries.settle(key)
        continue
      }
      this.forcedRemounts.delete(key)
      const serverName = entry.request.config.serverName
      const owner = this.serverOwner(serverName)
      const heldBy = owner === undefined || mountKey(owner.suiteId, owner.serverKey) === key ? claims.get(serverName) : owner.suiteId
      if (heldBy !== undefined) {
        claimants.push({ key, entry, live })
        continue
      }
      claims.set(serverName, qualifiedSuiteId(entry.suite.sourceId, entry.suite.id))
      additions.push({ key, entry, live })
    }

    const added = await runBounded(additions, MOUNT_PASS_CONCURRENCY, addition => this.mountThenReport(addition))
    collect(added, diagnostics, (addition, error) => this.unexpectedFailure(addition, error))
    const takeover = claimants.filter(addition => this.serverOwner(addition.entry.request.config.serverName) === undefined)
    const taken = await runBounded(takeover, MOUNT_PASS_CONCURRENCY, addition => this.mountThenReport(addition))
    collect(taken, diagnostics, (addition, error) => this.unexpectedFailure(addition, error))
    const takenKeys = new Set(takeover.map(addition => addition.key))
    for (const addition of claimants) {
      if (takenKeys.has(addition.key)) continue
      const serverName = addition.entry.request.config.serverName
      const owner = this.serverOwner(serverName)
      diagnostics.push({
        suiteId: qualifiedSuiteId(addition.entry.suite.sourceId, addition.entry.suite.id),
        serverKey: addition.entry.serverKey,
        reason: `server "${serverName}" is already mounted from ${owner?.suiteId ?? 'another suite'} — this suite's copy is redundant and was skipped`,
        code: 'duplicate-mount'
      })
      this.retries.schedule({ key: addition.key, label: `${addition.entry.suite.id}/${addition.entry.serverKey}` })
    }

    this.syncToolFilters()
    return diagnostics.filter(diagnostic => diagnostic.reason !== 'unmounted')
  }

  private async unmountThenReport(key: string, live: LiveMount): Promise<McpMountDiagnostic> {
    const reason = await this.unmount(key, live)
    return {
      suiteId: live.suiteId,
      serverKey: live.serverKey,
      reason: reason ?? 'unmounted',
      ...(reason === undefined ? {} : { code: 'unmount-failed' as const })
    }
  }

  private async mountThenReport({ key, entry, live }: Addition): Promise<McpMountDiagnostic | undefined> {
    if (live !== undefined) {
      const reason = await this.unmount(key, live)
      if (reason !== undefined) return { suiteId: live.suiteId, serverKey: live.serverKey, reason, code: 'unmount-failed' }
    }
    const startedAt = Date.now()
    const failure = await this.mountWith(entry.request)
    const mountMs = Date.now() - startedAt
    if (failure === undefined) {
      this.retries.settle(key)
      return undefined
    }
    const informational = failure.code === 'foreign-mount' || failure.code === 'duplicate-mount'
    // A personal ~/.agents/mcp.json server superseded by Host Connectors yields cleanly without retry churn.
    if (!(isUserMcpSuite(entry.suite) && failure.code === 'foreign-mount')) {
      this.retries.schedule({ key, label: `${entry.suite.id}/${entry.serverKey}`, ...(informational ? {} : { reason: failure.reason }) })
    }
    return {
      suiteId: qualifiedSuiteId(entry.suite.sourceId, entry.suite.id),
      serverKey: entry.serverKey,
      reason: failure.reason,
      code: failure.code,
      mountMs,
      ...(failure.causes === undefined || failure.causes.length === 0 ? {} : { causes: failure.causes })
    }
  }

  private unexpectedFailure({ key, entry, live }: Addition, error: unknown): McpMountDiagnostic {
    const suiteId = qualifiedSuiteId(entry.suite.sourceId, entry.suite.id)
    const reason = `mount failed: ${redactErrorMessage(messageOf(error))}`
    this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${reason} (${suiteId}/${entry.serverKey})`)
    this.retries.schedule({ key, label: `${entry.suite.id}/${entry.serverKey}`, reason })
    if (live === undefined && this.live.get(key) === undefined) this.names.delete(entry.request.config.serverName)
    return { suiteId, serverKey: entry.serverKey, reason, code: 'mount-failed', ...(causeMessages(error).length === 0 ? {} : { causes: causeMessages(error) }) }
  }

  /** Dispose every live mount and release tool guards/restrictions. */
  async disposeAll(): Promise<void> {
    await this.passes.run(async () => {
      await runBounded([...this.live], MOUNT_PASS_CONCURRENCY, async ([key, live]) => {
        await this.unmount(key, live)
      })
    })
    this.retries.clear()
    this.credentialRefs.clear()
    this.retiring.clear()
    this.toolsChangeDisposer?.()
    this.toolsChangeDisposer = undefined
    this.guardDisposer?.()
    this.guardDisposer = undefined
    this.restrictDisposer?.()
    this.restrictDisposer = undefined
    this.ownedClientHost = undefined
  }

  private async mountWith(request: McpMountRequest): Promise<Omit<McpMountDiagnostic, 'suiteId' | 'serverKey'> | undefined> {
    const { config } = request
    if (config.transport === 'stdio') {
      const separator = request.suiteId.indexOf('/')
      const sourceId = separator === -1 ? request.suiteId : request.suiteId.slice(0, separator)
      const suiteId = separator === -1 ? request.suiteId : request.suiteId.slice(separator + 1)
      await mkdir(suiteDataDir(this.pluginDataRoot, sourceId, suiteId), { recursive: true })
    }

    const owner = this.serverOwner(config.serverName)
    if (owner !== undefined) {
      return {
        reason: `server "${config.serverName}" is already mounted from ${owner.suiteId} — this suite's copy is redundant and was skipped`,
        code: 'duplicate-mount'
      }
    }

    const manager = optionalService(this.ctx, 'mcpManager') as HostManagerLike | undefined
    const managerRows = manager?.list?.() ?? []
    const hostConfigured = managerRows.some(row => row.name === config.serverName && row.configured !== false)
    if (this.retiring.has(config.serverName)) {
      const inManager = managerRows.some(row => row.name === config.serverName)
      const inTools = this.toolNamesProvider().some(name => name.startsWith(`mcp__${config.serverName}__`))
      if (hostConfigured || (!inManager && !inTools)) {
        this.retiring.delete(config.serverName)
      }
    }

    const prefix = `mcp__${config.serverName}__`
    const ownedTools = new Set(this.toolOwnership().map(row => row.name))
    const retiringSelf = this.retiring.has(config.serverName) && !hostConfigured
    const foreignTools = retiringSelf ? [] : this.toolNamesProvider().filter(name => name.startsWith(prefix) && !ownedTools.has(name))
    if (foreignTools.length > 0) {
      return {
        reason: `serverName "${config.serverName}" is already mounted by another MCP client (matching tools: ${foreignTools.slice(0, 3).join(', ')}${foreignTools.length > 3 ? `, +${foreignTools.length - 3} more` : ''}) — skipped to avoid a duplicate mount`,
        code: 'foreign-mount'
      }
    }

    // Preserve login-shell command resolution for stdio servers lacking an explicit PATH.
    let resolvedConfig: Config = config
    let commandDiagnostic: string | undefined
    if (config.transport === 'stdio') {
      const resolution = await resolveDeclaredCommand(this.ctx, config.command, config.env)
      if (resolution !== undefined) {
        if (resolution.path !== undefined) {
          resolvedConfig = { ...config, env: { ...config.env, PATH: resolution.path } }
        }
        commandDiagnostic = resolution.diagnostic
      }
    }
    if (commandDiagnostic !== undefined) {
      this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${commandDiagnostic} (${request.suiteId}/${request.serverKey})`)
    }

    const oauth = buildHostOAuthConfig(resolvedConfig)
    const toolPolicy = toolPolicyOf(resolvedConfig)
    const toolLoading = resolvedConfig.toolLoading ?? 'on-demand'
    const isGlobalScope = scopeOf(this.ctx) === undefined

    // Global mounts without literal `${...}` substrings register straight into `ctx.mcpManager`
    // so the host Connectors page and plugin fleet share one unified server registry.
    if (isGlobalScope && typeof manager?.register === 'function' && !hasNonCredentialTemplate(resolvedConfig)) {
      const latestRows = manager.list?.() ?? []
      const managerConflict = latestRows.some(row => row.name === resolvedConfig.serverName && (row.configured !== false || !this.retiring.has(resolvedConfig.serverName)))
      if (managerConflict) {
        return {
          reason: `serverName "${resolvedConfig.serverName}" is already configured in the host MCP manager — skipped to avoid a duplicate mount`,
          code: 'foreign-mount'
        }
      }
      const entry: McpServerRegistration =
        resolvedConfig.transport === 'stdio'
          ? {
              transport: 'stdio',
              command: resolvedConfig.command,
              args: [...resolvedConfig.args],
              env: { ...resolvedConfig.env },
              cwd: resolvedConfig.cwd,
              toolCallTimeoutMs: resolvedConfig.toolCallTimeoutMs,
              ...(resolvedConfig.startupTimeoutMs === undefined ? {} : { startupTimeoutMs: resolvedConfig.startupTimeoutMs }),
              ...(resolvedConfig.reconnect === undefined ? {} : { reconnect: resolvedConfig.reconnect }),
              toolLoading
            }
          : {
              transport: 'streamable-http',
              url: resolvedConfig.url,
              headers: { ...resolvedConfig.headers },
              ...(oauth === undefined ? {} : { oauth }),
              toolCallTimeoutMs: resolvedConfig.toolCallTimeoutMs,
              ...(resolvedConfig.startupTimeoutMs === undefined ? {} : { startupTimeoutMs: resolvedConfig.startupTimeoutMs }),
              ...(resolvedConfig.reconnect === undefined ? {} : { reconnect: resolvedConfig.reconnect }),
              toolLoading
            }
      this.names.set(resolvedConfig.serverName, mountKey(request.suiteId, request.serverKey))
      try {
        const unregister = manager.register(resolvedConfig.serverName, entry)
        this.retiring.delete(resolvedConfig.serverName)
        this.live.set(mountKey(request.suiteId, request.serverKey), {
          suiteId: request.suiteId,
          serverKey: request.serverKey,
          serverName: resolvedConfig.serverName,
          configFingerprint: fingerprintOf(request),
          toolPolicy,
          disposer: () => {
            this.retiring.add(resolvedConfig.serverName)
            try {
              unregister()
            } finally {
              forgetMcpConnection(resolvedConfig.serverName)
            }
          }
        })
        this.names.set(resolvedConfig.serverName, `${request.suiteId}\u0000${request.serverKey}`)
        return undefined
      } catch (error) {
        this.names.delete(resolvedConfig.serverName)
        return { reason: `mount failed: ${redactErrorMessage(messageOf(error))}`, code: 'mount-failed', causes: causeMessages(error) }
      }
    }

    // Scoped agent/session mounts or configs carrying literal portable `${...}` text
    // mount via `@deepseek-ai/dsh-mcp-client` (`McpClientHost`) with `expandTemplates: false`.
    let clientModule: HostClientModuleLike
    try {
      clientModule = await import('@deepseek-ai/dsh-mcp-client')
    } catch {
      return {
        reason: '@deepseek-ai/dsh-mcp-client is not installed in this profile; cannot mount scoped or literal MCP server',
        code: 'mount-failed'
      }
    }

    const hostClient = this.resolveClientHost(clientModule, isGlobalScope)
    const rawHostConfig =
      resolvedConfig.transport === 'stdio'
        ? {
            transport: 'stdio',
            serverName: resolvedConfig.serverName,
            command: resolvedConfig.command,
            args: [...resolvedConfig.args],
            env: { ...resolvedConfig.env },
            cwd: resolvedConfig.cwd,
            expandTemplates: false,
            failOnStartupError: false,
            toolCallTimeoutMs: resolvedConfig.toolCallTimeoutMs,
            ...(resolvedConfig.startupTimeoutMs === undefined ? {} : { startupTimeoutMs: resolvedConfig.startupTimeoutMs }),
            ...(resolvedConfig.reconnect === undefined ? {} : { reconnect: resolvedConfig.reconnect }),
            toolLoading
          }
        : {
            transport: 'streamable-http',
            serverName: resolvedConfig.serverName,
            url: resolvedConfig.url,
            headers: { ...resolvedConfig.headers },
            ...(oauth === undefined ? {} : { oauth }),
            expandTemplates: false,
            failOnStartupError: false,
            toolCallTimeoutMs: resolvedConfig.toolCallTimeoutMs,
            ...(resolvedConfig.startupTimeoutMs === undefined ? {} : { startupTimeoutMs: resolvedConfig.startupTimeoutMs }),
            ...(resolvedConfig.reconnect === undefined ? {} : { reconnect: resolvedConfig.reconnect }),
            toolLoading
          }

    this.names.set(resolvedConfig.serverName, mountKey(request.suiteId, request.serverKey))
    let instance: McpServerInstance | undefined
    let stopStatusListener: (() => void) | undefined
    try {
      const validated = hostClient.validate(rawHostConfig, ['plugins', resolvedConfig.serverName])
      instance = hostClient.mount(validated)
      const statusHandle = await instance.ready
      const publishStatus = (): void => {
        const obs = hostStatusToConnectionObservation(resolvedConfig.serverName, statusHandle.current())
        if (obs !== undefined) recordMcpConnection(obs)
      }
      stopStatusListener = statusHandle.onChange(publishStatus)
      publishStatus()
      this.live.set(mountKey(request.suiteId, request.serverKey), {
        suiteId: request.suiteId,
        serverKey: request.serverKey,
        serverName: resolvedConfig.serverName,
        configFingerprint: fingerprintOf(request),
        toolPolicy,
        statusHandle,
        probeHost: hostClient,
        probeConfig: validated,
        disposer: async () => {
          stopStatusListener?.()
          forgetMcpConnection(resolvedConfig.serverName)
          await instance?.dispose()
        }
      })
      this.names.set(resolvedConfig.serverName, `${request.suiteId}\u0000${request.serverKey}`)
      return undefined
    } catch (error) {
      stopStatusListener?.()
      if (instance !== undefined) {
        try {
          await instance.dispose()
        } catch {
          // Startup failure is the real signal.
        }
      }
      this.names.delete(resolvedConfig.serverName)
      return { reason: `mount failed: ${redactErrorMessage(messageOf(error))}`, code: 'mount-failed', causes: causeMessages(error) }
    }
  }

  private resolveClientHost(clientModule: HostClientModuleLike, isGlobalScope: boolean): HostClientHostLike {
    const existing = optionalService(this.ctx, 'mcpClientHost') as HostClientHostLike | undefined
    if (isGlobalScope && existing !== undefined) return existing
    return (this.ownedClientHost ??= new clientModule.McpClientHost(this.ctx))
  }

  private async unmount(key: string, live: LiveMount): Promise<string | undefined> {
    try {
      await live.disposer()
      this.live.delete(key)
      this.names.delete(live.serverName)
      forgetMcpConnection(live.serverName)
      this.syncToolFilters()
      await this.waitForRetiredMount(live.serverName)
      return undefined
    } catch (error) {
      const reason = `unmount failed: ${redactErrorMessage(messageOf(error))}`
      this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${reason} (${live.suiteId}/${live.serverKey})`)
      return reason
    }
  }

  private isStillRetiring(serverName: string): boolean {
    const manager = optionalService(this.ctx, 'mcpManager') as HostManagerLike | undefined
    const inManager = manager?.list?.().some(row => row.name === serverName && row.configured !== true) === true
    if (inManager) return true
    const prefix = `mcp__${serverName}__`
    return this.toolNamesProvider().some(name => name.startsWith(prefix))
  }

  private async waitForRetiredMount(serverName: string): Promise<void> {
    if (!this.retiring.has(serverName)) return
    const deadline = Date.now() + RETIRE_SETTLE_BUDGET_MS
    while (this.isStillRetiring(serverName)) {
      if (Date.now() >= deadline) return
      await new Promise(resolve => setTimeout(resolve, RETIRE_POLL_INTERVAL_MS))
    }
    this.retiring.delete(serverName)
  }

  /**
   * Enforce per-server `enabledTools` / `disabledTools` policies via `ctx.tools.guard`
   * (works globally & in scopes for both Native and PTC execution) plus `ctx.tools.restrict`
   * when mounted inside a scoped child context.
   */
  private syncToolFilters(): void {
    const tools = toolsServiceOf(this.ctx) as ToolsRuntimeLike | undefined
    if (tools === undefined) return
    const anyPolicy = [...this.live.values()].some(mount => mount.toolPolicy.enabledTools !== undefined || mount.toolPolicy.disabledTools !== undefined)
    if (!anyPolicy) {
      this.toolsChangeDisposer?.()
      this.toolsChangeDisposer = undefined
      this.guardDisposer?.()
      this.guardDisposer = undefined
      this.restrictDisposer?.()
      this.restrictDisposer = undefined
      return
    }

    if (this.guardDisposer === undefined && typeof tools.guard === 'function') {
      this.guardDisposer = tools.guard(exec => {
        const match = this.findLiveForToolName(exec.name)
        if (match === undefined) return undefined
        if (match.rawName === 'load_tools') {
          const blocked = blockedRequestedTools(match.live.toolPolicy, exec.arguments)
          if (blocked.length > 0) return `mcp-tool-disabled: ${blocked.join(', ')} is disabled by plugin or user MCP policy.`
          return undefined
        }
        return allowsMcpTool(match.live.toolPolicy, match.rawName) ? undefined : `mcp-tool-disabled: ${exec.name} is disabled by plugin or user MCP policy.`
      })
    }

    const scope = scopeOf(this.ctx)
    if (scope === undefined || typeof tools.restrict !== 'function') return
    const restrict = tools.restrict.bind(tools)

    const refreshRestrict = (): void => {
      const deny: string[] = []
      for (const definition of collectScopeDefinitions(tools, scope)) {
        const match = this.findLiveForToolName(definition.name)
        if (match !== undefined && !allowsMcpTool(match.live.toolPolicy, match.rawName)) deny.push(definition.name)
      }
      deny.sort()
      const previous = this.restrictDisposer
      this.restrictDisposer = deny.length === 0 ? undefined : restrict({ deny })
      previous?.()
    }

    if (this.toolsChangeDisposer === undefined && typeof this.ctx.on === 'function') {
      this.toolsChangeDisposer = this.ctx.on('tools/change', refreshRestrict)
    }
    refreshRestrict()
  }

  private findLiveForToolName(toolName: string): { live: LiveMount; rawName: string } | undefined {
    if (!toolName.startsWith('mcp__')) return undefined
    let best: { live: LiveMount; rawName: string } | undefined
    for (const live of this.live.values()) {
      const prefix = `mcp__${live.serverName}__`
      if (!toolName.startsWith(prefix)) continue
      if (best === undefined || live.serverName.length > best.live.serverName.length) {
        best = { live, rawName: toolName.slice(prefix.length) }
      }
    }
    return best
  }
}

function allowsMcpTool(policy: ToolFilterPolicy, rawName: string): boolean {
  if (rawName === 'load_tools') return true
  if (policy.enabledTools !== undefined && !policy.enabledTools.includes(rawName)) return false
  if (policy.disabledTools !== undefined && policy.disabledTools.includes(rawName)) return false
  return true
}

function blockedRequestedTools(policy: ToolFilterPolicy, args: unknown): string[] {
  if (typeof args !== 'object' || args === null || !('tools' in args)) return []
  const requested = (args as { tools?: unknown }).tools
  if (!Array.isArray(requested)) return []
  return requested.filter((name): name is string => typeof name === 'string' && !allowsMcpTool(policy, name))
}

function hasHostCredentials(ctx: Context): boolean {
  const service = optionalService(ctx, 'credentials') as { resolve?: unknown } | undefined
  return typeof service?.resolve === 'function'
}

function buildHostOAuthConfig(config: Config): { credentialKey: string; scope?: string; clientId?: string } | undefined {
  if (config.transport !== 'streamable-http') return undefined
  if (config.auth?.enabled !== true) return undefined
  if (Object.keys(config.headers).some(header => header.toLowerCase() === 'authorization')) return undefined
  return {
    credentialKey: hostMcpCredentialKey(config.serverName),
    ...(config.auth.scope === undefined ? {} : { scope: config.auth.scope }),
    ...(config.auth.clientId === undefined ? {} : { clientId: config.auth.clientId })
  }
}

function collectScopeDefinitions(tools: ToolsRuntimeLike, scope: object | undefined): Array<{ readonly name: string }> {
  const result: Array<{ readonly name: string }> = []
  try {
    if (typeof tools.getAll === 'function') {
      for (const definition of tools.getAll(scope)) result.push(definition)
    }
  } catch {
    // Some custom/PTC scopes may reject getAll; fall back to schemas + get below.
  }
  if (result.length > 0) return result
  if (typeof tools.schemas !== 'function' || typeof tools.get !== 'function') return result
  try {
    for (const schema of tools.schemas(scope)) {
      if (!schema.name.startsWith('mcp__')) continue
      const definition = tools.get(schema.name, scope)
      if (definition !== undefined) result.push(definition)
    }
  } catch {
    return []
  }
  return result
}

const MOUNT_PASS_CONCURRENCY = 4

type BoundedSlot<T, R> = { item: T; ok: true; value: R } | { item: T; ok: false; error: unknown }

async function runBounded<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<Array<BoundedSlot<T, R>>> {
  const results = new Array<BoundedSlot<T, R>>(items.length)
  let next = 0
  const lanes = Math.min(Math.max(1, limit), items.length)
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (;;) {
        const index = next
        if (index >= items.length) return
        next = index + 1
        const item = items[index] as T
        try {
          results[index] = { item, ok: true, value: await work(item) }
        } catch (error) {
          results[index] = { item, ok: false, error }
        }
      }
    })
  )
  return results
}

interface Addition {
  key: string
  entry: { suite: Suite; serverKey: string; request: McpMountRequest }
  live: LiveMount | undefined
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function collect<T>(
  slots: ReadonlyArray<BoundedSlot<T, McpMountDiagnostic | undefined>>,
  diagnostics: McpMountDiagnostic[],
  onError: (item: T, error: unknown) => McpMountDiagnostic
): void {
  for (const slot of slots) {
    if (!slot.ok) {
      diagnostics.push(onError(slot.item, slot.error))
      continue
    }
    if (slot.value !== undefined) diagnostics.push(slot.value)
  }
}

function mountKey(suiteId: string, serverKey: string): string {
  return `${suiteId}\u0000${serverKey}`
}

const RETIRE_SETTLE_BUDGET_MS = 2_500
const RETIRE_POLL_INTERVAL_MS = 10

function toolPolicyOf(config: Config): ToolFilterPolicy {
  return {
    ...(config.enabledTools === undefined ? {} : { enabledTools: [...config.enabledTools] }),
    ...(config.disabledTools === undefined ? {} : { disabledTools: [...config.disabledTools] })
  }
}

function fingerprintOf(request: McpMountRequest): string {
  const connectionConfig = { ...request.config }
  delete connectionConfig.enabledTools
  delete connectionConfig.disabledTools
  return createHash('sha256').update(JSON.stringify(connectionConfig)).digest('hex')
}
