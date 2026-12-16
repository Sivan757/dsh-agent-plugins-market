/**
 * `market-agent-roles` component: `subagent_role` delegation tool and subagent
 * role catalog projection. Reads session-scoped roles when `market-presets` is
 * active, or falls back to global user/suite roles when `market-presets` is off.
 */
import type { Context } from '@deepseek-ai/cordis'
import { mountAgentRoleTool, projectAgentRoles } from '../../../market-runtime/src/index.js'
import { marketCoreOf } from '../core-service.js'

export const name = 'dsh-agent-plugins-market/agent-roles'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  ctx.effect(() => core.registerCapability('agentRoles'), 'market-agent-roles: capability')

  const listRoles = async (parent?: unknown) => {
    const presets = core.presets()
    if (presets !== undefined) return presets.roles(parent)
    const user = (await core.resources.agents.list(true))
      .filter(entry => entry.origin === 'user')
      .map(entry => ({ ...entry, title: entry.name, name: entry.id ?? entry.name, selectionEnabled: true }))
    const project = await projectAgentRoles(core.catalog, parent, {
      suites: () => core.catalog.enabledUserSuites(),
      selected: () => true
    })
    return { entries: [...user, ...project], complete: true }
  }

  ctx.inject(['tools', 'llm', 'subagents', 'agents', 'systemPrompt'], hostCtx => {
    hostCtx.effect(() => mountAgentRoleTool(hostCtx, listRoles, { extensionPresets: () => core.presets()?.rolePresets() }), 'market-agent-roles: tool')
  })
}
