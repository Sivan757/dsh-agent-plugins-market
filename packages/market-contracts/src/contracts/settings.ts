/**
 * Browser-safe settings contract of the market components: component ids,
 * live capability flags, core settings, auto-update interval settings, and
 * resolved readers for untrusted settings documents.
 *
 * @module contracts/settings
 */

/** Settings namespace registered by the core plugin entry. */
export const MARKET_SETTINGS_NAMESPACE = 'dsh-agent-plugins-market'

/** Row ids declared in `cordis.patch.yml` for the bundle's components. */
export const MARKET_COMPONENT_IDS = {
  core: 'dsh-agent-plugins-market',
  presets: 'market-presets',
  agentRoles: 'market-agent-roles',
  translation: 'market-translation',
  assistant: 'market-assistant',
  autoUpdate: 'market-auto-update',
  feedback: 'market-feedback'
} as const

/** Settings namespace registered by the background source-update component. */
export const AUTO_UPDATE_SETTINGS_NAMESPACE = MARKET_COMPONENT_IDS.autoUpdate

/** Live enablement state of the bundle's toggleable components. */
export interface MarketCapabilities {
  presets: boolean
  agentRoles: boolean
  translation: boolean
  assistant: boolean
  autoUpdate: boolean
  feedback: boolean
}

/** Default component enablement matching the default bundle patch. */
export const DEFAULT_MARKET_CAPABILITIES: MarketCapabilities = {
  presets: true,
  agentRoles: true,
  translation: true,
  assistant: true,
  autoUpdate: false,
  feedback: false
}

/** The persisted download-region setting: `auto` follows the interface language. */
export type DownloadRegionSetting = 'auto' | 'global' | 'china'

/** Core market settings with the values they resolve to when the document says nothing. */
export interface MarketSettings {
  /** ON = native project Agent layouts (`.claude/`, `.agents/`) take part in discovery. */
  scanProjectLayouts: boolean
  /** Download region for GitHub acquisition. */
  downloadRegion: DownloadRegionSetting
}

/** The default of every core market setting — the single place one is written. */
export const MARKET_SETTINGS_DEFAULTS: MarketSettings = {
  scanProjectLayouts: false,
  downloadRegion: 'auto'
}

/** Supported interval hours for background source updates. */
export type AutoUpdateIntervalHours = 6 | 12 | 24

/** Background source-update component settings. */
export interface AutoUpdateSettings {
  intervalHours: AutoUpdateIntervalHours
}

/** Defaults for the background source-update component. */
export const AUTO_UPDATE_SETTINGS_DEFAULTS: AutoUpdateSettings = {
  intervalHours: 6
}

/**
 * Narrow an untrusted stored region to a setting; anything else reads as the
 * declared default.
 * @param value - the stored `downloadRegion` value.
 * @param fallback - the value an unrecognized input reads as.
 */
export function narrowDownloadRegion(value: unknown, fallback: DownloadRegionSetting = MARKET_SETTINGS_DEFAULTS.downloadRegion): DownloadRegionSetting {
  return value === 'auto' || value === 'global' || value === 'china' ? value : fallback
}

/** Narrow an untrusted stored auto-update interval to 6, 12, or 24 hours. */
export function narrowAutoUpdateIntervalHours(value: unknown, fallback: AutoUpdateIntervalHours = AUTO_UPDATE_SETTINGS_DEFAULTS.intervalHours): AutoUpdateIntervalHours {
  return value === 6 || value === 12 || value === 24 ? value : fallback
}

/** One boolean field: a stored boolean, else the field's default. */
function narrowBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/**
 * The language the interface renders, as the translation chain names it.
 * Target selection is independent of whether translations are displayed.
 * @param localePreference - the host `locale.preference`, or undefined while nothing supplies one.
 * @returns the language rendered by the interface.
 */
export function resolveTranslationTarget(localePreference: string | undefined): 'zh' | 'en' {
  return localePreference?.toLowerCase().startsWith('en') ? 'en' : 'zh'
}

/**
 * Resolve a stored core settings section: each field takes its stored value
 * when valid, and its default otherwise. Unknown legacy keys are ignored.
 * @param section - the stored (or absent) namespace section, untrusted.
 */
export function resolveMarketSettings(section: unknown): MarketSettings {
  const stored = (typeof section === 'object' && section !== null ? section : {}) as Record<string, unknown>
  return {
    scanProjectLayouts: narrowBoolean(stored['scanProjectLayouts'], MARKET_SETTINGS_DEFAULTS.scanProjectLayouts),
    downloadRegion: narrowDownloadRegion(stored['downloadRegion'])
  }
}

/**
 * Resolve a stored auto-update settings section.
 * @param section - the stored (or absent) namespace section, untrusted.
 */
export function resolveAutoUpdateSettings(section: unknown): AutoUpdateSettings {
  const stored = (typeof section === 'object' && section !== null ? section : {}) as Record<string, unknown>
  return {
    intervalHours: narrowAutoUpdateIntervalHours(stored['intervalHours'])
  }
}
