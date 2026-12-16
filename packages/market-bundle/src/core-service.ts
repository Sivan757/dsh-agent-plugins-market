/**
 * Shared Cordis service (`marketCore`) published by the root entry and
 * injected by the independent component entries under `./components/*`.
 *
 * Separating the core catalog/runtime lifecycle from optional capabilities
 * lets each feature row (`presets`, `agent-roles`, `translation`, `assistant`,
 * `auto-update`, `feedback`) start, stop, and hot-reload independently inside
 * DSH Plugin Manager without leaving stale hooks or broken UI controls behind.
 *
 * @module market-bundle/core-service
 */
import type { Context } from '@deepseek-ai/cordis'
import type { MarketCapabilities } from '../../market-contracts/src/contracts/settings.js'
import type { RuntimePolicyFilter } from '../../market-contracts/src/contracts/policy.js'
import type { TranslationProvider } from '../../market-contracts/src/contracts/translation.js'
import type { ExtensionSelection } from '../../market-contracts/src/contracts/extension-presets.js'
import type {
  ExtensionPresetStore,
  ExtensionSuiteCandidate,
  HostTranslate,
  InventoryRetryPolicy,
  MenuRowRegistration,
  RuntimeReconciler,
  SurfaceToggleService,
  createPanelResources,
  createUserPanelStores,
  projectAgentRoles
} from '../../market-runtime/src/index.js'
import type { Catalog } from './application/catalog.js'
import type { DiagnosticSnapshot } from './platform/diagnostics.js'
import type { SuiteRouteSessionResolver } from './routes.js'
import type { PromptLayerPorts } from './session-extension.js'

/** Handle registered by `market-presets` while its Cordis fiber is active. */
export interface MarketPresetsHandle {
  invalidate(invalidateDefaultSkills: () => void): void
  refresh(): Promise<void> | undefined
  commandRegistrations(): readonly MenuRowRegistration[]
  roles(parent?: unknown): Promise<{ entries: Awaited<ReturnType<typeof projectAgentRoles>>; complete: boolean }>
  rolePresets():
    | {
        resolvePreset(workspace: string, selector: string): Promise<ExtensionSelection>
        reserveChildSelection(childId: string, selection: ExtensionSelection): () => void
      }
    | undefined
  session(): SuiteRouteSessionResolver | undefined
}

/** Translation chain attached by `market-translation` while its Cordis fiber is active. */
export interface MarketTranslationRegistration {
  providers: readonly TranslationProvider[]
  identity: string
}

/** Toggleable capability flags controlled by sibling component fibers. */
export type MarketCapabilityKey = keyof MarketCapabilities

/** Cordis service published under `marketCore`. */
export interface MarketCoreService {
  readonly userRoot: string
  readonly dataRoot: string
  readonly agentsRoot: string
  readonly inventoryRetry: InventoryRetryPolicy
  readonly hostLocale: { t: HostTranslate }
  readonly catalog: Catalog
  readonly panels: ReturnType<typeof createUserPanelStores>
  readonly resources: ReturnType<typeof createPanelResources>
  readonly runtime: RuntimeReconciler
  readonly presetStore: ExtensionPresetStore
  readonly surfaceToggles: SurfaceToggleService
  readonly policyFilter: () => RuntimePolicyFilter | undefined
  readonly promptLayer: () => PromptLayerPorts
  readUserDeclarations(): Promise<ExtensionSuiteCandidate[]>
  onChanged(): Promise<void>
  capabilities(): MarketCapabilities
  collectDiagnostics(): Promise<DiagnosticSnapshot | undefined>
  presets(): MarketPresetsHandle | undefined
  /** Claim session-scoped contributor ownership while `market-presets` is active. */
  registerPresets(handle: MarketPresetsHandle): () => void
  /** Attach the active translation chain while `market-translation` is active. */
  registerTranslation(registration: MarketTranslationRegistration): () => void
  /** Mark a capability flag enabled for as long as its owning component fiber runs. */
  registerCapability(key: MarketCapabilityKey): () => void
}

/**
 * Resolve the shared `marketCore` service from a component Cordis context.
 * @throws when invoked before `marketCore` is provided.
 */
export function marketCoreOf(ctx: Context): MarketCoreService {
  const core = ctx.get('marketCore') as MarketCoreService | undefined
  if (core === undefined) throw new Error('dsh-agent-plugins-market core service is unavailable')
  return core
}
