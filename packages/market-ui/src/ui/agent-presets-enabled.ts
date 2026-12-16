/**
 * Read-only agent-preset-manager capability projection shared by the composer slot.
 * Driven directly from {@link marketCapabilities} so toggling `market-presets`
 * shows or hides the entry live without a reload.
 * @module client/ui/agent-presets-enabled
 */
import { useSyncExternalStore } from 'react'
import { DEFAULT_MARKET_CAPABILITIES } from '../../../market-contracts/src/contracts/settings.js'
import { marketCapabilities, subscribeCapability } from './capabilities.js'

const readPresets = (): boolean => marketCapabilities.getSnapshot().presets
const subscribePresets = (listener: () => void): (() => void) => subscribeCapability('presets', listener)

/** Read whether the agent-preset-manager component is enabled. */
export function useAgentPresetsEnabled(): boolean {
  return useSyncExternalStore(subscribePresets, readPresets, () => DEFAULT_MARKET_CAPABILITIES.presets)
}
