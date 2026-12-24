/**
 * Session-owned selection, cached project readers, tool gates and scoped registration.
 *
 * Construction exposes inert readers; the bundle entry mounts the module once after catalog loading,
 * while `application/suite-queries.ts` resolves source-qualified details without caching another snapshot.
 */
import { homedir } from 'node:os'
import { isAbsolute } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { ExtensionHookRunInput, ExtensionHooksOverview, ExtensionResource, ExtensionSelection } from '../../market-contracts/src/contracts/extension-presets.js'
import type { RuntimePolicyFilter } from '../../market-contracts/src/contracts/policy.js'
import type { OutputStylesPayload } from '../../market-contracts/src/contracts/output-styles.js'
import type { InstructionsPayload } from '../../market-contracts/src/contracts/instructions.js'
import type { Suite } from '../../market-contracts/src/model/types.js'
import { pluginPathEnvironment, pluginRootOf, suiteDataDir } from '../../market-catalog/src/index.js'
import { loadDisabledLspServers } from '../../market-lsp/src/index.js'
import { USER_MCP_SOURCE } from '../../market-mcp/src/index.js'
import {
  HOOK_RUN_NO_COMMAND,
  HOOK_RUN_SHELL_UNAVAILABLE,
  HOOK_RUN_UNKNOWN_DECLARATION,
  ExtensionRuntime,
  ScopedExtensionContributors,
  attachExtensionToolGates,
  extensionWorkspace,
  hookRunFailure,
  hookRunShellOf,
  isDirectCustomizationSuite,
  projectExtensionSuites,
  readExtensionSuiteDeclarations,
  runHookDryRun,
  shellSeamOf,
  projectAgentRoles,
  type ExtensionToolGates,
  type InventoryRetryPolicy,
  type ExtensionSuiteCandidate,
  type RuntimeReconciler,
  type HostTranslate,
  type createUserPanelStores,
  type createPanelResources
} from '../../market-runtime/src/index.js'
import type { Catalog } from './application/catalog.js'
import { createProjectExtensionResources } from './application/extension-project.js'
import { createProjectReaderCache } from './application/project-readers.js'
import { readExtensionInventory } from './application/extension-inventory.js'
import { mountExtensionPresetRoutes } from './routes-extension-presets.js'
import type { SuiteRouteSessionResolver } from './routes.js'
import { createMcpMount } from './runtime-adapters.js'

/** One suite per owner: a second copy would publish the same hook id twice. */
function dedupeSuites(suites: readonly Suite[]): Suite[] {
  const byOwner = new Map<string, Suite>()
  for (const suite of suites) byOwner.set(suite.sourceId + '/' + suite.id, suite)
  return [...byOwner.values()]
}

function policyAllowsDirectResource(policy: RuntimePolicyFilter | undefined, resourceId: string, suiteId?: string): boolean {
  if (policy === undefined) return true
  if (policy.blocksDirectCustomization('skills') && resourceId.startsWith('skills:') && (!resourceId.startsWith('skills:[') || resourceId.startsWith('skills:["native",'))) {
    return false
  }
  if (policy.blocksDirectCustomization('agents') && resourceId.startsWith('agents:') && (!resourceId.startsWith('agents:[') || resourceId.startsWith('agents:["native",'))) {
    return false
  }
  if (policy.blocksDirectCustomization('hooks') && (resourceId.startsWith('hooks:@user-hooks/') || resourceId.startsWith('hooks:native/'))) {
    return false
  }
  if (
    policy.blocksDirectCustomization('mcp') &&
    (resourceId.startsWith('mcp:plugin:native/') ||
      resourceId.startsWith(`mcp:plugin:${USER_MCP_SOURCE}/`) ||
      resourceId.startsWith('mcp:direct/') ||
      suiteId?.startsWith('native/') === true ||
      suiteId?.startsWith(`${USER_MCP_SOURCE}/`) === true)
  ) {
    return false
  }
  return true
}

interface SessionExtensionOptions {
  ctx: Context
  dataRoot: string
  agentsRoot: string
  runtime: RuntimeReconciler
  hostLocale: { t: HostTranslate }
  /** Resolved schedule for re-reading a session whose inventory read did not land. */
  inventoryRetry?: InventoryRetryPolicy
  /** Enterprise policy filter applied to session-scoped MCP and hook mounts. */
  policyFilter?: () => RuntimePolicyFilter | undefined
}

/**
 * The prompt layer the preset manager lists.
 *
 * A preset can carry an output style and can only read the instruction chain, so the
 * inventory needs both reads. They arrive through a getter because the composition root
 * builds these services after this module: nothing calls it before a session asks.
 */
export interface PromptLayerPorts {
  /** The styles one workspace can choose from, and which one is chosen. */
  outputStyles(workspace: string): Promise<OutputStylesPayload>
  /** Make one style the workspace's choice. */
  selectStyle(workspace: string, styleId: string): Promise<unknown>
  /** The instruction chain the host would inject for one workspace. */
  instructions(workspace: string): Promise<InstructionsPayload>
}

interface SessionExtensionSources {
  catalog: Catalog
  panels: ReturnType<typeof createUserPanelStores>
  resources: ReturnType<typeof createPanelResources>
  readUserDeclarations: () => Promise<ExtensionSuiteCandidate[]>
  promptLayer?: () => PromptLayerPorts | undefined
}

interface SessionExtensions {
  mount(sources: SessionExtensionSources): void
  invalidate(invalidateDefaultSkills: () => void): void
  refresh(): Promise<void> | undefined
  commandRegistrations(): ReturnType<ScopedExtensionContributors['registrations']>
  roles: (parent?: unknown) => Promise<{ entries: Awaited<ReturnType<typeof projectAgentRoles>>; complete: boolean }>
  rolePresets():
    | {
        resolvePreset(workspace: string, selector: string): Promise<ExtensionSelection>
        reserveChildSelection(childId: string, selection: ExtensionSelection): () => void
      }
    | undefined
  session(): SuiteRouteSessionResolver | undefined
}

/** The catalog reads the settings Hooks page needs. */
type HooksOverviewCatalog = Pick<Catalog, 'enabledUserSuites' | 'installedOverview' | 'mcpStatus' | 'lspStatus'>

/**
 * The settings Hooks page's read: one row per declared command hook.
 *
 * `enabledUserSuites()` already carries the Agent layout root's synthetic hook
 * suite whenever it declares events, so this read lists that result as it
 * stands: the suite enters once and each declaration publishes one id.
 */
async function readHookRows(catalog: HooksOverviewCatalog, suites: readonly Suite[]): Promise<ExtensionResource[]> {
  const rows = await readExtensionInventory(
    {
      catalog: { overview: () => catalog.installedOverview(), mcpStatus: async () => catalog.mcpStatus(true), lspStatus: async () => catalog.lspStatus(true) },
      panels: { skills: { list: async () => [] }, commands: { list: async () => [] }, agents: { list: async () => [] } }
    },
    { projectSuites: suites }
  )
  return rows.filter(row => row.face === 'hooks')
}

export async function readHooksOverview(catalog: HooksOverviewCatalog): Promise<ExtensionHooksOverview> {
  return { rows: await readHookRows(catalog, await catalog.enabledUserSuites()) }
}

/** One dry run's resolved declaration: the command the catalog published, or the stable code that names why none resolved. */
export type HookDeclarationResolution = { command: string; timeoutSec?: number; suite: Suite } | { error: string }

/**
 * Resolve one dry run's declaration from the same rows the Hooks overview
 * publishes.
 *
 * The caller passes the suites to search, so a session's project hooks join
 * user and installed rows without changing how identity is built. The command
 * comes from the scanned declaration; the request carries identity only.
 * @param catalog - the catalog status reads the overview uses.
 * @param suites - the suites whose hook rows the lookup may match.
 * @param input - the declaration address from the client.
 * @returns the resolved command with its suite, or a stable error code.
 */
export async function resolveHookDeclaration(catalog: HooksOverviewCatalog, suites: readonly Suite[], input: ExtensionHookRunInput): Promise<HookDeclarationResolution> {
  const row = (await readHookRows(catalog, suites)).find(candidate => {
    const detail = candidate.detail
    return detail.kind === 'hook' && detail.sourceId === input.sourceId && detail.suiteId === input.suiteId && detail.event === input.event && detail.hookIndex === input.hookIndex
  })
  if (row === undefined) return { error: HOOK_RUN_UNKNOWN_DECLARATION }
  const detail = row.detail
  if (detail.kind !== 'hook' || detail.command === undefined || detail.hookIndex === undefined) return { error: HOOK_RUN_NO_COMMAND }
  const suite = suites.find(candidate => candidate.sourceId === input.sourceId && candidate.id === input.suiteId)
  if (suite === undefined) return { error: HOOK_RUN_UNKNOWN_DECLARATION }
  return { command: detail.command, ...(detail.timeoutSec === undefined ? {} : { timeoutSec: detail.timeoutSec }), suite }
}

/**
 * Create the stable readers before catalog initialization. Mount only after its sources are loaded.
 * Call mount once. Host injection owns start and disposal; construction registers nothing.
 */
export function createSessionExtensions({ ctx, dataRoot, runtime, hostLocale, inventoryRetry, policyFilter }: SessionExtensionOptions): SessionExtensions {
  let extensionPresets: ExtensionRuntime | undefined
  let scopedContributors: ScopedExtensionContributors | undefined
  let selectedRoleSuites: ((agent: Agent) => Promise<Suite[]>) | undefined
  let suiteSession: SuiteRouteSessionResolver | undefined
  let listRoles: (parent?: unknown) => Promise<{ entries: Awaited<ReturnType<typeof projectAgentRoles>>; complete: boolean }> = async () => ({
    entries: [],
    complete: false
  })

  const mount = ({ catalog, panels, resources, readUserDeclarations, promptLayer }: SessionExtensionSources): void => {
    ctx.inject(['agents', 'sessions', 'sessionQuery', 'tools'], hostCtx => {
      const eligible = (agent: Agent): boolean => {
        const cwd = agent.session.header.cwd
        return typeof cwd === 'string' && isAbsolute(cwd)
      }
      const gates = new Map<Agent, ExtensionToolGates>()
      const attachGate = (agent: Agent): ExtensionToolGates | undefined => {
        // An ineligible agent is never gated: the service does not own an agent
        // whose workspace it cannot even read.
        if (!eligible(agent)) return undefined
        const mounted = gates.get(agent)
        if (mounted) return mounted
        const gate = attachExtensionToolGates(
          agent,
          {
            mcpTools: () => [...runtime.mcpToolOwnership(), ...(scopedContributors?.toolOwnership(agent) ?? [])],
            mcpServerOwners: () => [...runtime.mcpServerOwners(), ...(scopedContributors?.serverOwners(agent) ?? [])],
            allowsMcpTool: toolName => runtime.allowsMcpTool(toolName) && (scopedContributors?.allowsMcpTool(agent, toolName) ?? true),
            lspProviders: () => runtime.lsp.providerOwnership(),
            ownsLspTool: () => runtime.lsp.ownsTool()
          },
          {
            ready: candidate => extensionRuntime.ready(candidate),
            allows: (candidate, resourceId, suiteId) =>
              extensionRuntime.allows(candidate, resourceId, suiteId) && policyAllowsDirectResource(policyFilter?.(), resourceId, suiteId),
            // A pending catalog read denies every managed capability, and the
            // model's failure reason must say so rather than telling it to ask
            // the user to enable a resource that is already enabled.
            denialReason: candidate => extensionRuntime.denialReason(candidate)
          }
        )
        gates.set(agent, gate)
        return gate
      }
      // One reader per workspace, not per agent: the reader's only session-varying
      // input is the project directory, and it owns the panel row caches that
      // absorb repeated scans.
      const projectReaders = createProjectReaderCache(workspace => createProjectExtensionResources(catalog, panels, workspace))
      const getProjectReader = (agent: Agent): ReturnType<typeof createProjectExtensionResources> => projectReaders.reader(extensionWorkspace(agent))
      const pendingSelections = new Map<Agent, ExtensionSelection>()
      const readCandidates = async (agent: Agent): Promise<ExtensionSuiteCandidate[]> => {
        const [user, project] = await Promise.all([readUserDeclarations(), catalog.readProjectCatalog(extensionWorkspace(agent))])
        return [...user, ...(await readExtensionSuiteDeclarations(project.enabledSuites))]
      }
      const selectedSuites = async (agent: Agent, selection?: ExtensionSelection) => {
        const chosen = selection ?? pendingSelections.get(agent) ?? extensionRuntime.state.read(agent)?.selection
        if (!chosen) return []
        const projected = projectExtensionSuites(await readCandidates(agent), chosen).map(row => row.suite)
        const policy = policyFilter?.()
        if (policy === undefined) return projected
        return projected.flatMap(suite => {
          if (policy.blockedReason(suite.sourceId, suite.id) !== undefined) return []
          const direct = isDirectCustomizationSuite(suite)
          const blockHooks = (direct && policy.blocksDirectCustomization('hooks')) || !policy.allowsHooksForSuite(suite.sourceId)
          const blockMcp = direct && policy.blocksDirectCustomization('mcp')
          const blockSkills = direct && policy.blocksDirectCustomization('skills')
          const blockAgents = direct && policy.blocksDirectCustomization('agents')
          if (!blockHooks && !blockMcp && !blockSkills && !blockAgents) return [suite]
          const copy: Suite = {
            ...suite,
            activeSurfaces: {
              ...suite.activeSurfaces,
              ...(blockHooks ? { hooks: false } : {}),
              ...(blockMcp ? { mcp: false } : {}),
              ...(blockSkills ? { skills: false } : {}),
              ...(blockAgents ? { agents: false } : {})
            },
            ...(blockSkills ? { skills: [] } : {}),
            ...(blockAgents && suite.resources !== undefined ? { resources: { ...suite.resources, agents: [] } } : {})
          }
          if (blockHooks) delete copy.hooks
          if (blockMcp) delete copy.mcp
          if (blockSkills) delete copy.systemPrompt
          return [copy]
        })
      }
      const extensionRuntime = new ExtensionRuntime(hostCtx, {
        dataRoot,
        // A preset that carries an output style applies it here: the surface selection
        // cannot, because a style is one choice rather than an on/off row.
        ...(promptLayer === undefined
          ? {}
          : {
              applyOutputStyle: async (agent: Agent, styleId: string) => {
                const layer = promptLayer()
                const workspace = agent.session.header.cwd
                if (layer === undefined || typeof workspace !== 'string' || !isAbsolute(workspace)) return
                await layer.selectStyle(workspace, styleId)
              }
            }),
        ...(inventoryRetry === undefined ? {} : { inventoryRetry }),
        // Only an agent with a real absolute workspace is governed. Every other
        // agent keeps the host's own lifecycle: no selection, no gate, no delay.
        eligible,
        // One reader per agent: it owns panel stores whose row caches must survive
        // across reads, so every caller shares the same instance.
        inventory: async agent => {
          const project = getProjectReader(agent)
          const [projectSuites, candidates, lspDisabledIds] = await Promise.all([project.suites(), readCandidates(agent), loadDisabledLspServers(dataRoot)])
          const listedSuites = [...projectSuites, ...candidates.map(row => row.suite).filter(suite => suite.sourceId === '@user-hooks' || suite.sourceId === USER_MCP_SOURCE)]
          // Hook rows search one more list than the suite rows: an installed
          // user-dimension suite publishes no hook row of its own, so the
          // manager lists its declarations beside the project and @user-hooks
          // ones. The list stays separate from projectSuites, so project owner
          // addressing is unaffected.
          const hookSuites = dedupeSuites([...projectSuites, ...candidates.map(row => row.suite).filter(suite => suite.dimension === 'user')])
          const mcpOverrides = await catalog.allMcpOverrides(candidates.map(row => row.suite))
          return readExtensionInventory(
            {
              catalog: {
                overview: () => catalog.installedOverview(),
                mcpStatus: async () => {
                  const [global, local] = await Promise.all([catalog.mcpStatus(true), project.mcpStatus()])
                  return { ...global, entries: [...global.entries, ...local.entries] }
                },
                lspStatus: async () => {
                  const [global, local] = await Promise.all([catalog.lspStatus(true), project.lspStatus()])
                  return { ...global, entries: [...global.entries, ...local.entries] }
                }
              },
              panels: Object.fromEntries(
                (['skills', 'commands', 'agents'] as const).map(kind => [
                  kind,
                  { list: async () => [...(await resources[kind].list(true)), ...(await project.panels[kind].list(true))] }
                ])
              ) as Parameters<typeof readExtensionInventory>[0]['panels'],
              ...(() => {
                const layer = promptLayer?.()
                const workspace = agent.session.header.cwd
                if (layer === undefined || typeof workspace !== 'string' || !isAbsolute(workspace)) return {}
                return {
                  outputStyles: () => layer.outputStyles(workspace),
                  instructions: () => layer.instructions(workspace)
                }
              })()
            },
            { projectSuites: listedSuites, hookSuites, candidates, mcpOverrides, lspDisabledIds, sessionId: agent.id, mcpSessionControl: true }
          )
        },
        // The settings Hooks tab: hook declarations belong to the user Agent
        // layout root. Installed suites' declared hooks join them: the page
        // shows both sources, provenance on every row. The same
        // readExtensionInventory fan-out produces the rows the manager's Hooks
        // tab renders, so both surfaces agree on identity and support verdicts.
        hooksOverview: () => readHooksOverview(catalog),
        // The dry run resolves the declaration from the catalog, then runs it in the
        // home directory. A named session only widens the lookup to that workspace's
        // project hooks; it never supplies the run directory.
        hookRun: async input => {
          // A dry run executes a declared command, so it may only reach a suite the
          // user actually enabled. `enabledSuites` is what every other surface reads,
          // and a checked-in but disabled suite is exactly the case where running its
          // command would be a surprise.
          const suites = [...(await catalog.enabledUserSuites())]
          if (input.sessionId !== undefined) {
            const agent = hostCtx.agents.get(SessionId(input.sessionId))
            const cwd = agent?.session.header.cwd
            if (typeof cwd === 'string' && isAbsolute(cwd)) suites.push(...(await catalog.readProjectCatalog(cwd)).enabledSuites)
          }
          const resolved = await resolveHookDeclaration(catalog, suites, input)
          if ('error' in resolved) return hookRunFailure(resolved.error)
          const policy = policyFilter?.()
          if (
            policy !== undefined &&
            (policy.blockedReason(resolved.suite.sourceId, resolved.suite.id) !== undefined ||
              (isDirectCustomizationSuite(resolved.suite) && policy.blocksDirectCustomization('hooks')) ||
              !policy.allowsHooksForSuite(resolved.suite.sourceId))
          ) {
            return hookRunFailure('Blocked by enterprise policy')
          }
          const shell = hookRunShellOf(shellSeamOf(hostCtx))
          if (shell === undefined) return hookRunFailure(HOOK_RUN_SHELL_UNAVAILABLE)
          const root = pluginRootOf(resolved.suite)
          const data = root === undefined ? undefined : suiteDataDir(dataRoot, resolved.suite.sourceId, resolved.suite.id)
          const env = pluginPathEnvironment({
            ...(root === undefined ? {} : { root }),
            ...(data === undefined ? {} : { data }),
            projectDir: homedir()
          })
          return runHookDryRun(shell, resolved.command, {
            event: input.event,
            ...(resolved.timeoutSec === undefined ? {} : { timeoutSec: resolved.timeoutSec }),
            ...(Object.keys(env).length === 0 ? {} : { env })
          })
        },
        // A session change touches that session only: its own contributions and its
        // own gate. The global pipeline belongs to catalog changes, which the change
        // hook drives for every agent.
        applySelection: async (agent, selection) => {
          pendingSelections.set(agent, selection)
          let receipt: Awaited<ReturnType<typeof runtime.stageSessionDemand>> | undefined
          try {
            const [candidates, globalSuites, suites] = await Promise.all([readUserDeclarations(), catalog.enabledUserSuites(), selectedSuites(agent, selection)])
            // Seed only: this read belongs to one session, and publishing it as
            // the process-wide authority would let it narrow what every other
            // session still has mounted. The catalog pipeline owns replacement.
            runtime.ensureCatalogAuthority(candidates, globalSuites)
            const shared = suites.filter(suite => suite.dimension === 'user')
            receipt = await runtime.stageSessionDemand(
              agent,
              shared,
              selection.enabledIds.filter(id => id.startsWith('lsp:direct/')).map(id => id.slice(4))
            )
            attachGate(agent)?.refresh()
            await contributors.reconcile(agent, selection)
            return receipt
          } catch (error) {
            try {
              await receipt?.rollback()
            } catch (cleanupError) {
              ctx.logger.warn(String(cleanupError))
            }
            throw error
          } finally {
            pendingSelections.delete(agent)
          }
        },
        committed: agent => {
          contributors.committed(agent)
          attachGate(agent)?.refresh()
        },
        ready: async (agent, source) => {
          if (!eligible(agent)) return
          attachGate(agent)?.refresh()
          if (!extensionRuntime.ready(agent)) return
          await contributors.ready(agent, source)
        }
      })
      const contributors = new ScopedExtensionContributors({
        mcpMounts: (mountCtx, root) => {
          const port = createMcpMount(mountCtx, root)
          if (policyFilter === undefined) return port
          port.setPolicyFilter?.(policyFilter)
          return {
            ...port,
            reconcile: suites => {
              const policy = policyFilter()
              return port.reconcile(policy?.blocksDirectCustomization('mcp') ? suites.filter(suite => !isDirectCustomizationSuite(suite)) : suites)
            }
          }
        },
        dataRoot,
        catalog,
        // Resolved lazily: the seam reader below is declared later in this scope,
        // and the agents fiber can activate before that declaration runs.
        shell: () => shellSeamOf(ctx),
        allows: (agent, resourceId, suiteId) => extensionRuntime.allows(agent, resourceId, suiteId) && policyAllowsDirectResource(policyFilter?.(), resourceId, suiteId),
        registrationAllows: (agent, resourceId) => extensionRuntime.registrationAllows(agent, resourceId) && policyAllowsDirectResource(policyFilter?.(), resourceId),
        panels,
        suites: agent => selectedSuites(agent),
        hostContext: hostCtx,
        t: key => hostLocale.t(key)
      })
      scopedContributors = contributors
      selectedRoleSuites = agent => selectedSuites(agent)
      hostCtx.on('agent/disposed', ({ agent }) => {
        gates.get(agent)?.dispose()
        gates.delete(agent)
        // A workspace reader is shared, so it outlives the first session that
        // leaves one. Releasing it only when no other agent names the workspace
        // keeps the scan for the sessions still reading it.
        const workspace = extensionWorkspace(agent)
        projectReaders.release(
          workspace,
          hostCtx.agents.list().some(candidate => candidate !== agent && extensionWorkspace(candidate) === workspace)
        )
        pendingSelections.delete(agent)
        void runtime.releaseSessionDemand(agent).catch(error => ctx.logger.warn(String(error)))
        void contributors.dispose(agent).catch(error => ctx.logger.warn('extension disposal: ' + String(error)))
      })
      // The route resolver shares the very same per-agent reader as the inventory,
      // so a detail read and an inventory read never build two panel caches.
      suiteSession = {
        agent: sessionId => hostCtx.agents.get(SessionId(sessionId)),
        project: getProjectReader
      }
      hostCtx.effect(
        () => () => {
          projectReaders.clear()
        },
        'dsh-agent-plugins-market: project readers'
      )
      hostCtx.inject(['webServer', 'loader'], webCtx => {
        webCtx.effect(
          () => mountExtensionPresetRoutes(webCtx as unknown as Parameters<typeof mountExtensionPresetRoutes>[0], extensionRuntime),
          'dsh-agent-plugins-market: extension preset routes'
        )
      })
      hostCtx.effect(() => {
        extensionPresets = extensionRuntime
        for (const agent of hostCtx.agents.list()) attachGate(agent)
        void extensionRuntime.start().catch(error => {
          ctx.logger?.warn?.('[dsh-agent-plugins-market] extension presets: ' + (error instanceof Error ? error.message : String(error)))
        })
        return async () => {
          if (extensionPresets === extensionRuntime) extensionPresets = undefined
          if (scopedContributors === contributors) scopedContributors = undefined
          await extensionRuntime.dispose()
          await contributors.disposeAll()
          for (const gate of gates.values()) gate.dispose()
          gates.clear()
        }
      }, 'dsh-agent-plugins-market: extension presets')
    })
    listRoles = async (parent?: unknown) => {
      const agent = parent as Agent | undefined
      // "Not ready" is not "no roles": the extension runtime may still be
      // initializing or recovering, so an empty answer must not replace the
      // published catalog. A read failure propagates for the same reason, and
      // the catalog publisher turns both into "no new information".
      if (!agent || !extensionPresets?.ready(agent)) return { entries: [], complete: false }
      const blocksDirectAgents = policyFilter?.()?.blocksDirectCustomization('agents') === true
      const user = blocksDirectAgents
        ? []
        : (await resources.agents.list(true))
            .filter(entry => entry.origin === 'user' && extensionPresets?.allows(agent, 'agents:' + (entry.id ?? entry.name)))
            .map(entry => ({ ...entry, title: entry.name, name: entry.id ?? entry.name, selectionEnabled: true }))
      const project = await projectAgentRoles(catalog, parent, {
        suites: () => selectedRoleSuites?.(agent) ?? Promise.resolve([]),
        selected: role => extensionPresets?.allows(agent, 'agents:' + role.name) === true
      })
      return { entries: [...user, ...project], complete: true }
    }
  }

  return {
    mount,
    /** Preserve revocation before default-provider invalidation and contributor refresh. */
    invalidate(invalidateDefaultSkills: () => void): void {
      extensionPresets?.invalidate()
      invalidateDefaultSkills()
      scopedContributors?.invalidateAll()
    },
    refresh: (): Promise<void> | undefined => extensionPresets?.refreshAll(),
    commandRegistrations: () => scopedContributors?.registrations() ?? [],
    roles: (parent?: unknown) => listRoles(parent),
    rolePresets: () => {
      const active = extensionPresets
      if (active === undefined) return undefined
      return {
        resolvePreset: (workspace: string, selector: string) => active.resolveRolePreset(workspace, selector),
        reserveChildSelection: (childId: string, selection: ExtensionSelection) => active.reserveChildSelection(childId, selection)
      }
    },
    session: (): SuiteRouteSessionResolver | undefined => suiteSession
  }
}
