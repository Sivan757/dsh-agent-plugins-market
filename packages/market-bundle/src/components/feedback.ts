/**
 * `market-feedback` component: optional `report_market_issue` feedback tool
 * carrying redacted diagnostic snapshots.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { HostLocaleKey } from '../../../market-runtime/src/index.js'
import { marketCoreOf } from '../core-service.js'
import { mountFeedbackTool } from '../platform/feedback-tool.js'

export const name = 'dsh-agent-plugins-market/feedback'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  ctx.effect(() => core.registerCapability('feedback'), 'market-feedback: capability')

  ctx.inject(['tools'], toolsCtx => {
    const dispose = mountFeedbackTool(
      toolsCtx,
      core.dataRoot,
      (key, params) => core.hostLocale.t(key as HostLocaleKey, params),
      () => core.collectDiagnostics()
    )
    if (dispose) toolsCtx.effect(() => dispose, 'market-feedback: tool')
  })
}
