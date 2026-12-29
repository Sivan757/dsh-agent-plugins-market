/**
 * `market-assistant` component: conversational `agent_plugins_manage` and `agent_plugins_author`
 * tools, `tools/pre-execute` approval gate, and AI preset/diagnosis draft HTTP routes.
 */
import { homedir } from 'node:os'
import { isAbsolute } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { pluginPathEnvironment, pluginRootOf, suiteDataDir } from '../../../market-catalog/src/index.js'
import { loadDisabledLspServers } from '../../../market-lsp/src/index.js'
import {
  HOOK_RUN_SHELL_UNAVAILABLE,
  OutputStyleService,
  hookRunFailure,
  hookRunShellOf,
  isDirectCustomizationSuite,
  mountAgentPluginsSkill,
  mountMarketAssistantTools,
  mountMarketAuthorTool,
  mountMarketToolApproval,
  runHookDryRun,
  shellSeamOf,
  type MarketAssistantPorts,
  type MarketAuthorPorts
} from '../../../market-runtime/src/index.js'
import { createAiDiagnoseService } from '../application/ai-diagnose.js'
import { createAiPresetService } from '../application/ai-preset.js'
import { readExtensionInventory } from '../application/extension-inventory.js'
import { INSTRUCTION_LIMITS, deleteInstruction, readInstructions, saveInstruction } from '../application/instructions.js'
import { appendUserHook } from '../application/user-hooks-writer.js'
import { marketCoreOf } from '../core-service.js'
import { createLlmDraftPort } from '../platform/llm-draft.js'
import { mountAiDraftRoutes } from '../routes-ai.js'
import { readHooksOverview, resolveHookDeclaration } from '../session-extension.js'

export const name = 'dsh-agent-plugins-market/assistant'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  ctx.effect(() => core.registerCapability('assistant'), 'market-assistant: capability')

  const styleWriter = new OutputStyleService(core.dataRoot, core.agentsRoot)

  const assistantPorts: MarketAssistantPorts = {
    agentsRoot: core.agentsRoot,
    defaultWorkspace: process.cwd(),
    overview: () => core.catalog.overview(),
    suiteDetail: (sourceId, suiteId, projectCwd) => core.catalog.suiteDetail(sourceId, suiteId, projectCwd),
    unmanagedSources: () => core.catalog.unmanagedSources(),
    addSource: input => core.catalog.addSource(input),
    removeSource: (sourceId, deleteCheckout) => core.catalog.removeSource(sourceId, deleteCheckout),
    refreshSource: sourceId => core.catalog.refreshSource(sourceId),
    install: (sourceId, pluginId) => core.catalog.install(sourceId, pluginId),
    uninstall: (sourceId, pluginId) => core.catalog.uninstall(sourceId, pluginId),
    setEnabled: (sourceId, pluginId, enabled) => core.catalog.setEnabled(sourceId, pluginId, enabled),
    listPresets: workspace => core.presetStore.read(workspace),
    savePreset: async (workspace, input) => {
      const library = await core.presetStore.read(workspace)
      return core.presetStore.create(workspace, library.revision, input)
    },
    updatePreset: (workspace, expectedRevision, id, input) => core.presetStore.update(workspace, expectedRevision, id, input),
    deletePreset: (workspace, expectedRevision, id) => core.presetStore.delete(workspace, expectedRevision, id),
    setDefaultPreset: (workspace, expectedRevision, id) => core.presetStore.setDefault(workspace, expectedRevision, id),
    selectSessionPreset: async input => {
      const presets = core.presets()
      if (presets?.selectSession === undefined) {
        throw new Error('session preset selection requires an active market-presets runtime handle')
      }
      await presets.selectSession(input.sessionId, input.expectedRevision, input.presetId)
    },
    inventory: async workspace => {
      const layer = core.promptLayer()
      const [candidates, mcpOverrides, lspDisabledIds] = await Promise.all([core.readUserDeclarations(), core.catalog.allMcpOverrides(), loadDisabledLspServers(core.dataRoot)])
      return readExtensionInventory(
        {
          catalog: {
            overview: () => core.catalog.installedOverview(),
            mcpStatus: () => core.catalog.mcpStatus(true),
            lspStatus: () => core.catalog.lspStatus(true)
          },
          panels: core.resources,
          outputStyles: () => layer.outputStyles(workspace),
          instructions: () => layer.instructions(workspace)
        },
        { candidates, mcpOverrides, lspDisabledIds }
      )
    }
  }

  const authorPorts: MarketAuthorPorts = {
    agentsRoot: core.agentsRoot,
    defaultWorkspace: process.cwd(),
    panels: core.resources,
    notifyPanelsChanged: () => core.catalog.notifyPanelsChanged(),
    outputStyles: workspace => core.promptLayer().outputStyles(workspace),
    selectOutputStyle: (workspace, styleId) => core.promptLayer().selectStyle(workspace, styleId),
    saveUserOutputStyle: async (workspace, styleName, description, body) => {
      await styleWriter.saveUserStyle(styleName, description, body)
      await core.promptLayer().outputStyles(workspace)
    },
    removeUserOutputStyle: async (workspace, styleName) => {
      const before = await core.promptLayer().outputStyles(workspace)
      await styleWriter.removeUserStyle(workspace, styleName)
      if (before.selected === `user:${styleName}`) {
        await core.promptLayer().selectStyle(workspace, '')
      } else {
        await core.promptLayer().outputStyles(workspace)
      }
    },
    readInstructions: (workspace, scope) => readInstructions(workspace, INSTRUCTION_LIMITS, scope),
    saveInstruction: (workspace, input) => saveInstruction(workspace, input, INSTRUCTION_LIMITS),
    deleteInstruction: (workspace, input) => deleteInstruction(workspace, input, INSTRUCTION_LIMITS),
    readHooksOverview: () => readHooksOverview(core.catalog),
    appendUserHook: async entry => {
      const file = await appendUserHook(core.agentsRoot, entry)
      await core.catalog.notifyPanelsChanged()
      return file
    },
    runHookDryRun: async input => {
      const suites = [...(await core.catalog.enabledUserSuites())]
      const sessionCwd = input.sessionId ? core.presets()?.session()?.agent(input.sessionId)?.session.header.cwd : undefined
      if (typeof sessionCwd === 'string' && isAbsolute(sessionCwd)) {
        suites.push(...(await core.catalog.readProjectCatalog(sessionCwd)).enabledSuites)
      }
      const resolved = await resolveHookDeclaration(core.catalog, suites, input)
      if ('error' in resolved) return hookRunFailure(resolved.error)
      const policy = core.policyFilter()
      const blocked =
        policy !== undefined &&
        (policy.blockedReason(resolved.suite.sourceId, resolved.suite.id) !== undefined ||
          (isDirectCustomizationSuite(resolved.suite) && policy.blocksDirectCustomization('hooks')) ||
          !policy.allowsHooksForSuite(resolved.suite.sourceId))
      if (blocked) return hookRunFailure('Blocked by enterprise policy')
      const shell = hookRunShellOf(shellSeamOf(ctx))
      if (shell === undefined) return hookRunFailure(HOOK_RUN_SHELL_UNAVAILABLE)
      const root = pluginRootOf(resolved.suite)
      const data = root === undefined ? undefined : suiteDataDir(core.dataRoot, resolved.suite.sourceId, resolved.suite.id)
      const env = pluginPathEnvironment({ ...(root === undefined ? {} : { root }), ...(data === undefined ? {} : { data }), projectDir: homedir() })
      return runHookDryRun(shell, resolved.command, {
        event: input.event,
        ...(resolved.timeoutSec === undefined ? {} : { timeoutSec: resolved.timeoutSec }),
        ...(Object.keys(env).length === 0 ? {} : { env })
      })
    },
    mcpStatus: installedOnly => core.catalog.mcpStatus(installedOnly),
    serverConfig: (kind, id) => core.catalog.serverConfig(kind, id),
    saveServerConfig: (kind, id, config, policy) => core.catalog.saveServerConfig(kind, id, config, policy),
    validateMcpServer: (name, config) => core.catalog.validateMcpServer(name, config),
    addMcpServer: (name, config) => core.catalog.addMcpServer(name, config),
    removeMcpServer: name => core.catalog.removeMcpServer(name),
    setMcpOverride: (sourceId, suiteId, serverKey, override) => core.catalog.setMcpOverride(sourceId, suiteId, serverKey, override),
    setMcpServerEnabled: (suiteKey, serverKey, enabled) => core.catalog.setMcpServerEnabled(suiteKey, serverKey, enabled),
    setMcpServerToolEnabled: (suiteKey, serverKey, tool, enabled) => core.catalog.setMcpServerToolEnabled(suiteKey, serverKey, tool, enabled),
    restartMcpServer: serverName => core.catalog.restartMcpServer(serverName),
    probeMcpServer: serverName => core.catalog.probeMcpServer(serverName),
    lspStatus: installedOnly => core.catalog.lspStatus(installedOnly),
    lspServers: () => core.catalog.lspServers(),
    addLspServer: (serverName, config) => core.catalog.addLspServer(serverName, config),
    setLspServerEnabled: (id, enabled) => core.catalog.setLspServerEnabled(id, enabled),
    restartLspServers: id => core.catalog.restartLspServers(id),
    removeDirectLspServer: async serverName => {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(serverName)) throw new Error('invalid LSP server name')
      const servers = await core.catalog.lspServers()
      if (!Object.hasOwn(servers, serverName)) throw new Error(`LSP server "${serverName}" not found`)
      const remaining = Object.fromEntries(
        Object.entries(servers)
          .filter(([key]) => key !== serverName)
          .map(([key, { key: _ignored, ...config }]) => [key, config])
      )
      await core.catalog.setLspServers({ lspServers: remaining })
    }
  }

  ctx.inject(['tools'], toolsCtx => {
    toolsCtx.effect(() => mountMarketAssistantTools(toolsCtx, assistantPorts), 'market-assistant: agent_plugins_manage tool')
    toolsCtx.effect(() => mountMarketAuthorTool(toolsCtx, authorPorts), 'market-assistant: agent_plugins_author tool')
    toolsCtx.effect(() => mountMarketToolApproval(toolsCtx), 'market-assistant: tool approval gate')
  })

  ctx.inject(['skills'], skillsCtx => {
    skillsCtx.effect(() => mountAgentPluginsSkill(skillsCtx), 'market-assistant: /agent-plugins skill')
  })

  ctx.inject(['webServer', 'loader'], hostCtx => {
    const draftPort = createLlmDraftPort(hostCtx)
    hostCtx.effect(
      () =>
        mountAiDraftRoutes(hostCtx, {
          presets: createAiPresetService(draftPort),
          diagnose: createAiDiagnoseService(draftPort),
          catalogue: { overview: () => core.catalog.overview() },
          logger: ctx.logger
        }),
      'market-assistant: ai draft routes'
    )
  })
}
