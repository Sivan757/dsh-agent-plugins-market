/**
 * The shared mutable core of one catalog: the persisted state, the serialized
 * mutation queue, the revision and scan generations, and the change pipeline
 * every mutation funnels through.
 *
 * The collaborators receive this object instead of reaching into each other,
 * so the invariants they share — one queue, one generation counter, one
 * notification path — have a single owner.
 */
import { join } from 'node:path'
import { MARKET_SETTINGS_DEFAULTS } from '../../../market-contracts/src/contracts/settings.js'
import type { GitOptions } from '../scanning/git.js'
import { STATE_FILE_NAME } from '../scanning/paths.js'
import { settlesWithin } from './deadline.js'
import { EMPTY_STATE, loadState, saveState } from './state/state-store.js'
import { effectiveSurfaces, type DiscoveredSuite, type InstalledEntry, type Suite, type SuiteDimension, type SuiteState } from '../../../market-contracts/src/model/types.js'
import type { CatalogPortsOverride } from '../../../market-contracts/src/ports/ports.js'
import { LOCAL_SOURCE_TTL_MS, SnapshotCache, type SnapshotHost } from './snapshot-cache.js'

/**
 * Git network tuning, plumbed from the host config to every remote-touching
 * invocation (proxy, `insteadOf` mirrors, timeout, retry). `fallbackTarball`
 * additionally lets a failed GitHub clone fall back to a codeload tarball
 * download through the archive pipeline.
 */
export interface CatalogGitOptions extends GitOptions {
  /** Retry a failed GitHub clone as a codeload tarball download; default false. */
  fallbackTarball?: boolean
  /** Allow plain-http archive downloads (intranet mirrors); default false. */
  allowHttpArchives?: boolean
}

/** Dependencies and host callback used by the catalog application module. */
export interface CatalogOptions {
  userRoot: string
  dataRoot: string
  /** Shared Agent layout root holding the user's hand-authored resources and service declarations. */
  agentsRoot: string
  onChanged: () => void | Promise<void>
  /** Git/archive acquisition tuning. */
  git?: CatalogGitOptions
  /** Host seams; unwired members fall back to the defaults in `ports.ts`. */
  ports?: CatalogPortsOverride
  /**
   * Freshness window for cached project-dimension snapshots. The project
   * catalog sits on the skill-list hot path (every provider `list()` call),
   * and its inputs — the project's own files — change only through editor
   * saves; a short window keeps listing cheap without going stale. Defaults
   * to 5 seconds; 0 disables caching.
   */
  projectSnapshotTtlMs?: number
  /**
   * Freshness window for the cached user-dimension snapshot (defaults to the
   * scan-cache TTL). It bounds how long out-of-band edits to local sources
   * stay invisible; 0 disables snapshot caching. Tests pass a small value so
   * staleness regressions need no real sleeps.
   */
  userSnapshotTtlMs?: number
  /**
   * How long a switch request waits for the change pipeline it scheduled,
   * already resolved by the composition root through `resolveSwitchSettleMs`.
   * Omitted keeps the built-in default.
   */
  switchSettleMs?: number
  /**
   * Clock seam for every TTL and window the snapshot cache keeps. Defaults to
   * `Date.now`; a test injects a hand-driven clock so freshness, the scan
   * cache, and the keep-warm window are asserted instead of waited for.
   */
  now?: () => number
}

/** Key of one install entry in the persisted `installed` record. */
export function installKey(sourceId: string, suiteId: string): string {
  return `${sourceId}/${suiteId}`
}

/**
 * How long an explicit caller waits for the derived refresh before answering
 * anyway. The refresh keeps running; only the wait ends.
 */
export const DERIVED_REFRESH_WAIT_MS = 10_000

export class CatalogContext implements SnapshotHost {
  private currentState: SuiteState = EMPTY_STATE
  private mutationQueue: Promise<unknown> = Promise.resolve()
  private currentRevision = 0
  private currentScanGeneration = 0
  /**
   * The project-layout switch in effect. The host settings document owns the
   * value and pushes it here on registration and on every change; the initial
   * value is the contract's declared default, which is what the catalog would
   * read from the document before the settings service resolves.
   */
  private scanProjectLayoutsEnabled: boolean = MARKET_SETTINGS_DEFAULTS.scanProjectLayouts
  /** The derived refresh in flight, shared by every change that lands while it runs. */
  private refreshPass: Promise<void> | undefined
  /** Whether a change landed after the running pass started; it earns one more pass. */
  private refreshQueued = false
  /** Dynamic intranet HTTP archive allowance pushed by an active enterprise policy. */
  private policyAllowHttpArchives = false

  readonly statePath: string
  readonly userRoot: string
  readonly dataRoot: string
  readonly agentsRoot: string
  readonly git: CatalogGitOptions
  /** Discovery scans and dimension snapshots derived from {@link state}. */
  readonly snapshots: SnapshotCache
  /** The clock every TTL and window in this context is measured against. */
  readonly now: () => number
  private readonly onChanged: () => void | Promise<void>

  constructor(options: CatalogOptions) {
    this.statePath = join(options.userRoot, STATE_FILE_NAME)
    this.userRoot = options.userRoot
    this.dataRoot = options.dataRoot
    this.agentsRoot = options.agentsRoot
    this.git = options.git ?? {}
    this.onChanged = options.onChanged
    this.now = options.now ?? Date.now
    this.snapshots = new SnapshotCache(
      this,
      {
        user: options.userSnapshotTtlMs ?? LOCAL_SOURCE_TTL_MS,
        project: options.projectSnapshotTtlMs ?? 5_000
      },
      this.now
    )
  }

  get state(): SuiteState {
    return this.currentState
  }

  /** Bumped by every mutation: a snapshot built at an older revision is never published. */
  get revision(): number {
    return this.currentRevision
  }

  /** Bumped by every content-changing mutation: a scan started earlier never repopulates its cache. */
  get scanGeneration(): number {
    return this.currentScanGeneration
  }

  /** Whether native project layouts (`.claude/`, `.agents/`) take part in discovery. */
  get scanProjectLayouts(): boolean {
    return this.scanProjectLayoutsEnabled
  }

  /** Whether plain-http archive downloads are permitted (host config or enterprise policy). */
  get allowHttpArchives(): boolean {
    return this.git.allowHttpArchives === true || this.policyAllowHttpArchives
  }

  /** Apply the active enterprise policy's `allowHttpArchives` setting. */
  setPolicyAllowHttpArchives(allow: boolean): void {
    this.policyAllowHttpArchives = allow
  }

  /** One install entry, or undefined when the suite is not installed. */
  installed(sourceId: string, suiteId: string): InstalledEntry | undefined {
    return this.currentState.installed[installKey(sourceId, suiteId)]
  }

  /** Load persisted user state once at plugin activation. */
  async load(): Promise<void> {
    this.currentState = await loadState(this.statePath)
    this.invalidateSnapshot(false)
  }

  /** Replace the persisted state and write it out. */
  async commit(next: SuiteState): Promise<void> {
    this.currentState = next
    await saveState(this.statePath, next)
  }

  /** Apply the host's project-layout switch and invalidate every project snapshot. */
  async setScanProjectLayouts(enabled: boolean): Promise<void> {
    if (this.scanProjectLayoutsEnabled === enabled) return
    this.scanProjectLayoutsEnabled = enabled
    await this.notifyChanged()
  }

  /**
   * Apply the install state to freshly discovered suites: enablement, the
   * effective surface toggles, and the lock/install timestamps the market
   * cards report.
   */
  project(discovered: readonly DiscoveredSuite[], state: SuiteState, dimension: SuiteDimension): Suite[] {
    return discovered.map(suite => {
      const installed = state.installed[installKey(suite.sourceId, suite.id)]
      // Native project layouts (`.claude/`, `.agents/`) are the repository's
      // own files read in place: they carry no install state and stay enabled.
      const enabled = suite.manifest.layout === 'project-native' || installed?.enabled === true
      return {
        ...suite,
        enabled,
        activeSurfaces: {
          ...effectiveSurfaces(installed?.surfaces),
          ...(suite.manifest.layout === 'project-native' ? suite.activeSurfaces : {}),
          ...(dimension === 'project' ? { lsp: false } : {})
        },
        ...(installed?.lockCommit === undefined ? {} : { lockCommit: installed.lockCommit }),
        ...(installed?.installedAt === undefined ? {} : { installedAt: installed.installedAt })
      }
    })
  }

  /**
   * Publish policy changes and schedule the change pipeline. Content mutations
   * use changeSources separately; state changes reuse the source indexes.
   *
   * The invalidation is synchronous and the refresh is coalesced in the
   * background: resolving here means the state is durable, never that every
   * mount has finished. Callers that must observe the refreshed surfaces await
   * {@link refreshSettled}, whose wait is bounded so one stuck mount cannot
   * hold a request — or the next mutation behind it — open.
   */
  async notifyChanged(): Promise<void> {
    this.invalidateSnapshot(true)
    this.scheduleRefresh()
  }

  /**
   * Resolve once the queued derived refresh finishes, `false` when the deadline
   * elapses first. The refresh itself is never cancelled.
   */
  async refreshSettled(deadlineMs = DERIVED_REFRESH_WAIT_MS): Promise<boolean> {
    const pass = this.refreshPass
    return pass === undefined ? true : settlesWithin(pass, deadlineMs)
  }

  /** Queue one derived refresh; a pass already in flight absorbs it. */
  private scheduleRefresh(): void {
    this.refreshQueued = true
    this.refreshPass ??= (async () => {
      try {
        while (this.refreshQueued) {
          this.refreshQueued = false
          try {
            await this.onChanged()
          } catch {
            // The pipeline owner reports its own stage failures. A rejected
            // pass must not wedge the queue for every later change.
          }
        }
      } finally {
        this.refreshPass = undefined
      }
    })()
  }

  /** Drop every cached dimension snapshot; `increment` advances the revision. */
  invalidateSnapshot(increment: boolean): void {
    if (increment) this.currentRevision++
    this.snapshots.invalidateSnapshots()
  }

  /** Invalidate before content changes and publish the index before releasing readers. */
  async changeSources<T>(sourceIds: readonly string[], action: () => Promise<T>): Promise<T> {
    this.currentScanGeneration++
    return this.snapshots.changeSources(sourceIds, action)
  }

  /** Serialize one mutation behind every mutation queued before it. */
  enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.mutationQueue.then(operation, operation)
    this.mutationQueue = result.catch(() => {})
    return result
  }
}
