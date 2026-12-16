import z from '@deepseek-ai/schemastery'
import { MARKET_SETTINGS_DEFAULTS } from '../../../market-contracts/src/contracts/settings.js'

/**
 * Schema of the market settings namespace: the core switches this plugin's config
 * card serves, with the defaults declared to the host. The values themselves
 * belong to {@link MARKET_SETTINGS_DEFAULTS}; this schema states them, it does
 * not own them.
 */
export const MarketSettingsFields = {
  scanProjectLayouts: z.boolean().default(MARKET_SETTINGS_DEFAULTS.scanProjectLayouts),
  downloadRegion: z.union([z.const('auto'), z.const('global'), z.const('china')]).default(MARKET_SETTINGS_DEFAULTS.downloadRegion)
} as const

export const MarketSettingsSchema = z.object(MarketSettingsFields)
