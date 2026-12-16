/**
 * `market-auto-update` component: periodic background refresh of configured
 * market sources with a live-configurable polling interval.
 */
import type { Context, Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cosmokit'
import z from '@deepseek-ai/schemastery'
import { AUTO_UPDATE_SETTINGS_DEFAULTS, narrowAutoUpdateIntervalHours, type AutoUpdateIntervalHours } from '../../../market-contracts/src/contracts/settings.js'
import { SourceAutoUpdater } from '../../../market-runtime/src/index.js'
import { marketCoreOf } from '../core-service.js'

export const name = 'dsh-agent-plugins-market/auto-update'
export const inject = ['marketCore']

export interface Config {
  intervalHours: Volatile<AutoUpdateIntervalHours | undefined>
}

export const Config = z.object({
  intervalHours: z
    .union([z.const(6), z.const(12), z.const(24)])
    .default(AUTO_UPDATE_SETTINGS_DEFAULTS.intervalHours)
    .volatile()
})

export function apply(
  ctx: Context,
  config: Config = {
    intervalHours: { get: () => undefined }
  }
): void {
  const core = marketCoreOf(ctx)
  const intervalMs = (): number => narrowAutoUpdateIntervalHours(config.intervalHours.get()) * 60 * 60 * 1000
  const updater = new SourceAutoUpdater(ctx, () => core.catalog.refreshSource(), intervalMs())
  updater.setEnabled(true)

  const offVolatile = ctx.on('loader/volatile-update' as Parameters<Context['on']>[0], () => {
    updater.setIntervalMs(intervalMs())
  })

  ctx.effect(() => core.registerCapability('autoUpdate'), 'market-auto-update: capability')
  ctx.effect(
    () => () => {
      offVolatile()
      return updater.dispose()
    },
    'market-auto-update: lifecycle'
  )
}
