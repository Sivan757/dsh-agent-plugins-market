/**
 * `market-presets` component: session-scoped extension presets, per-agent
 * contributors, tool gates, and preset HTTP routes.
 */
import type { Context } from '@deepseek-ai/cordis'
import { marketCoreOf } from '../core-service.js'
import { createSessionExtensions } from '../session-extension.js'

export const name = 'dsh-agent-plugins-market/presets'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  const sessionExtensions = createSessionExtensions({
    ctx,
    dataRoot: core.dataRoot,
    agentsRoot: core.agentsRoot,
    runtime: core.runtime,
    hostLocale: core.hostLocale,
    inventoryRetry: core.inventoryRetry,
    policyFilter: core.policyFilter
  })

  sessionExtensions.mount({
    catalog: core.catalog,
    panels: core.panels,
    resources: core.resources,
    readUserDeclarations: () => core.readUserDeclarations(),
    promptLayer: () => core.promptLayer()
  })

  ctx.effect(
    () =>
      core.registerPresets({
        invalidate: invalidateDefaultSkills => sessionExtensions.invalidate(invalidateDefaultSkills),
        refresh: () => sessionExtensions.refresh(),
        commandRegistrations: () => sessionExtensions.commandRegistrations(),
        roles: parent => sessionExtensions.roles(parent),
        rolePresets: () => sessionExtensions.rolePresets(),
        session: () => sessionExtensions.session()
      }),
    'market-presets: registration'
  )
}
