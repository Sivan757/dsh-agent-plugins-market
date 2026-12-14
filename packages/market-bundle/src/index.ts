/**
 * dsh-agent-plugins-market host entry: the Agent Plugins Market manager.
 *
 * Function plugin (named exports, no default export). It registers one skill
 * provider feeding enabled suites into `ctx.skills`, reconciles enabled
 * suites' `mcp.json` servers into live self-built bridge mounts (stdio,
 * Streamable HTTP with OAuth, and legacy SSE — no host MCP client needed),
 * and mounts the market page's HTTP routes on the web server. Skills and MCP
 * tools are exposed through the host's native model surfaces; this plugin
 * does not register a redundant suite-inventory model tool.
 *
 * Requires `ctx.skills` (the dsh skill registry). MCP mounting is
 * self-contained: suites' MCP servers mount through the market's own bridge
 * plugin on the host `tools` registry.
 */
import { createSessionExtensions, type PromptLayerPorts } from './session-extension.js'
import { readInstructions } from './application/instructions.js'
import { type Context, type Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cosmokit'
import type { SkillProviderControl } from '@deepseek-ai/dsh-skill'
import z from '@deepseek-ai/schemastery'
import { MarketSettingsFields } from './platform/settings-schema.js'
import type { DownloadRegionSetting } from '../../market-contracts/src/contracts/settings.js'
import { Catalog } from './application/catalog.js'
import type { CatalogPortsOverride } from '../../market-contracts/src/ports/ports.js'
import { resolveSwitchSettleMs, settlesWithin } from '../../market-catalog/src/index.js'
import { resolveInventoryRetry } from '../../market-runtime/src/index.js'
import { RuntimeReconciler } from '../../market-runtime/src/index.js'
import { ReconcileScheduler } from '../../market-runtime/src/index.js'
import { MarketSettingsNamespace } from './platform/settings-namespace.js'
import { collectDiagnostics, pluginVersion } from './platform/diagnostics.js'
import { SurfaceToggleService } from '../../market-runtime/src/index.js'
import { ALL_SURFACES_ON } from '../../market-contracts/src/contracts/surface-toggles.js'
import { McpHealthMonitor, deleteMcpAuthGrant, mcpConnectionSnapshot, observeMcpConnections } from '../../market-mcp/src/index.js'
import { inspectToolRegistry, toolsServiceOf } from '../../market-runtime/src/index.js'
import { createLlmTranslator } from '../../market-translation/src/index.js'
import { createTranslationProviders } from '../../market-translation/src/index.js'
import { migratePluginStorage } from '../../market-catalog/src/index.js'
import { ExtensionPresetStore, PolicyReconciler, mountAgentRoleTool, mountMarketAssistantTools, type MarketAssistantPorts } from '../../market-runtime/src/index.js'
import { createPolicyEvaluator } from '../../market-contracts/src/index.js'
import { mountMcpHealthNotices, mountMcpHealthSection } from '../../market-runtime/src/index.js'
import { readExtensionSuiteDeclarations } from '../../market-runtime/src/index.js'
import type { ExtensionSuiteCandidate } from '../../market-runtime/src/index.js'
import { loadUserMcpSuite } from '../../market-mcp/src/index.js'
import { loadUserHooksSuite } from '../../market-runtime/src/index.js'
import { createPanelResources } from '../../market-runtime/src/index.js'
import { PolicyLoader, resolveAgentsRoot, resolveDataRoot, resolveUserRoot } from '../../market-catalog/src/index.js'
import { mountSuiteRoutes } from './routes.js'
import { mountResourceRoutes } from './routes-resources.js'
import { mountTabLayoutRoutes } from './routes-tab-layout.js'
import { mountInstructionRoutes } from './routes-instructions.js'
import { INSTRUCTION_LIMITS } from './application/instructions.js'
import { mountOutputStyleRoutes } from './routes-output-styles.js'
import { mountAiDraftRoutes } from './routes-ai.js'
import { createAiPresetService } from './application/ai-preset.js'
import { createAiDiagnoseService } from './application/ai-diagnose.js'
import { mountUserHooksRoutes } from './routes-user-hooks.js'
import { createLlmDraftPort } from './platform/llm-draft.js'
import { createOutputStyleSuitePort } from './application/output-styles-suites.js'
import { OutputStyleService, mountOutputStyleSection } from '../../market-runtime/src/index.js'
import { ResourceFilterService } from '../../market-runtime/src/index.js'
import { TabLayoutService } from '../../market-runtime/src/index.js'
import { loadLspServers } from '../../market-lsp/src/index.js'
import { loadDisabledLspServers } from '../../market-lsp/src/index.js'
import {
  bindHostLocale,
  LOCALE_SETTINGS_ENTRY,
  readHostLocalePreference,
  readLocalePreference,
  setHostLocaleSource,
  type HostTranslate,
  type LocaleSettingsSource
} from '../../market-runtime/src/index.js'
import { createUserPanelStores } from '../../market-runtime/src/index.js'
import { SourceAutoUpdater } from '../../market-runtime/src/index.js'
import { UserPanelSkillProvider } from '../../market-runtime/src/index.js'
import { collectMenuRowIdentities } from '../../market-runtime/src/index.js'
import type { SourceRef } from '../../market-contracts/src/model/types.js'
import { presetSourceRef } from '../../market-contracts/src/model/preset-source.js'

import { createRuntimeMounts } from './runtime-adapters.js'

export const name = 'dsh-agent-plugins-market'
export const inject = ['skills', 'commands']

/** Host configuration. */
/** Host configuration; the five market settings arrive as volatile references the host updates in place. */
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
  /** MCP mount backend switch; updated live through the host settings service. */
  mcpEnhanced: Volatile<boolean | undefined>
  /** Project-layout discovery switch; updated live through the host settings service. */
  scanProjectLayouts: Volatile<boolean | undefined>
  /** Download region choice; updated live through the host settings service. */
  downloadRegion: Volatile<DownloadRegionSetting | undefined>
  /** Experience-feedback tool switch; updated live through the host settings service. */
  feedbackEnabled: Volatile<boolean | undefined>
  /** Background source-update switch; updated live through the host settings service. */
  autoUpdateSources: Volatile<boolean | undefined>
  /** UI translation switch; updated live through the host settings service. */
  translationEnabled: Volatile<boolean | undefined>
  /** Agent preset manager switch; updated live through the host settings service. */
  agentPresetsEnabled: Volatile<boolean | undefined>
}

/**
 * Schemastery projection the host loader reads: the seven volatile fields become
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
  mcpEnhanced: MarketSettingsFields.mcpEnhanced.volatile(),
  scanProjectLayouts: MarketSettingsFields.scanProjectLayouts.volatile(),
  downloadRegion: MarketSettingsFields.downloadRegion.volatile(),
  feedbackEnabled: MarketSettingsFields.feedbackEnabled.volatile(),
  autoUpdateSources: MarketSettingsFields.autoUpdateSources.volatile(),
  translationEnabled: MarketSettingsFields.translationEnabled.volatile(),
  agentPresetsEnabled: MarketSettingsFields.agentPresetsEnabled.volatile()
})

const undefinedRef = { get: () => undefined as never }

export async function apply(
  ctx: Context,
  config: Config = {
    mcpEnhanced: undefinedRef,
    scanProjectLayouts: undefinedRef,
    downloadRegion: undefinedRef,
    feedbackEnabled: undefinedRef,
    autoUpdateSources: undefinedRef,
    translationEnabled: undefinedRef,
    agentPresetsEnabled: undefinedRef
  }
): Promise<void> {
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
  // Host runtime copy resolves from the harness `locale.preference` setting.
  const hostLocale: { t: HostTranslate } = { t: bindHostLocale(undefined) }
  /**
   * The host locale preference the panel and status surfaces render in.
   *
   * Held beside the host copy above rather than re-read per call: the host
   * answers the preference by projecting every active profile entry's live
   * configuration, so one read is a whole-profile scan. Both values come from
   * one read and are refreshed by the same three points — activation, the
   * settings service landing, and the `locale` entry's own document update — so
   * the panels follow a language switch exactly as the copy the plugin renders
   * does, and no per-entity read pays a projection for a value that has not
   * moved. A change that fires no settings-document event leaves both stale
   * together, which is the freshness the host copy already lives with.
   */
  let localePreference = 'zh'
  const refreshHostLocale = (): void => {
    const preference = readLocalePreference()
    hostLocale.t = bindHostLocale(preference)
    localePreference = preference ?? 'zh'
    userPanelControl?.invalidate()
  }
  // The preference is the `locale` entry's live configuration, projected by the
  // host settings service. Resolve that service through the store from this
  // entry's own context, and register the wiring as an effect so it lives
  // exactly as long as this fiber: a context captured from an injection
  // callback throws `cannot get required service "settings" in inactive
  // context` once a profile reload disposes that fiber, and the unhandled
  // rejection ends the host. Re-read once the service lands, because it may
  // mount after this plugin.
  ctx.effect(() => setHostLocaleSource(() => readHostLocalePreference(ctx.get('settings') as LocaleSettingsSource | undefined)), 'dsh-agent-plugins-market: host locale source')
  refreshHostLocale()
  ctx.inject(['settings'], () => {
    refreshHostLocale()
  })
  // A language switch writes the `locale` entry's form; re-read so the copy the
  // market renders follows it without a reload.
  ctx.effect(
    () =>
      ctx.on('settings/document-updated' as Parameters<Context['on']>[0], (ns: string) => {
        if (ns === LOCALE_SETTINGS_ENTRY) refreshHostLocale()
      }),
    'dsh-agent-plugins-market: host locale refresh'
  )

  const policyLoader = new PolicyLoader({ dataRoot, cwd: process.cwd() })
  await policyLoader.loadCached()
  const policyFilter = () => createPolicyEvaluator(policyLoader.current().effectivePolicy)

  const runtime = new RuntimeReconciler(ctx, dataRoot, createRuntimeMounts(ctx, dataRoot), key => hostLocale.t(key))
  runtime.setPolicyFilter(policyFilter)
  const sessionExtensions = createSessionExtensions({ ctx, dataRoot, agentsRoot, runtime, hostLocale, inventoryRetry, policyFilter })

  // MCP connection health. One fold of the supervisors' phase edges feeds two
  // surfaces: a prompt section naming the servers that cannot serve their tools,
  // and one localized notice per transition. Both read this monitor, so the
  // panel, the prompt and the notice cannot describe one server differently.
  const mcpHealth = new McpHealthMonitor({ owner: serverName => runtime.mcpServerOwner(serverName) })
  ctx.effect(
    () =>
      observeMcpConnections({
        observed: observation => mcpHealth.observe(observation),
        forgotten: serverName => mcpHealth.forget(serverName)
      }),
    'dsh-agent-plugins-market: mcp connection health'
  )
  ctx.effect(() => () => mcpHealth.dispose(), 'dsh-agent-plugins-market: mcp health disposal')

  // User panel stores (skills / commands / agent personas) and their runtime
  // contributions: one extra skill provider plus one command mount registry.
  const panels = createUserPanelStores(agentsRoot)

  let disposed = false

  const scheduler = new ReconcileScheduler(ctx, runtime, {
    // Always the full enabled set. A switched-off surface is gated inside the
    // reconciler's own mount branch, never by filtering here: MCP, commands and
    // LSP all mount from this one snapshot, so dropping a suite for one switch
    // would unmount that suite's mounts on the other two. A market-face entry
    // filter is the one deliberate exception: its row IS the suite, so denying
    // it in this workspace means the suite mounts nothing here — the same
    // semantics as the global enable switch, one workspace deep.
    enabledSuites: () => catalog.enabledUserSuites(),
    declarations: () => readUserDeclarations(),
    publishMcpDiagnostics: diagnostics => {
      catalog.mcpDiagnostics = diagnostics
    }
  })
  runtime.setAgentScopedContributors()

  /**
   * How long the change pipeline holds the queue on one stage. A mount that
   * stops responding — a stdio server that never finishes its handshake, a
   * browser authorization nobody completed — delays its own surface only; the
   * stage keeps running while the pipeline moves on to the next change.
   */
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
   * surfaces, refresh the project mounts, then reconcile every runtime mount.
   * `CatalogContext` schedules it in the background, so a stage that overruns
   * costs freshness, never the mutation that asked for it.
   */
  const onChanged = async (): Promise<void> => {
    if (disposed) return
    // A catalog change can revoke a globally managed resource, so every agent's
    // cached inventory is dropped before the mounts below reconcile: the next
    // authorization call denies until the new catalog has been read.
    sessionExtensions.invalidate(() => userPanelControl?.invalidate())
    await runStage('runtime mounts', () => scheduler.request())
    await runStage('extension contributors', () => sessionExtensions.refresh())
  }

  // Background source updates: off until the settings switch says otherwise.
  const autoUpdate = new SourceAutoUpdater(ctx, () => catalog.refreshSource())

  const settings = new MarketSettingsNamespace(ctx, config, dataRoot, hostLocale, {
    setScanProjectLayouts: enabled => catalog.setScanProjectLayouts(enabled),
    refreshMcpMounts: () => {
      void onChanged().catch(() => {})
    },
    setAutoUpdateSources: enabled => autoUpdate.setEnabled(enabled),
    syncTranslationEnabled: () => {
      catalog.syncTranslationEnabled()
    },
    // Read at report time, not at mount: the snapshot must describe the state
    // the report is about, and every member here is live.
    diagnostics: async () =>
      collectDiagnostics({
        version: pluginVersion(),
        userRoot: catalog.userRoot,
        dataRoot: catalog.dataRoot,
        overview: () => catalog.overview(),
        toggles: () => surfaceToggles.currentToggles()
      })
  })

  // Legacy surface and entry routes share one committed workspace policy.
  const resourceFilters = new ResourceFilterService(
    dataRoot,
    process.cwd(),
    {
      onFiltersChanged: onChanged,
      // A switch answers once its policy write lands. The pass behind it keeps
      // running, so whatever it does after the answer is reported here instead
      // of being dropped with the response.
      onPipelineReport: message => ctx.logger?.warn(`[dsh-agent-plugins-market] ${message}`)
    },
    switchSettleMs
  )
  const surfaceToggles = new SurfaceToggleService(resourceFilters)
  void resourceFilters.reload().catch(error => ctx.logger.warn('workspace policy: ' + String(error)))
  // The tab layout is its own document and its own owner: sharing the policy
  // file above would let one writer overwrite the other's section.
  const tabLayout = new TabLayoutService(dataRoot, process.cwd())
  void tabLayout.reload().catch(error => ctx.logger.warn('workspace tab layout: ' + String(error)))

  // The credentials store powers the MCP re-authorize action (dropping a grant
  // record forces the next mount through a fresh browser authorization). Every
  // port below is read at call time: this plugin's apply may run before the
  // credentials, tools and settings services provision, and a snapshot taken
  // here would be permanently undefined even after the service is live.
  // Read at call time: the tools service provisions after apply() returns.
  let toolsRegistry: unknown = toolsServiceOf(ctx)
  const ports: CatalogPortsOverride = {
    mcpToolSnapshot: () => inspectToolRegistry(toolsRegistry),
    credentialsStore: {
      deleteGrantRecord: async serverName => {
        const store = (ctx as unknown as { get?: (name: string) => unknown }).get?.('credentials')
        await deleteMcpAuthGrant(store, serverName)
      }
    },
    // Re-authorize must rebuild the live bridge, not just drop the grant: the
    // registry flags the mount and the following reconcile tears it down and
    // remounts, so the server's 401 restarts the browser authorization.
    mcpRemount: (suiteId, serverKey) => runtime.forceMcpRemount(suiteId, serverKey),
    mcpRemountAll: () => runtime.forceMcpRemountAll(),
    mcpServerOwner: serverName => runtime.mcpServerOwner(serverName),
    // Read per call: the set is rebuilt by every mount pass, so a snapshot here
    // would report the demand of whichever pass happened to run at apply time.
    mcpDemandedMounts: () => runtime.demandedMcpMounts(),
    // Live phases published by the bridge supervisors: read per call for the
    // same reason as the demand list, since a reconnect rewrites the row on
    // every backoff edge.
    mcpConnections: () => mcpConnectionSnapshot(),
    lspStatusSource: runtime.lsp,
    // One row's restart names its mount; no id means every live mount, which is
    // the recovery path when the caller cannot name a single server.
    lspRestart: id => (id === undefined ? runtime.forceLspRemountAll() : runtime.forceLspRemount(id)),
    mcpBackend: () => settings.backend(),
    downloadRegion: () => settings.downloadRegion(),
    localePreference: () => localePreference,
    // Read per call, like every port here: the registries change on each
    // reconcile and the panels on each edit, so a snapshot would serve rows the
    // menu no longer has. Attribution is by the panel's own listing, so the
    // text a row translates is the text the panel already cached.
    menuRowIdentities: () =>
      collectMenuRowIdentities({
        panels: resources,
        commands: sessionExtensions.commandRegistrations()
      }),
    // Built unconditionally: every provider reads its host services per call,
    // and the settings switch is read live by the localizer. Capturing the
    // switch here froze it at apply time, so turning translation on after load
    // left an empty chain and nothing was ever translated.
    translationProviders: createTranslationProviders({ host: ctx, llm: createLlmTranslator(ctx) }),
    translationEnabled: () => settings.translationEnabled(),
    // Folded into every cache key. Constant while the chain is unchanged, so
    // switching translation off and on again reuses what is already cached
    // instead of re-paying for every text under a second key space.
    translationProviderIdentity: () => 'google|microsoft|llm'
  }

  const catalog = new Catalog({ userRoot, dataRoot, agentsRoot, onChanged, ports, switchSettleMs, ...(config.git === undefined ? {} : { git: config.git }) })
  await catalog.load()
  // The output-style selection is the third document of the tab-layout shape and
  // owns its own file for the same reason. Its suite rows are the Markdown files the
  // enabled suites ship, so the catalog arrives as a port the composition root
  // supplies. The initial read is the process workspace; each agent's own workspace is
  // read when that agent is created.
  const outputStyles = new OutputStyleService(dataRoot, agentsRoot, createOutputStyleSuitePort({ catalog }))
  void outputStyles.refresh(process.cwd()).catch(error => ctx.logger.warn('workspace output style: ' + String(error)))
  const readUserDeclarations = async (): Promise<ExtensionSuiteCandidate[]> => {
    const [installed, direct] = await Promise.all([catalog.installedSuiteDeclarations(), Promise.all([loadUserMcpSuite(agentsRoot), loadUserHooksSuite(agentsRoot)])])
    return [...installed, ...(await readExtensionSuiteDeclarations(direct))]
  }
  // The prompt layer the preset manager lists: an output style is a choice a preset can
  // carry, and the instruction chain is what it can only read.
  const promptLayer: PromptLayerPorts = {
    outputStyles: workspace => outputStyles.payload(workspace),
    selectStyle: (workspace, styleId) => outputStyles.select(workspace, styleId),
    instructions: workspace => readInstructions(workspace, instructionLimits)
  }
  // Translation is lazy by design: nothing is translated until a panel read
  // asks for it, so a deployment that never opens the market pays nothing. The
  // model-backed provider needs the host model services, and those provision
  // *after* apply() returns, which is exactly why no warm-up is scheduled here —
  // the read path resolves them per call.
  // Configured seeds first, then the record this plugin presets: the market
  // lists the first-party collection on the first open, and the ordinary
  // refresh path clones it. Registration performs no network access.
  await catalog.mergeSources([...(config.sources ?? []), presetSourceRef()])
  const resources = createPanelResources(catalog, panels)

  // Session extension presets. One runtime owns the session selection, the
  // route surface and the per-agent tool gates; every inventory read comes
  // from the live catalog, and a catalog change re-reads it for every agent,
  // so a global disable or uninstall denies the next call instead of waiting
  // for a panel poll. A gate is attached per agent and only ever released for
  // that agent: shared MCP/LSP servers are not torn down by one session.
  // The runtime reads the agents service, so it is constructed inside the fiber
  // that has it: a profile without the service never loads presets at all,
  // rather than half-loading and failing every session. The routes mount from a
  // scope nested in that one, so the service exists before the first request.
  sessionExtensions.mount({
    catalog,
    panels,
    resources,
    readUserDeclarations,
    // Built below this call, so the getter is what lets the inventory read them at
    // session time rather than at construction time.
    promptLayer: () => promptLayer
  })
  runtime.setMcpOverridesProvider(async () => catalog.allMcpOverrides((await readUserDeclarations()).map(candidate => candidate.suite)))
  runtime.lsp.setDirectProvider(async () => {
    // An empty table is the lsp-off state: the seam stays mounted (the plugin
    // owns it unconditionally) but serves no servers.
    const { servers } = await loadLspServers(agentsRoot)
    return servers
  })
  runtime.lsp.setDisabledProvider(() => loadDisabledLspServers(dataRoot))
  runtime.setMcpBackendProvider(() => catalog.mcpBackend())

  // The namespace must be registered after the catalog exists: the host
  // resolves the inject callback synchronously when the settings service is
  // already mounted, and the registration reads back the project-layout switch.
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
    }
  })
  const assistantPorts: MarketAssistantPorts = {
    agentsRoot,
    defaultWorkspace: process.cwd(),
    overview: () => catalog.overview(),
    addSource: input => catalog.addSource(input),
    refreshSource: sourceId => catalog.refreshSource(sourceId),
    install: (sourceId, pluginId) => catalog.install(sourceId, pluginId),
    setEnabled: (sourceId, pluginId, enabled) => catalog.setEnabled(sourceId, pluginId, enabled),
    createPersonalResource: async input => {
      const store = input.kind === 'skill' ? resources.skills : input.kind === 'command' ? resources.commands : resources.agents
      const created = await store.create(input.name, input.markdown)
      await catalog.notifyPanelsChanged()
      return { path: created.path, name: created.name }
    },
    addMcpServer: (name, server) => catalog.addMcpServer(name, server),
    mcpStatus: installedOnly => catalog.mcpStatus(installedOnly),
    listPresets: workspace => presetStore.read(workspace),
    savePreset: async (workspace, input) => {
      const library = await presetStore.read(workspace)
      return presetStore.create(workspace, library.revision, input)
    }
  }
  ctx.inject(['tools'], toolsCtx => {
    toolsRegistry = (toolsCtx as unknown as { tools: unknown }).tools
    // Foreign-namespace guard: a native host MCP client (or another plugin)
    // owning `mcp__<serverName>__` names makes the mount registry skip its
    // own server with a clear diagnostic instead of failing mid-registration.
    runtime.setMcpToolNamesProvider(() => inspectToolRegistry(toolsRegistry).map(tool => tool.name))
    toolsCtx.effect(() => mountMarketAssistantTools(toolsCtx, assistantPorts), 'dsh-agent-plugins-market: market_manage tool')
  })

  void Promise.resolve()
    .then(async () => {
      await policyReconciler.syncNow()
      await scheduler.request()
    })
    .catch(() => {})
  policyReconciler.start(policyLoader.current().effectivePolicy?.syncIntervalMinutes)

  // The global provider supplies defaults; agent-scoped providers enforce saved preset choices.
  ctx.skills.registerProvider(control => {
    userPanelControl = control
    return new UserPanelSkillProvider(panels.skills)
  })

  // One role surface, over the host's own subagent seam. The host derives Team
  // membership from the subagent tree, so a role child is a Team member wherever
  // collaboration is on, and this mount needs no Team service of its own.
  const listRoles = sessionExtensions.roles

  ctx.inject(['tools', 'llm', 'subagents', 'agents', 'systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountAgentRoleTool(hostCtx, listRoles, { extensionPresets: () => sessionExtensions.rolePresets() }), 'dsh-agent-plugins-market: agent role routing')
  })

  // The output-style section is per agent: a selection belongs to a workspace,
  // and a child agent can run in a different one. It mounts on the root context
  // because the events it follows are root events; each registration lands on
  // the agent's own scope.
  ctx.inject(['agents', 'systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountOutputStyleSection(hostCtx, outputStyles), 'dsh-agent-plugins-market: output style section')
  })

  // The health section is process-wide: MCP mounts belong to the process, not to
  // a workspace, so every agent reads the same list of missing tools.
  ctx.inject(['systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountMcpHealthSection(hostCtx, () => mcpHealth.unhealthy()), 'dsh-agent-plugins-market: mcp health section')
  })

  // One notice per transition reaches every live session, idle or running.
  // inject() never starts a turn, so an idle session carries the account until
  // the request that would have used the missing tools.
  ctx.inject(['agents'], hostCtx => {
    hostCtx.effect(() => mountMcpHealthNotices(hostCtx, mcpHealth, { locale: () => localePreference }), 'dsh-agent-plugins-market: mcp health notices')
  })

  ctx.inject(['webServer', 'loader'], hostCtx => {
    // With the market switch off the market routes never mount, so the panel
    // is unreachable for this workspace until the switch returns on and the
    // refresh chain remounts them. The resource-window routes stay mounted
    // either way: the window is the meta-surface that owns all six switches,
    // and taking it down with one of them would strand the user.
    hostCtx.effect(() => {
      const disposeSuite = mountSuiteRoutes(hostCtx, catalog, resources, surfaceToggles, sessionExtensions.session())
      const disposeTabLayout = mountTabLayoutRoutes(hostCtx, tabLayout)
      const disposeInstructions = mountInstructionRoutes(hostCtx, {
        limits: instructionLimits,
        ...(sessionExtensions.session() === undefined ? {} : { session: sessionExtensions.session() })
      })
      const disposeOutputStyles = mountOutputStyleRoutes(hostCtx, {
        service: outputStyles,
        ...(sessionExtensions.session() === undefined ? {} : { session: sessionExtensions.session() })
      })
      // The AI draft: one route, one deployment model. The port reads the model at call
      // time, so a deployment that configures one later starts drafting without a restart.
      const draftPort = createLlmDraftPort(hostCtx)
      // The reader's own hook document: append an entry, never rewrite the rest.
      const disposeUserHooks = mountUserHooksRoutes(hostCtx, { agentsRoot, logger: ctx.logger })
      const disposeAiDraft = mountAiDraftRoutes(hostCtx, {
        presets: createAiPresetService(draftPort),
        diagnose: createAiDiagnoseService(draftPort),
        // The catalogue is already the server's; a recommendation reads it instead of asking the
        // browser to post a thousand ids.
        catalogue: { overview: () => catalog.overview() },
        logger: ctx.logger
      })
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
        disposeAiDraft()
        disposeUserHooks()
        disposeResources()
      }
    }, 'dsh-agent-plugins-market: http routes')
  })

  /**
   * Await one teardown, reporting its failure instead of failing the unload.
   *
   * Cordis awaits an async disposer, so this fiber reports unloaded only after
   * every writer below finished. Each of them writes under the plugin data
   * root or the user root — a translation cache, a source checkout, an MCP
   * mount's plugin data — and returning before them let a caller that removes
   * one of those roots, a test teardown, an uninstall or a profile reload,
   * delete a tree this fiber was still writing to and emptying.
   */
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
      const scheduleStopped = scheduler.dispose()
      // Stopping the interval is synchronous; the promise joins a pass that was
      // already refreshing sources under the user root.
      const updateStopped = autoUpdate.dispose()
      const policyStopped = policyReconciler.dispose()
      settings.dispose()
      // The runtime goes first so its own stop flag makes a queued reconcile
      // bail instead of making the scheduler join below wait for it.
      await drain('runtime disposal', () => runtime.dispose())
      // The catalog write is a cache file under the plugin data root; the
      // scheduler join and the source-update join are work already in flight.
      await drain('translation cache disposal', () => catalog.dispose())
      await drain('reconcile disposal', () => scheduleStopped)
      await drain('source update disposal', () => updateStopped)
      await drain('policy reconciler disposal', () => policyStopped)
    },
    'dsh-agent-plugins-market: lifecycle'
  )
}
