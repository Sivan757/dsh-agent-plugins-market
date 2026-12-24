/**
 * dsh-agent-plugins-market host entry: the Agent Plugins Market core.
 *
 * Function plugin (named exports, no default export). It owns the shared
 * catalog, runtime reconciler (MCP/LSP/global commands & hooks), user panel
 * stores, workspace policy/layout routes, and publishes the `marketCore` Cordis
 * service consumed by the optional component entries under `./components/*`.
 *
 * Requires `ctx.skills` and `ctx.commands`.
 */
import { readInstructions, INSTRUCTION_LIMITS } from './application/instructions.js'
import type { PromptLayerPorts } from './session-extension.js'
import { type Context, type Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cosmokit'
import type { McpProbeResult } from '@deepseek-ai/dsh-mcp-client'
import type { McpManagedServerStatus, McpManagedServerView } from '@deepseek-ai/dsh-mcp-manager/types'
import type { SkillProviderControl } from '@deepseek-ai/dsh-skill'
import z from '@deepseek-ai/schemastery'
import { MarketSettingsFields } from './platform/settings-schema.js'
import type { DownloadRegionSetting, MarketCapabilities } from '../../market-contracts/src/contracts/settings.js'
import type { TranslationProvider } from '../../market-contracts/src/contracts/translation.js'
import { Catalog } from './application/catalog.js'
import type { CatalogPortsOverride } from '../../market-contracts/src/ports/ports.js'
import { migratePluginStorage, PolicyLoader, resolveAgentsRoot, resolveDataRoot, resolveSwitchSettleMs, resolveUserRoot, settlesWithin } from '../../market-catalog/src/index.js'
import {
  bindHostLocale,
  collectMenuRowIdentities,
  createPanelResources,
  createUserPanelStores,
  ExtensionPresetStore,
  inspectToolRegistry,
  isDirectCustomizationSuite,
  loadUserHooksSuite,
  LOCALE_SETTINGS_ENTRY,
  mountManagedInstructionsSection,
  mountMcpHealthNotices,
  mountMcpHealthSection,
  mountOutputStyleSection,
  OutputStyleService,
  PolicyReconciler,
  readExtensionSuiteDeclarations,
  readHostLocalePreference,
  readLocalePreference,
  ReconcileScheduler,
  resolveInventoryRetry,
  ResourceFilterService,
  RuntimeReconciler,
  setHostLocaleSource,
  shellSeamOf,
  SuiteSkillProvider,
  SurfaceToggleService,
  TabLayoutService,
  toolsServiceOf,
  ToggledSkillProvider,
  UserPanelSkillProvider,
  type ExtensionSuiteCandidate,
  type HostTranslate,
  type LocaleSettingsSource
} from '../../market-runtime/src/index.js'
import { MarketSettingsNamespace } from './platform/settings-namespace.js'
import { ALL_SURFACES_ON } from '../../market-contracts/src/contracts/surface-toggles.js'
import {
  McpHealthMonitor,
  deleteMcpAuthGrant,
  forgetMcpConnection,
  hostStatusToConnectionObservation,
  loadUserMcpSuite,
  mcpConnectionSnapshot,
  observeMcpConnections,
  recordMcpConnection,
  toHostMcpSnapshot
} from '../../market-mcp/src/index.js'
import { createPolicyEvaluator, type PolicyEvaluator } from '../../market-contracts/src/index.js'
import { mountSuiteRoutes, type SuiteRouteSessionResolver } from './routes.js'
import { mountResourceRoutes } from './routes-resources.js'
import { mountTabLayoutRoutes } from './routes-tab-layout.js'
import { mountInstructionRoutes } from './routes-instructions.js'
import { mountOutputStyleRoutes } from './routes-output-styles.js'
import { mountUserHooksRoutes } from './routes-user-hooks.js'
import { createOutputStyleSuitePort } from './application/output-styles-suites.js'
import { loadDisabledLspServers, loadLspServers } from '../../market-lsp/src/index.js'
import type { SourceRef } from '../../market-contracts/src/model/types.js'
import { presetSourceRef } from '../../market-contracts/src/model/preset-source.js'
import { createRuntimeMounts } from './runtime-adapters.js'
import type { MarketCapabilityKey, MarketCoreService, MarketPresetsHandle, MarketTranslationRegistration } from './core-service.js'

export const name = 'dsh-agent-plugins-market'
export const inject = ['skills', 'commands']

/** Host configuration; the two core market settings arrive as volatile references the host updates in place. */
export interface Config {
  /** User-dimension suite root; defaults to `~/.dsh/agent-plugins` (`$DSH_HOME/agent-plugins`). */
  userRoot?: string
  /** Legacy mutable data root to migrate; writes always use the canonical root/data. */
  dataRoot?: string
  /** Initial repository sources, merged into the persisted state on first load. */
  sources?: SourceRef[]
  /**
   * Git/archive acquisition tuning: `proxy` (http/https proxy URL),
   * `insteadOf` URL-prefix rewrites (mirror acceleration), `timeoutMs` per
   * git invocation, `cloneRetry` (default true), `fallbackTarball` (retry a
   * failed GitHub clone as a codeload tarball download; default false), and
   * `allowHttpArchives` (permit plain-http archive URLs; default false).
   */
  git?: {
    proxy?: string
    insteadOf?: Record<string, string>
    timeoutMs?: number
    cloneRetry?: boolean
    fallbackTarball?: boolean
    allowHttpArchives?: boolean
  }
  /**
   * How long a switch request waits for the mount pass it scheduled, in
   * milliseconds. Defaults to `SWITCH_SETTLE_MS`. `0` answers as soon as the
   * choice is stored and never waits for a mount, which trades the post-switch
   * status read being immediately accurate for never waiting on a slow server.
   */
  switchSettleMs?: number
  /**
   * How often one session's extension inventory is re-read after a failed or
   * postponed catalog read, in milliseconds. `baseMs` is the first delay and
   * `maxMs` is the ceiling the doubling delay settles at. The retry never stops
   * while the session is denied, because a schedule that gave up would turn a
   * transient failure into a permanent denial. Defaults: 200 and 60000.
   */
  inventoryRetry?: { baseMs?: number; maxMs?: number }
  /** Project-layout discovery switch; updated live through the host settings service. */
  scanProjectLayouts: Volatile<boolean | undefined>
  /** Download region choice; updated live through the host settings service. */
  downloadRegion: Volatile<DownloadRegionSetting | undefined>
}

/**
 * Schemastery projection the host loader reads: the two volatile fields become
 * the `dsh-agent-plugins-market` settings namespace (the Plugins panel's
 * configuration page reads it), while the startup fields stay plain.
 */
export const Config = z.object({
  userRoot: z.union([z.string(), z.const(undefined)]),
  dataRoot: z.union([z.string(), z.const(undefined)]),
  sources: z.any(),
  git: z.object({
    proxy: z.string(),
    insteadOf: z.dict(z.string(), z.any()),
    timeoutMs: z.natural(),
    cloneRetry: z.boolean(),
    fallbackTarball: z.boolean(),
    allowHttpArchives: z.boolean()
  }),
  switchSettleMs: z.union([z.natural(), z.const(undefined)]),
  inventoryRetry: z.union([
    z.object({
      baseMs: z.union([z.natural(), z.const(undefined)]),
      maxMs: z.union([z.natural(), z.const(undefined)])
    }),
    z.const(undefined)
  ]),
  scanProjectLayouts: MarketSettingsFields.scanProjectLayouts.volatile(),
  downloadRegion: MarketSettingsFields.downloadRegion.volatile()
})

const undefinedRef = { get: () => undefined as never }

export async function apply(
  ctx: Context,
  config: Config = {
    scanProjectLayouts: undefinedRef,
    downloadRegion: undefinedRef
  }
): Promise<void> {
  // Declare the `marketCore` service slot synchronously before the first await
  // so Cordis registers the provision on this fiber before async initialization.
  ctx.provide('marketCore')
  ctx.effect(
    () => () => {
      ctx.set('marketCore', undefined)
    },
    'dsh-agent-plugins-market: marketCore reset'
  )

  const userRoot = resolveUserRoot(config.userRoot)
  const dataRoot = resolveDataRoot(config.dataRoot, userRoot)
  // One explicit resolve step, so a malformed budget fails here rather than
  // turning into an accidental endless wait at the first switch.
  const switchSettleMs = resolveSwitchSettleMs(config.switchSettleMs)
  // The same rule as the switch budget: a deployment-varying schedule is a
  // resolved configuration value, so a bad one fails at load.
  const inventoryRetry = resolveInventoryRetry({
    ...(config.inventoryRetry?.baseMs == null ? {} : { baseMs: config.inventoryRetry.baseMs }),
    ...(config.inventoryRetry?.maxMs == null ? {} : { maxMs: config.inventoryRetry.maxMs })
  })
  // The instruction page reads and rewrites the same AGENTS.md chain the host
  // injects. Its two byte caps are the host's own shipped values, reported
  // rather than configured: see INSTRUCTION_LIMITS.
  const instructionLimits = INSTRUCTION_LIMITS
  const agentsRoot = resolveAgentsRoot()
  const migration = await migratePluginStorage(config)
  if (migration.conflicts.length > 0) throw new Error(`Plugin storage migration conflicts (original files retained): ${migration.conflicts.join(', ')}`)

  let userPanelControl: SkillProviderControl | undefined
  let globalSkillControl: SkillProviderControl | undefined
  let globalSuiteSkillsDispose: (() => void) | undefined

  const capabilityFlags: MarketCapabilities = {
    presets: false,
    agentRoles: false,
    translation: false,
    assistant: false,
    autoUpdate: false
  }
  const capabilityTokens: Partial<Record<MarketCapabilityKey, symbol>> = {}
  let presetsHandle: MarketPresetsHandle | undefined
  let activeTranslation: MarketTranslationRegistration | undefined
  let translationProviders: readonly TranslationProvider[] = []
  let translationIdentity = 'none'

  // Host runtime copy resolves from the harness `locale.preference` setting.
  const hostLocale: { t: HostTranslate } = { t: bindHostLocale(undefined) }
  let localePreference = 'zh'
  const refreshHostLocale = (): void => {
    const preference = readLocalePreference()
    hostLocale.t = bindHostLocale(preference)
    localePreference = preference ?? 'zh'
    userPanelControl?.invalidate()
    globalSkillControl?.invalidate()
  }
  ctx.effect(() => setHostLocaleSource(() => readHostLocalePreference(ctx.get('settings') as LocaleSettingsSource | undefined)), 'dsh-agent-plugins-market: host locale source')
  refreshHostLocale()
  ctx.inject(['settings'], () => {
    refreshHostLocale()
  })
  ctx.effect(
    () =>
      ctx.on('settings/document-updated' as Parameters<Context['on']>[0], (ns: string) => {
        if (ns === LOCALE_SETTINGS_ENTRY) refreshHostLocale()
      }),
    'dsh-agent-plugins-market: host locale refresh'
  )

  const policyLoader = new PolicyLoader({ dataRoot, cwd: process.cwd() })
  await policyLoader.loadCached()
  const policyFilter = (): PolicyEvaluator => {
    const state = policyLoader.current()
    const base = createPolicyEvaluator(state.effectivePolicy)
    if (!state.approvalRequired) return base
    const osLayer = state.layers.find(layer => layer.origin === 'os-managed')?.document
    const osEvaluator = osLayer === undefined ? undefined : createPolicyEvaluator(osLayer)
    return {
      ...base,
      allowsHooksForSuite: sourceId => (osEvaluator !== undefined && osEvaluator.isManagedSource(sourceId) ? osEvaluator.allowsHooksForSuite(sourceId) : false),
      allowsStdioMcpForSuite: sourceId => (osEvaluator !== undefined && osEvaluator.isManagedSource(sourceId) ? osEvaluator.allowsStdioMcpForSuite(sourceId) : false)
    }
  }

  const runtime = new RuntimeReconciler(ctx, dataRoot, createRuntimeMounts(ctx, dataRoot), key => hostLocale.t(key))
  runtime.setPolicyFilter(policyFilter)

  // MCP connection health (scoped strictly to plugin-owned mounts so host standalone connectors are not double-reported).
  const mcpHealth = new McpHealthMonitor({ owner: serverName => runtime.mcpServerOwner(serverName) })
  ctx.effect(
    () =>
      observeMcpConnections({
        observed: observation => {
          if (runtime.mcpServerOwner(observation.serverName) !== undefined) mcpHealth.observe(observation)
        },
        forgotten: serverName => {
          mcpHealth.forget(serverName)
        }
      }),
    'dsh-agent-plugins-market: mcp connection health'
  )
  ctx.effect(() => () => mcpHealth.dispose(), 'dsh-agent-plugins-market: mcp health disposal')
  ctx.effect(
    () =>
      ctx.on('credentials/reference-updated', (ref: string) => {
        if (typeof ref === 'string' && runtime.usesCredential(ref)) void scheduler.request()
      }),
    'dsh-agent-plugins-market: credential rotation reconcile'
  )

  const panels = createUserPanelStores(agentsRoot)

  let disposed = false

  const scheduler = new ReconcileScheduler(ctx, runtime, {
    enabledSuites: () => catalog.enabledUserSuites(),
    declarations: () => readUserDeclarations(),
    publishMcpDiagnostics: diagnostics => {
      catalog.mcpDiagnostics = diagnostics
    }
  })

  const CHANGE_STAGE_DEADLINE_MS = 20_000

  /** Run one pipeline stage, logging its failure or its overrun instead of holding the pipeline. */
  const runStage = async (stage: string, work: () => Promise<unknown> | undefined): Promise<void> => {
    const running = (async () => await work())()
    void running.catch(error => {
      ctx.logger?.warn(`[dsh-agent-plugins-market] ${stage} failed: ${error instanceof Error ? error.message : String(error)}`)
    })
    if (!(await settlesWithin(running, CHANGE_STAGE_DEADLINE_MS))) {
      ctx.logger?.warn(`[dsh-agent-plugins-market] ${stage} is still running after ${CHANGE_STAGE_DEADLINE_MS}ms; the change pipeline continues without waiting for it`)
    }
  }

  /**
   * Catalog change pipeline: invalidate the derived skill and command
   * surfaces, reconcile global runtime mounts, then refresh session-scoped
   * contributors if `market-presets` is active.
   */
  const onChanged = async (): Promise<void> => {
    if (disposed) return
    const invalidateDefaultSkills = (): void => {
      userPanelControl?.invalidate()
      globalSkillControl?.invalidate()
    }
    const activePresets = presetsHandle
    if (activePresets !== undefined) {
      activePresets.invalidate(invalidateDefaultSkills)
    } else {
      invalidateDefaultSkills()
    }
    await runStage('runtime mounts', () => scheduler.request())
    if (activePresets !== undefined) {
      await runStage('extension contributors', () => activePresets.refresh())
    }
  }

  const settings = new MarketSettingsNamespace(ctx, config, {
    setScanProjectLayouts: enabled => catalog.setScanProjectLayouts(enabled)
  })

  const resourceFilters = new ResourceFilterService(
    dataRoot,
    process.cwd(),
    {
      onFiltersChanged: onChanged,
      onPipelineReport: message => ctx.logger?.warn(`[dsh-agent-plugins-market] ${message}`)
    },
    switchSettleMs
  )
  const surfaceToggles = new SurfaceToggleService(resourceFilters)
  const filtersLoaded = resourceFilters.reload().catch(error => ctx.logger.warn('workspace policy: ' + String(error)))
  runtime.setSurfaceGates({ allows: surface => resourceFilters.allowsSurface(surface) })
  runtime.setMcpEntryFilter(() => resourceFilters)
  const tabLayout = new TabLayoutService(dataRoot, process.cwd())
  void tabLayout.reload().catch(error => ctx.logger.warn('workspace tab layout: ' + String(error)))

  let toolsRegistry: unknown = toolsServiceOf(ctx)
  interface HostMcpManagerHandle {
    list(): McpManagedServerView[]
    restart(name: string): Promise<void>
    probe(name: string): Promise<McpProbeResult>
    startAuthorization(name: string): Promise<{ authorizationUrl?: string; phase?: string; lastError?: string }>
    signOut(name: string): Promise<void>
  }
  let hostMcpManager: HostMcpManagerHandle | undefined
  ctx.inject(['mcpManager'], managerCtx => {
    const manager = (managerCtx as unknown as { mcpManager: HostMcpManagerHandle }).mcpManager
    hostMcpManager = manager
    for (const view of manager.list()) {
      const obs = hostStatusToConnectionObservation(view.name, view.status)
      if (obs !== undefined) recordMcpConnection(obs)
    }
    const offStatus = managerCtx.on('mcp-manager/status', (name: string, status: McpManagedServerStatus) => {
      const obs = hostStatusToConnectionObservation(name, status)
      if (obs !== undefined) recordMcpConnection(obs)
      else forgetMcpConnection(name)
    })
    return () => {
      offStatus()
      if (hostMcpManager === manager) hostMcpManager = undefined
    }
  })
  const ports: CatalogPortsOverride = {
    mcpToolSnapshot: () => inspectToolRegistry(toolsRegistry),
    credentialsStore: {
      deleteGrantRecord: async serverName => {
        const store = (ctx as unknown as { get?: (name: string) => unknown }).get?.('credentials')
        await deleteMcpAuthGrant(store, serverName)
      }
    },
    mcpRemount: (suiteId, serverKey) => runtime.forceMcpRemount(suiteId, serverKey),
    mcpRemountAll: () => runtime.forceMcpRemountAll(),
    mcpServerOwner: serverName => runtime.mcpServerOwner(serverName),
    mcpDemandedMounts: () => runtime.demandedMcpMounts(),
    mcpConnections: () => mcpConnectionSnapshot(),
    mcpHostServers: () => hostMcpManager?.list().map(toHostMcpSnapshot) ?? [],
    mcpHostRestart: async serverName => {
      if (hostMcpManager === undefined) throw new Error('host mcpManager is unavailable')
      await hostMcpManager.restart(serverName)
    },
    mcpHostProbe: async serverName => {
      if (hostMcpManager === undefined) throw new Error('host mcpManager is unavailable')
      const result = await hostMcpManager.probe(serverName)
      return { ...result }
    },
    mcpLocalProbe: serverName => runtime.probeMcpServer(serverName),
    mcpHostAuthorize: async (serverName, reset = false) => {
      if (hostMcpManager === undefined) throw new Error('host mcpManager is unavailable')
      if (reset) await hostMcpManager.signOut(serverName)
      const attempt = await hostMcpManager.startAuthorization(serverName)
      return {
        ...(attempt.authorizationUrl === undefined ? {} : { authorizationUrl: attempt.authorizationUrl }),
        ...(attempt.phase === undefined ? {} : { phase: attempt.phase }),
        ...(attempt.lastError === undefined ? {} : { lastError: attempt.lastError })
      }
    },
    lspStatusSource: runtime.lsp,
    lspRestart: id => (id === undefined ? runtime.forceLspRemountAll() : runtime.forceLspRemount(id)),
    mcpBackend: async () => 'host',
    downloadRegion: () => settings.downloadRegion(),
    localePreference: () => localePreference,
    menuRowIdentities: () =>
      collectMenuRowIdentities({
        panels: resources,
        commands: presetsHandle ? presetsHandle.commandRegistrations() : runtime.commandRegistrations()
      }),
    translationProviders: () => translationProviders,
    translationEnabled: () => capabilityFlags.translation,
    translationProviderIdentity: () => translationIdentity
  }

  const catalog = new Catalog({ userRoot, dataRoot, agentsRoot, onChanged, ports, switchSettleMs, ...(config.git === undefined ? {} : { git: config.git }) })
  await catalog.load()

  const outputStyles = new OutputStyleService(dataRoot, agentsRoot, createOutputStyleSuitePort({ catalog }))
  void outputStyles.refresh(process.cwd()).catch(error => ctx.logger.warn('workspace output style: ' + String(error)))
  const readUserDeclarations = async (): Promise<ExtensionSuiteCandidate[]> => {
    const [installed, direct] = await Promise.all([catalog.installedSuiteDeclarations(), Promise.all([loadUserMcpSuite(agentsRoot), loadUserHooksSuite(agentsRoot)])])
    return [...installed, ...(await readExtensionSuiteDeclarations(direct))]
  }
  const promptLayer: PromptLayerPorts = {
    outputStyles: workspace => outputStyles.payload(workspace),
    selectStyle: (workspace, styleId) => outputStyles.select(workspace, styleId),
    instructions: workspace => readInstructions(workspace, instructionLimits)
  }

  await catalog.mergeSources([...(config.sources ?? []), presetSourceRef()])
  const resources = createPanelResources(catalog, panels)

  runtime.setMcpOverridesProvider(async () => catalog.allMcpOverrides((await readUserDeclarations()).map(candidate => candidate.suite)))
  runtime.lsp.setDirectProvider(async () => {
    const { servers } = await loadLspServers(agentsRoot)
    return servers
  })
  runtime.lsp.setDisabledProvider(() => loadDisabledLspServers(dataRoot))
  runtime.setMcpBackendProvider(() => catalog.mcpBackend())

  settings.mount()

  const presetStore = new ExtensionPresetStore(dataRoot)
  const policyReconciler = new PolicyReconciler(ctx, {
    syncPolicy: async () => (await policyLoader.sync()).effectivePolicy,
    currentPolicy: () => policyLoader.current().effectivePolicy,
    onPolicyApplied: policy => catalog.applyPolicyGovernance(policy),
    ensureManagedSource: source => catalog.ensureManagedSource(source),
    readUserCatalog: () => catalog.readUserCatalog(),
    installedKeys: () => catalog.installedKeys(),
    installedEntry: (sourceId, suiteId) => catalog.installedEntry(sourceId, suiteId),
    install: (sourceId, suiteId) => catalog.install(sourceId, suiteId),
    setEnabled: (sourceId, suiteId, enabled) => catalog.setEnabled(sourceId, suiteId, enabled),
    setSurface: (sourceId, suiteId, surface, enabled) => catalog.setSurface(sourceId, suiteId, surface, enabled),
    upsertManagedPresets: presets => presetStore.upsertManagedPresets(presets)
  })
  catalog.setPolicyController({
    current: () => policyLoader.current().effectivePolicy,
    overview: () => policyLoader.overview(),
    bind: async input => {
      await policyLoader.bind(input)
      await policyReconciler.reconcileLoaded()
      void onChanged().catch(() => {})
      return policyLoader.overview()
    },
    unbind: async () => {
      await policyLoader.unbind()
      await policyReconciler.reconcileLoaded()
      void onChanged().catch(() => {})
      return policyLoader.overview()
    },
    sync: async () => {
      await policyReconciler.syncNow()
      void onChanged().catch(() => {})
      return policyLoader.overview()
    },
    approve: async fingerprint => {
      await policyLoader.approve(fingerprint)
      await policyReconciler.reconcileLoaded()
      await onChanged()
      return policyLoader.overview()
    }
  })

  ctx.inject(['tools'], toolsCtx => {
    toolsRegistry = (toolsCtx as unknown as { tools: unknown }).tools
    // Foreign-namespace guard: a native host MCP client (or another plugin)
    // owning `mcp__<serverName>__` names makes the mount registry skip its
    // own server with a clear diagnostic instead of failing mid-registration.
    runtime.setMcpToolNamesProvider(() => inspectToolRegistry(toolsRegistry).map(tool => tool.name))
  })

  void Promise.resolve()
    .then(async () => {
      await filtersLoaded
      await policyReconciler.syncNow()
      await scheduler.request()
    })
    .catch(() => {})
  policyReconciler.start(policyLoader.current().effectivePolicy?.syncIntervalMinutes)

  // Global skill providers: UserPanelSkillProvider always runs; SuiteSkillProvider
  // runs globally whenever `market-presets` is inactive and yields to agent-scoped
  // skill providers when `market-presets` claims contributor ownership.
  ctx.skills.registerProvider(control => {
    userPanelControl = control
    return new ToggledSkillProvider(new UserPanelSkillProvider(panels.skills), () => !policyFilter().blocksDirectCustomization('skills'))
  })

  const disposeGlobalSuiteSkills = (): void => {
    globalSuiteSkillsDispose?.()
    globalSuiteSkillsDispose = undefined
    globalSkillControl = undefined
  }

  const mountGlobalSuiteSkills = (): void => {
    if (disposed || presetsHandle !== undefined || globalSuiteSkillsDispose !== undefined) return
    globalSuiteSkillsDispose = ctx.skills.registerProvider(control => {
      globalSkillControl = control
      return new SuiteSkillProvider(catalog, {
        dataRoot,
        shell: () => shellSeamOf(ctx),
        suiteAllowed: suite => {
          const policy = policyFilter()
          return policy.blockedReason(suite.sourceId, suite.id) === undefined && !(isDirectCustomizationSuite(suite) && policy.blocksDirectCustomization('skills'))
        }
      })
    })
  }
  mountGlobalSuiteSkills()

  ctx.inject(['agents', 'systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountOutputStyleSection(hostCtx, outputStyles), 'dsh-agent-plugins-market: output style section')
  })

  ctx.inject(['systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountMcpHealthSection(hostCtx, () => mcpHealth.unhealthy()), 'dsh-agent-plugins-market: mcp health section')
    hostCtx.effect(() => mountManagedInstructionsSection(hostCtx, () => policyLoader.current().effectivePolicy), 'dsh-agent-plugins-market: managed instructions section')
  })

  ctx.inject(['agents'], hostCtx => {
    hostCtx.effect(() => mountMcpHealthNotices(hostCtx, mcpHealth, { locale: () => localePreference }), 'dsh-agent-plugins-market: mcp health notices')
  })

  const dynamicSession: SuiteRouteSessionResolver = {
    agent: sessionId => presetsHandle?.session()?.agent(sessionId),
    project: agent => presetsHandle?.session()?.project?.(agent)
  }

  ctx.inject(['webServer', 'loader'], hostCtx => {
    hostCtx.effect(() => {
      const disposeSuite = mountSuiteRoutes(hostCtx, catalog, resources, surfaceToggles, dynamicSession, () => ({ ...capabilityFlags }))
      const disposeTabLayout = mountTabLayoutRoutes(hostCtx, tabLayout)
      const disposeInstructions = mountInstructionRoutes(hostCtx, {
        limits: instructionLimits,
        session: dynamicSession
      })
      const disposeOutputStyles = mountOutputStyleRoutes(hostCtx, {
        service: outputStyles,
        session: dynamicSession
      })
      const disposeUserHooks = mountUserHooksRoutes(hostCtx, { agentsRoot, logger: ctx.logger })
      const disposeResources = mountResourceRoutes(hostCtx, {
        catalog,
        panels: resources,
        filters: resourceFilters,
        workspace: process.cwd(),
        setEntry: (face, entryId, enabled) => resourceFilters.setEntry(face, entryId, enabled),
        applyFavorite: async id => {
          const favorite = (await resourceFilters.favorites()).find(entry => entry.id === id)
          if (favorite === undefined) throw new Error('favorite not found')
          const offEntries: Partial<Record<keyof typeof favorite.surfaces, string[]>> = {}
          for (const entry of favorite.offEntries) {
            const separator = entry.indexOf(':')
            const face = entry.slice(0, separator)
            if (!(face in favorite.surfaces)) continue
            ;(offEntries[face as keyof typeof favorite.surfaces] ??= []).push(entry)
          }
          await resourceFilters.applyFilters(favorite.surfaces, offEntries)
        },
        resetWorkspace: async () => {
          await resourceFilters.applyFilters({ ...ALL_SURFACES_ON }, {})
        },
        saveFavorite: async name => {
          const filters = resourceFilters.currentFilters()
          const offEntries = Object.entries(filters.offEntries).flatMap(([, ids]) => ids ?? [])
          return (await resourceFilters.saveFavorite({ name, surfaces: filters.toggles, offEntries })).id
        },
        deleteFavorite: id => resourceFilters.deleteFavorite(id)
      })
      return () => {
        disposeSuite?.()
        disposeTabLayout()
        disposeInstructions()
        disposeOutputStyles()
        disposeUserHooks()
        disposeResources()
      }
    }, 'dsh-agent-plugins-market: http routes')
  })

  const drain = async (label: string, work: () => void | Promise<void>): Promise<void> => {
    try {
      await work()
    } catch (error) {
      ctx.logger.warn(`${label}: ` + String(error))
    }
  }

  ctx.effect(
    () => async () => {
      disposed = true
      disposeGlobalSuiteSkills()
      const scheduleStopped = scheduler.dispose()
      const policyStopped = policyReconciler.dispose()
      settings.dispose()
      await drain('runtime disposal', () => runtime.dispose())
      await drain('translation cache disposal', () => catalog.dispose())
      await drain('reconcile disposal', () => scheduleStopped)
      await drain('policy reconciler disposal', () => policyStopped)
    },
    'dsh-agent-plugins-market: lifecycle'
  )

  const core: MarketCoreService = {
    userRoot,
    dataRoot,
    agentsRoot,
    inventoryRetry,
    hostLocale,
    catalog,
    panels,
    resources,
    runtime,
    presetStore,
    surfaceToggles,
    policyFilter,
    promptLayer: () => promptLayer,
    readUserDeclarations,
    onChanged,
    capabilities: () => ({ ...capabilityFlags }),
    presets: () => presetsHandle,
    registerPresets: handle => {
      presetsHandle = handle
      capabilityFlags.presets = true
      disposeGlobalSuiteSkills()
      runtime.setAgentScopedContributors(true)
      void onChanged().catch(() => {})
      let released = false
      return () => {
        if (released) return
        released = true
        if (presetsHandle !== handle) return
        presetsHandle = undefined
        capabilityFlags.presets = false
        runtime.setAgentScopedContributors(false)
        mountGlobalSuiteSkills()
        void onChanged().catch(() => {})
      }
    },
    registerTranslation: registration => {
      activeTranslation = registration
      translationProviders = registration.providers
      translationIdentity = registration.identity
      capabilityFlags.translation = true
      catalog.syncTranslationEnabled()
      let released = false
      return () => {
        if (released) return
        released = true
        if (activeTranslation !== registration) return
        activeTranslation = undefined
        translationProviders = []
        translationIdentity = 'none'
        capabilityFlags.translation = false
        catalog.syncTranslationEnabled()
      }
    },
    registerCapability: key => {
      const token = Symbol(key)
      capabilityTokens[key] = token
      capabilityFlags[key] = true
      let released = false
      return () => {
        if (released) return
        released = true
        if (capabilityTokens[key] !== token) return
        delete capabilityTokens[key]
        capabilityFlags[key] = false
      }
    }
  }

  ctx.set('marketCore', core)
}
