/**
 * Runtime MCP mounts: one live self-built bridge child plugin per enabled
 * suite's mcp.json server, mounted through `ctx.plugin`.
 *
 * Mounts reconcile against the enabled-suite set: reconcile() unmounts rows
 * whose suite was disabled or removed and mounts rows that appeared. A
 * duplicate derived serverName or a load failure is contained per server — a
 * broken third-party suite must not take the host down — and reported through
 * the manager's diagnostic list.
 */
import type { Context } from '@deepseek-ai/cordis'
import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import * as mcpBridge from './bridge/bridge.js'
import { bridgeToolRegistrations } from './bridge/tool-ownership.js'
import type { ExtensionMcpTool } from '../../../../market-runtime/src/index.js'
import type { McpBackend } from '../../../../market-contracts/src/contracts/mcp.js'
import type { RuntimePolicyFilter } from '../../../../market-contracts/src/contracts/policy.js'
import type { McpSuiteOverrides } from '../../application/mcp/mcp-overrides.js'
import { toMcpMounts, type McpMountRequest } from '../../application/mcp/mcp-config.js'
import { mcpCredentialResolver } from './mcp-credentials.js'
import { SerialPassQueue, RetryScheduler, type MountPluginHandle, type PluginMountContext } from '../../../../market-runtime/src/index.js'
import { qualifiedSuiteId, suiteDataDir } from '../../../../market-catalog/src/index.js'
import { redactErrorMessage } from '../../../../market-contracts/src/redaction.js'
import { causeMessages } from '../../../../market-runtime/src/index.js'
import type { Suite } from '../../../../market-contracts/src/model/types.js'

import type { McpMountDiagnostic } from '../../../../market-contracts/src/contracts/mcp.js'

export type { McpMountDiagnostic }

/** Host compatibility has no exact registration-ownership callback and remains globally managed. */
export function supportsMcpSessionControl(backend: McpBackend): boolean {
  return backend === 'builtin'
}

interface LiveMount {
  suiteId: string
  serverKey: string
  serverName: string
  /** Fingerprint of the request config this mount was built from. */
  configFingerprint: string
  disposer: () => void | Promise<void>
}

export class McpMountRegistry {
  private readonly live = new Map<string, LiveMount>()
  private readonly names = new Map<string, string>()
  private readonly credentialRefs = new Set<string>()
  private overridesProvider: () => Promise<Map<string, McpSuiteOverrides>> = async () => new Map()
  /** Live model-facing tool names, for foreign-namespace detection before a mount. */
  private toolNamesProvider: () => string[] = () => []
  /** The active MCP mount backend ('builtin' bridge or host client compat mode). */
  private backendProvider: () => Promise<McpBackend> = async () => 'builtin'
  /** Per-workspace entry filter; an absent provider mounts everything wanted. */
  private entryFilter: (() => { allows(face: 'mcp', entryId: string): boolean }) | undefined
  /** Enterprise policy filter governing blocked suites and external stdio MCP servers. */
  private policyFilterProvider: (() => RuntimePolicyFilter | undefined) | undefined
  /** Serialize mount and unmount passes so a disable cannot race an in-flight spawn. */
  private readonly passes = new SerialPassQueue()
  /** Delayed re-attempts for mounts that are not live yet. */
  private readonly retries: RetryScheduler
  /**
   * Mount keys flagged for an explicit rebuild (re-authorize): the next
   * reconcile must tear down and remount them even when the resolved config
   * fingerprint is unchanged — dropping a grant changes no config field.
   */
  private readonly forcedRemounts = new Set<string>()
  /** Snapshot of the last reconciled suite set, replayed by retry passes. */
  private lastEnabled: Suite[] = []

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

  /**
   * Install the live model-facing tool-name provider (the host registry
   * snapshot) used to detect foreign `mcp__<serverName>__` namespaces before
   * a mount is attempted.
   */
  setToolNamesProvider(provider: () => string[]): void {
    this.toolNamesProvider = provider
  }

  /** Install the backend provider deciding which client mounts each server. */
  setBackendProvider(provider: () => Promise<McpBackend>): void {
    this.backendProvider = provider
  }

  /**
   * Install the per-workspace entry filter read at wanted-row time. A filtered
   * server simply never becomes wanted, which is the same unmount path a
   * removed suite takes; the registry stays attached and reconciles normally
   * when the filter changes.
   */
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

  /**
   * Flag one mount for an explicit rebuild on the next reconcile: used by
   * re-authorize, which deletes a grant without changing any resolved config
   * field, so a fingerprint-only reconcile would keep the live bridge (and
   * its in-memory tokens) untouched.
   */
  forceRemount(suiteId: string, serverKey: string): void {
    this.forcedRemounts.add(mountKey(suiteId, serverKey))
  }

  /**
   * Flag every live mount for a rebuild on the next reconcile: the manual
   * retry path. A bridge whose server died underneath it still matches its own
   * config fingerprint, so nothing else would ever re-verify that mount.
   */
  forceRemountAll(): void {
    for (const key of this.live.keys()) this.forcedRemounts.add(key)
  }

  /** The mount key owning one derived serverName; undefined when not mounted here. */
  serverOwner(serverName: string): { suiteId: string; serverKey: string } | undefined {
    const owner = this.names.get(serverName)
    if (owner === undefined) return undefined
    // Values are `${suiteId}\u0000${serverKey}` — suite ids may contain a
    // slash (qualified ids), so the separator is the NUL byte, not '/'.
    const separator = owner.indexOf('\u0000')
    return { suiteId: owner.slice(0, separator), serverKey: owner.slice(separator + 1) }
  }

  /** Current exact definitions, including an initializing bridge, independent of Native/PTC presentation. */
  toolOwnership(): ExtensionMcpTool[] {
    return bridgeToolRegistrations(this.ctx).flatMap(({ definition, serverName, scope }) => {
      const owner = this.serverOwner(serverName)
      return owner === undefined ? [] : [{ name: definition.name, definition, resourceId: 'mcp:plugin:' + owner.suiteId + '/' + owner.serverKey, suiteId: owner.suiteId, scope }]
    })
  }

  /** Queue one reconciliation behind any in-flight mount/unmount pass. */
  reconcile(enabledSuites: Suite[]): Promise<McpMountDiagnostic[]> {
    return this.passes.run(() => this.reconcileNow(enabledSuites))
  }

  /** Mount/unmount MCP servers to match the enabled suites exactly. */
  private async reconcileNow(enabledSuites: Suite[]): Promise<McpMountDiagnostic[]> {
    this.lastEnabled = [...enabledSuites]
    const active = enabledSuites.filter(suite => suite.activeSurfaces.mcp !== false)
    const overrides = await this.overridesProvider()
    const resolver = mcpCredentialResolver(this.ctx)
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
      const { mounts, failures, credentialRefs } = await toMcpMounts(suite, this.pluginDataRoot, suiteOverrides, resolver)
      // The references ride the same effective view the mounts are built from,
      // so the credentials panel cannot show one the mounts never use.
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
        // The per-workspace resource filter answers before the row becomes
        // wanted, so a filtered server unmounts through the ordinary pass.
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
        // One derived serverName per suite/server, whatever the dimension: the
        // host keeps an agent's registrations in that agent's own scope and lets
        // them shadow globals, so suffixing a per-session id would only fork the
        // server's identity — including its stored OAuth grant — per session.
        wanted.set(mountKey(mount.suiteId, mount.serverKey), { suite, serverKey: mount.serverKey, request: mount })
      }
    }
    // Removals run as one bounded batch, then additions as another: a server
    // is never mounted while the same pass is still tearing its own suite down,
    // and one slow handshake no longer delays the servers queued behind it.
    const removals = [...this.live].filter(([key]) => !wanted.has(key))
    for (const slot of await runBounded(removals, MOUNT_PASS_CONCURRENCY, ([key, live]) => this.unmountThenReport(key, live))) {
      if (slot.ok) diagnostics.push(slot.value)
      else diagnostics.push({ suiteId: slot.item[1].suiteId, serverKey: slot.item[1].serverKey, reason: `unmount failed: ${messageOf(slot.error)}`, code: 'unmount-failed' })
    }
    // Duplicate derived serverNames are settled here, in wanted order, before
    // any handshake starts: two sources shipping the same suite/server pair
    // derive one name, and the model only needs one copy. Settling before the
    // batch keeps the winner independent of which handshake finishes first.
    const claims = new Map<string, string>()
    const additions: Addition[] = []
    const claimants: Addition[] = []
    for (const [key, entry] of wanted) {
      const live = this.live.get(key)
      // A forced remount (re-authorize) skips the fingerprint match on
      // purpose: dropping a grant does not change the resolved config, so
      // only the explicit instruction tears the live bridge down and lets
      // the server's 401 restart the browser authorization.
      if (live !== undefined && !this.forcedRemounts.has(key) && live.configFingerprint === fingerprintOf(entry.request)) {
        // Already live: any budget left from an earlier failure is history.
        this.retries.settle(key)
        continue
      }
      this.forcedRemounts.delete(key)
      const serverName = entry.request.config.serverName
      const owner = this.serverOwner(serverName)
      // A remount owns its own name until its teardown runs, so only another
      // suite holding it counts as a duplicate here.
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
    // A skipped copy takes over the name its winner failed to claim, so a
    // broken first arrival never leaves the server unmounted for good. The
    // diagnostic below describes the final state, not the attempt order.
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
      // A deterministic skip: it drops this key's retry budget rather than
      // arming a timer. The next pass re-checks the name.
      this.retries.schedule({ key: addition.key, label: `${addition.entry.suite.id}/${addition.entry.serverKey}` })
    }
    return diagnostics.filter(diagnostic => diagnostic.reason !== 'unmounted')
  }

  /** Unmount one row and report it, whichever way the teardown ends. */
  private async unmountThenReport(key: string, live: LiveMount): Promise<McpMountDiagnostic> {
    const reason = await this.unmount(key, live)
    return {
      suiteId: live.suiteId,
      serverKey: live.serverKey,
      reason: reason ?? 'unmounted',
      ...(reason === undefined ? {} : { code: 'unmount-failed' as const })
    }
  }

  /** Mount one addition and report it, so a bounded batch never rejects. */
  private async mountThenReport({ key, entry, live }: Addition): Promise<McpMountDiagnostic | undefined> {
    // Either a fresh mount, or a remount because the resolved config moved
    // (a credential rotation rewrites the env/header/url values while the
    // suite stays enabled) — keeping the old mount would keep serving the
    // old token until disable or restart.
    if (live !== undefined) {
      const reason = await this.unmount(key, live)
      if (reason !== undefined) return { suiteId: live.suiteId, serverKey: live.serverKey, reason, code: 'unmount-failed' }
    }
    // A retry attempt runs the same mount path; only the last failure is
    // reported so a transient error does not shadow the final state.
    // The attempt is timed here because this is the only place that knows when
    // one began: a row that took ten seconds to fail asks a different question
    // than one that failed in forty milliseconds.
    const startedAt = Date.now()
    const failure = await this.mountWith(entry.request)
    const mountMs = Date.now() - startedAt
    if (failure === undefined) {
      // The mount is live, so its next failure is a new outage.
      this.retries.settle(key)
      return undefined
    }
    // Foreign and duplicate skips are deterministic, not transient:
    // retrying them just burns the attempt budget and log lines. The
    // next full reconcile re-checks them anyway, so the self-heal path
    // is intact.
    const informational = failure.code === 'foreign-mount' || failure.code === 'duplicate-mount'
    this.retries.schedule({ key, label: `${entry.suite.id}/${entry.serverKey}`, ...(informational ? {} : { reason: failure.reason }) })
    return {
      suiteId: qualifiedSuiteId(entry.suite.sourceId, entry.suite.id),
      serverKey: entry.serverKey,
      reason: failure.reason,
      code: failure.code,
      mountMs,
      ...(failure.causes === undefined || failure.causes.length === 0 ? {} : { causes: failure.causes })
    }
  }

  /** Turn an unexpected throw inside one bounded slot into a reported failure. */
  private unexpectedFailure({ key, entry, live }: Addition, error: unknown): McpMountDiagnostic {
    const suiteId = qualifiedSuiteId(entry.suite.sourceId, entry.suite.id)
    const reason = `mount failed: ${redactErrorMessage(messageOf(error))}`
    this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${reason} (${suiteId}/${entry.serverKey})`)
    this.retries.schedule({ key, label: `${entry.suite.id}/${entry.serverKey}`, reason })
    if (live === undefined && this.live.get(key) === undefined && bridgeToolRegistrations(this.ctx).every(row => row.serverName !== entry.request.config.serverName))
      this.names.delete(entry.request.config.serverName)
    return { suiteId, serverKey: entry.serverKey, reason, code: 'mount-failed', ...(causeMessages(error).length === 0 ? {} : { causes: causeMessages(error) }) }
  }

  /** Dispose every live mount after queued reconciliation passes settle. */
  async disposeAll(): Promise<void> {
    await this.passes.run(async () => {
      // Teardown failures are already logged by unmount, and disposal has no
      // caller to report them to, so the slots' outcomes are only drained.
      await runBounded([...this.live], MOUNT_PASS_CONCURRENCY, async ([key, live]) => {
        await this.unmount(key, live)
      })
    })
    this.retries.clear()
    this.credentialRefs.clear()
  }

  /** Mount one precomputed request (source config merged with overrides). */
  private async mountWith(request: McpMountRequest): Promise<Omit<McpMountDiagnostic, 'suiteId' | 'serverKey'> | undefined> {
    // §9.1: the client-managed PLUGIN_DATA directory must exist and be
    // writable before any plugin subprocess starts. Created recursively and
    // idempotently on every mount so an uninstalled-then-reinstalled suite
    // starts over with a fresh directory while an update keeps its contents.
    if (request.config.transport === 'stdio') {
      const separator = request.suiteId.indexOf('/')
      const sourceId = separator === -1 ? request.suiteId : request.suiteId.slice(0, separator)
      const suiteId = separator === -1 ? request.suiteId : request.suiteId.slice(separator + 1)
      await mkdir(suiteDataDir(this.pluginDataRoot, sourceId, suiteId), { recursive: true })
    }
    const owner = this.serverOwner(request.config.serverName)
    if (owner !== undefined) {
      // Two sources shipping the same suite/server pair derive one serverName:
      // the model only needs one copy, so later arrivals skip with an
      // informational diagnostic instead of double-registering.
      return {
        reason: `server "${request.config.serverName}" is already mounted from ${owner.suiteId} — this suite's copy is redundant and was skipped`,
        code: 'duplicate-mount'
      }
    }
    // Foreign-namespace guard: a native host MCP client (or another plugin's
    // mount) may already own this `mcp__<serverName>__` namespace. Registering
    // into it would fail loudly mid-mount; skipping here reports the conflict
    // as a clear per-server diagnostic instead, and a later reconcile mounts
    // this server if the foreign owner goes away. The matching names ride the
    // diagnostic — a leftover of this plugin's own earlier mount (registry
    // record lost without a teardown) reads as an orphan here, and a Host
    // restart clears it; a genuinely foreign owner keeps the skip sticky.
    // Only names this registry does not own count: derived serverNames contain
    // `_`, so `a__x` prefixes every tool of `a__x__y`. Two sibling mounts
    // whose handshakes overlap would otherwise each see the other's live tools
    // as a foreign client and skip, depending on which connected first.
    const prefix = `mcp__${request.config.serverName}__`
    const owned = new Set(bridgeToolRegistrations(this.ctx).map(row => row.definition.name))
    const foreign = this.toolNamesProvider().filter(name => name.startsWith(prefix) && !owned.has(name))
    if (foreign.length > 0) {
      return {
        reason: `serverName "${request.config.serverName}" is already mounted by another MCP client (native config or another plugin; matching tools: ${foreign.slice(0, 3).join(', ')}${foreign.length > 3 ? `, +${foreign.length - 3} more` : ''}) — skipped to avoid a duplicate mount; restart the Host if these tools are a leftover`,
        code: 'foreign-mount'
      }
    }
    // Backend dispatch: the built-in bridge connects stdio, Streamable HTTP
    // (with OAuth), and legacy SSE servers in-process; the host backend
    // mounts the host's own `dsh-mcp-client` for compatibility, at the cost
    // of OAuth and SSE support.
    const mountCtx = this.ctx as unknown as PluginMountContext
    if (typeof mountCtx.plugin !== 'function') {
      return { reason: 'the host context does not support dynamic plugin mounting', code: 'mount-failed' }
    }
    let pluginModule: unknown = mcpBridge
    if ((await this.backendProvider()) === 'host') {
      if (request.config.enabledTools !== undefined || request.config.disabledTools !== undefined || request.config.startupTimeoutMs !== undefined) {
        return { reason: 'native MCP tool filters and startup timeouts require the built-in backend; host compatibility mode cannot enforce them', code: 'mount-failed' }
      }
      if (request.config.transport === 'sse') {
        return {
          reason: 'the host dsh-mcp-client does not support the legacy SSE transport — switch the MCP backend back to the built-in client for this server',
          code: 'mount-failed'
        }
      }
      try {
        pluginModule = await import('@deepseek-ai/dsh-mcp-client')
      } catch {
        return {
          reason: 'the @deepseek-ai/dsh-mcp-client package is not installed in this profile — switch the MCP backend back to the built-in client',
          code: 'mount-failed'
        }
      }
    }
    let handle: MountPluginHandle | undefined
    this.names.set(request.config.serverName, mountKey(request.suiteId, request.serverKey))
    try {
      handle = mountCtx.plugin(pluginModule, request.config)
      await handle.await()
    } catch (error) {
      // The bridge mounts with failOnStartupError for suite servers, so a
      // connection or initialization failure rejects here. Drop the
      // half-mounted handle before reporting so no orphan child survives a
      // failed startup.
      if (handle !== undefined) {
        try {
          await handle.dispose()
        } catch {
          // Ignore teardown errors: the startup failure is the real signal.
        }
      }
      // Keep the reservation if rollback left an owned definition live.
      if (!bridgeToolRegistrations(this.ctx).some(entry => entry.serverName === request.config.serverName)) this.names.delete(request.config.serverName)
      return { reason: `mount failed: ${redactErrorMessage(error instanceof Error ? error.message : String(error))}`, code: 'mount-failed', causes: causeMessages(error) }
    }
    this.live.set(mountKey(request.suiteId, request.serverKey), {
      suiteId: request.suiteId,
      serverKey: request.serverKey,
      serverName: request.config.serverName,
      configFingerprint: fingerprintOf(request),
      disposer: () => handle.dispose()
    })
    this.names.set(request.config.serverName, `${request.suiteId}\u0000${request.serverKey}`)
    return undefined
  }

  private async unmount(key: string, live: LiveMount): Promise<string | undefined> {
    try {
      await live.disposer()
      this.live.delete(key)
      this.names.delete(live.serverName)
      return undefined
    } catch (error) {
      const reason = `unmount failed: ${redactErrorMessage(error instanceof Error ? error.message : String(error))}`
      this.ctx.logger?.warn(`[dsh-agent-plugins-market] ${reason} (${live.suiteId}/${live.serverKey})`)
      return reason
    }
  }
}

/**
 * Mounts and unmounts one pass may run at the same time.
 *
 * A pass pays one handshake or one teardown per server, so running them one
 * after another made the switch cost the sum of every server's latency. The
 * cap keeps a profile with many suites from opening every child and every
 * remote connection at once, which would trade one kind of stall for another.
 */
const MOUNT_PASS_CONCURRENCY = 4

/** One bounded-work outcome, carrying its item so the caller can report it. */
type BoundedSlot<T, R> = { item: T; ok: true; value: R } | { item: T; ok: false; error: unknown }

/**
 * Run `work` over `items` with at most `limit` calls in flight, total in one
 * item's outcome.
 *
 * A batch that rejects as soon as one lane fails would release the pass queue
 * while its siblings keep mounting, which is the stale mount this registry
 * exists to prevent. Every item therefore ends in an `ok` or a failed slot, the
 * batch always resolves, and the caller decides what a failed slot reports.
 * Results keep input order, so diagnostics read the same on every pass however
 * the servers interleave.
 * @param items - the work items, already filtered by the caller.
 * @param limit - how many calls may be in flight at once.
 * @param work - one item's work.
 * @returns one slot per item, in input order, never rejected.
 */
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

/** One mount the pass still has to perform, and the live row it replaces. */
interface Addition {
  key: string
  entry: { suite: Suite; serverKey: string; request: McpMountRequest }
  live: LiveMount | undefined
}

/** The message of a thrown value, for a diagnostic that must stay a string. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Append one batch's diagnostics, turning a failed slot into a reported failure.
 *
 * A successful slot whose work returns `undefined` mounted cleanly and has
 * nothing to report.
 * @param slots - one bounded batch's outcomes.
 * @param diagnostics - the pass's list, appended in input order.
 * @param onError - the diagnostic a slot that threw becomes.
 */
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

/**
 * Stable fingerprint of one resolved mount request: any change to the
 * transport, url, headers, env, args, or auth shape produces a different
 * fingerprint and forces a remount on the next reconcile pass.
 */
function fingerprintOf(request: McpMountRequest): string {
  return createHash('sha256').update(JSON.stringify(request.config)).digest('hex')
}
