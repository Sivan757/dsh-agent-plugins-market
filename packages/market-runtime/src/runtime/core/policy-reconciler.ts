/**
 * Background and on-demand enterprise policy reconciler.
 *
 * Drives periodic policy sync through the fiber's `repeat` timer seat (`timer-seat.ts`),
 * ensures managed sources exist and are refreshed, installs/enables required extensions
 * (restoring enforced surfaces), disables blocked extensions, and projects managed presets
 * into `ExtensionPresetStore` without touching user-created presets.
 */
import type { Context } from '@deepseek-ai/cordis'
import { repeat } from './timer-seat.js'
import type { CatalogSnapshot } from '../../../../market-catalog/src/index.js'
import type { SuiteSurfaceKey } from '../../../../market-contracts/src/model/types.js'
import {
  createPolicyEvaluator,
  DEFAULT_POLICY_SYNC_INTERVAL_MINUTES,
  MAX_POLICY_SYNC_INTERVAL_MINUTES,
  MIN_POLICY_SYNC_INTERVAL_MINUTES,
  type EnterprisePolicyDocument,
  type EnterprisePolicyPreset,
  type EnterprisePolicySource
} from '../../../../market-contracts/src/contracts/policy.js'

export interface PolicyReconcileTarget {
  syncPolicy(): Promise<EnterprisePolicyDocument | undefined>
  currentPolicy(): EnterprisePolicyDocument | undefined
  onPolicyApplied?(policy: EnterprisePolicyDocument | undefined): void
  ensureManagedSource(source: EnterprisePolicySource): Promise<void>
  readUserCatalog(): Promise<CatalogSnapshot>
  installedKeys(): readonly string[]
  installedEntry(sourceId: string, suiteId: string): { enabled: boolean; surfaces?: Partial<Record<SuiteSurfaceKey, boolean>> } | undefined
  install(sourceId: string, suiteId: string): Promise<void>
  setEnabled(sourceId: string, suiteId: string, enabled: boolean): Promise<void>
  setSurface(sourceId: string, suiteId: string, surface: SuiteSurfaceKey, enabled: boolean): Promise<void>
  upsertManagedPresets(presets: readonly EnterprisePolicyPreset[]): Promise<void>
}

export interface PolicyReconcileReport {
  active: boolean
  revision?: string
  errors: string[]
}

function clampMinutes(minutes: number | undefined): number {
  const raw = minutes ?? DEFAULT_POLICY_SYNC_INTERVAL_MINUTES
  return Math.min(MAX_POLICY_SYNC_INTERVAL_MINUTES, Math.max(MIN_POLICY_SYNC_INTERVAL_MINUTES, Math.round(raw)))
}

export class PolicyReconciler {
  private stop: (() => void) | undefined
  private intervalMinutes: number | undefined
  private pass: Promise<PolicyReconcileReport> | undefined
  private disposed = false

  constructor(
    private readonly ctx: Context,
    private readonly target: PolicyReconcileTarget
  ) {}

  /** Arm periodic policy sync using the fiber's `repeat` timer seat. */
  start(intervalMinutes?: number): void {
    if (this.disposed) return
    const nextMinutes = clampMinutes(intervalMinutes)
    if (this.stop !== undefined && this.intervalMinutes === nextMinutes) return
    this.stop?.()
    this.intervalMinutes = nextMinutes
    this.stop = repeat(
      this.ctx,
      () => {
        void this.syncNow().catch(() => {})
      },
      nextMinutes * 60_000
    )
  }

  /** Sync policy from remote/local sources and reconcile catalog & presets immediately. */
  syncNow(): Promise<PolicyReconcileReport> {
    return this.runCoalesced(true)
  }

  /** Apply the currently loaded policy without triggering a remote network fetch. */
  reconcileLoaded(): Promise<PolicyReconcileReport> {
    return this.runCoalesced(false)
  }

  /** Stop the periodic timer synchronously and await any in-flight reconciliation pass. */
  async dispose(): Promise<void> {
    this.disposed = true
    this.stop?.()
    this.stop = undefined
    if (this.pass !== undefined) await this.pass.catch(() => {})
  }

  private runCoalesced(fetchRemote: boolean): Promise<PolicyReconcileReport> {
    if (this.disposed) return Promise.resolve({ active: false, errors: [] })
    const run = async (): Promise<PolicyReconcileReport> => {
      if (this.pass !== undefined) await this.pass.catch(() => {})
      if (this.disposed) return { active: false, errors: [] }
      return this.reconcilePass(fetchRemote)
    }
    const next = run()
    this.pass = next
    void next.finally(() => {
      if (this.pass === next) this.pass = undefined
    })
    return next
  }

  private async reconcilePass(fetchRemote: boolean): Promise<PolicyReconcileReport> {
    const errors: string[] = []
    let policy: EnterprisePolicyDocument | undefined
    try {
      policy = fetchRemote ? await this.target.syncPolicy() : this.target.currentPolicy()
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
      policy = this.target.currentPolicy()
    }

    this.target.onPolicyApplied?.(policy)
    if (this.stop !== undefined && policy !== undefined) {
      this.start(policy.syncIntervalMinutes)
    }

    if (policy === undefined) {
      try {
        await this.target.upsertManagedPresets([])
      } catch (error) {
        errors.push(`managed presets cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
      }
      return { active: false, errors }
    }

    const evaluator = createPolicyEvaluator(policy)

    for (const source of policy.managedSources) {
      if (this.disposed) break
      try {
        await this.target.ensureManagedSource(source)
      } catch (error) {
        const msg = `managed source "${source.id}" failed: ${error instanceof Error ? error.message : String(error)}`
        errors.push(msg)
        this.ctx.logger?.warn?.(`[dsh-agent-plugins-market] ${msg}`)
      }
    }

    let snapshot: CatalogSnapshot | undefined
    if (!this.disposed) {
      try {
        snapshot = await this.target.readUserCatalog()
      } catch (error) {
        errors.push(`catalog scan failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    for (const req of policy.extensions.required) {
      if (this.disposed) break
      if (evaluator.blockedReason(req.sourceId, req.pluginId) !== undefined) continue
      const availableInSnapshot = snapshot?.suites.some(suite => suite.sourceId === req.sourceId && suite.id === req.pluginId) ?? false
      let entry = this.target.installedEntry(req.sourceId, req.pluginId)
      if (entry === undefined && availableInSnapshot) {
        try {
          await this.target.install(req.sourceId, req.pluginId)
          entry = this.target.installedEntry(req.sourceId, req.pluginId)
        } catch (error) {
          const msg = `required extension "${req.sourceId}/${req.pluginId}" install failed: ${error instanceof Error ? error.message : String(error)}`
          errors.push(msg)
          this.ctx.logger?.warn?.(`[dsh-agent-plugins-market] ${msg}`)
          continue
        }
      }
      if (entry !== undefined) {
        if (!entry.enabled) {
          try {
            await this.target.setEnabled(req.sourceId, req.pluginId, true)
          } catch (error) {
            errors.push(`required extension "${req.sourceId}/${req.pluginId}" enable failed: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        for (const surface of req.enforcedSurfaces ?? []) {
          if (entry.surfaces?.[surface] === false) {
            try {
              await this.target.setSurface(req.sourceId, req.pluginId, surface, true)
            } catch (error) {
              errors.push(`enforced surface "${surface}" on "${req.sourceId}/${req.pluginId}" restore failed: ${error instanceof Error ? error.message : String(error)}`)
            }
          }
        }
      }
    }

    for (const key of this.target.installedKeys()) {
      if (this.disposed) break
      const slash = key.indexOf('/')
      if (slash <= 0) continue
      const sourceId = key.slice(0, slash)
      const suiteId = key.slice(slash + 1)
      if (evaluator.blockedReason(sourceId, suiteId) !== undefined && this.target.installedEntry(sourceId, suiteId)?.enabled === true) {
        try {
          await this.target.setEnabled(sourceId, suiteId, false)
        } catch (error) {
          errors.push(`blocked extension "${key}" disable failed: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }

    if (!this.disposed) {
      try {
        await this.target.upsertManagedPresets(policy.managedPresets ?? [])
      } catch (error) {
        const msg = `managed presets sync failed: ${error instanceof Error ? error.message : String(error)}`
        errors.push(msg)
        this.ctx.logger?.warn?.(`[dsh-agent-plugins-market] ${msg}`)
      }
    }

    return { active: true, revision: policy.revision, errors }
  }
}
