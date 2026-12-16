/**
 * `market-assistant` component: conversational `market_manage` tool and AI
 * preset/diagnosis draft HTTP routes.
 */
import type { Context } from '@deepseek-ai/cordis'
import { mountMarketAssistantTools, type MarketAssistantPorts } from '../../../market-runtime/src/index.js'
import { createAiDiagnoseService } from '../application/ai-diagnose.js'
import { createAiPresetService } from '../application/ai-preset.js'
import { marketCoreOf } from '../core-service.js'
import { createLlmDraftPort } from '../platform/llm-draft.js'
import { mountAiDraftRoutes } from '../routes-ai.js'

export const name = 'dsh-agent-plugins-market/assistant'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  ctx.effect(() => core.registerCapability('assistant'), 'market-assistant: capability')

  const assistantPorts: MarketAssistantPorts = {
    agentsRoot: core.agentsRoot,
    defaultWorkspace: process.cwd(),
    overview: () => core.catalog.overview(),
    addSource: input => core.catalog.addSource(input),
    refreshSource: sourceId => core.catalog.refreshSource(sourceId),
    install: (sourceId, pluginId) => core.catalog.install(sourceId, pluginId),
    setEnabled: (sourceId, pluginId, enabled) => core.catalog.setEnabled(sourceId, pluginId, enabled),
    createPersonalResource: async input => {
      const store = input.kind === 'skill' ? core.resources.skills : input.kind === 'command' ? core.resources.commands : core.resources.agents
      const created = await store.create(input.name, input.markdown)
      await core.catalog.notifyPanelsChanged()
      return { path: created.path, name: created.name }
    },
    mcpStatus: installedOnly => core.catalog.mcpStatus(installedOnly),
    listPresets: workspace => core.presetStore.read(workspace),
    savePreset: async (workspace, input) => {
      const library = await core.presetStore.read(workspace)
      return core.presetStore.create(workspace, library.revision, input)
    }
  }

  ctx.inject(['tools'], toolsCtx => {
    toolsCtx.effect(() => mountMarketAssistantTools(toolsCtx, assistantPorts), 'market-assistant: market_manage tool')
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
