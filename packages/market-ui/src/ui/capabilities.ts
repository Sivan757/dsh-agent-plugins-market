/**
 * Live component capability flags shared by client panels, composer entries,
 * and plugin-manager row registrations. The host endpoint reports which
 * toggleable market components are active; this store loads immediately,
 * refreshes when plugin composition changes or the connection resets, and
 * keeps the last known flags on transient read failures.
 *
 * @module client/ui/capabilities
 */
import { useSyncExternalStore } from 'react'
import { createSnapshotStore, shallowEqual, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { DEFAULT_MARKET_CAPABILITIES, type MarketCapabilities } from '../../../market-contracts/src/contracts/settings.js'

const state = createSnapshotStore<MarketCapabilities>(DEFAULT_MARKET_CAPABILITIES)
let binding: object | undefined
let unsubscribeEvents: (() => void) | undefined
let generation = 0

/** Shared read and subscription API for live market component capabilities. */
export const marketCapabilities = {
  getSnapshot: (): MarketCapabilities => state.getSnapshot(),
  subscribe: (listener: () => void): (() => void) => state.subscribe(listener)
} satisfies ObservableSnapshot<MarketCapabilities>

/** Subscribe to changes of one boolean capability field. */
export function subscribeCapability(key: keyof MarketCapabilities, listener: () => void): () => void {
  let previous = state.getSnapshot()[key]
  return state.subscribe(() => {
    const next = state.getSnapshot()[key]
    if (next === previous) return
    previous = next
    listener()
  })
}

/** Read live market component capabilities in React components. */
export function useMarketCapabilities(): MarketCapabilities {
  return useSyncExternalStore(marketCapabilities.subscribe, marketCapabilities.getSnapshot, () => DEFAULT_MARKET_CAPABILITIES)
}

/** Whether the AI assistant component is enabled. */
export function useAssistantEnabled(): boolean {
  return useMarketCapabilities().assistant
}

/**
 * Bind capability loading and event-driven refreshes to the store.
 *
 * Loads immediately, re-loads on `subscribeEvents` notifications, protects
 * against out-of-order responses with a monotonic generation guard, and
 * swallows fetch errors without clearing the last known capabilities.
 * @param load - reads the live capability flags from the host API.
 * @param subscribeEvents - subscribes to host change/reset triggers.
 * @returns an idempotent disposer for this binding.
 */
export function bindMarketCapabilities(load: () => Promise<MarketCapabilities>, subscribeEvents?: (listener: () => void) => () => void): () => void {
  unsubscribeEvents?.()
  unsubscribeEvents = undefined
  const current = {}
  binding = current

  const refresh = (): void => {
    const token = ++generation
    void load().then(
      next => {
        if (binding !== current || token !== generation) return
        if (!shallowEqual(state.getSnapshot(), next)) state.set(next)
      },
      () => {
        // Keep the last known capability state on transient fetch failures.
      }
    )
  }

  unsubscribeEvents = subscribeEvents?.(refresh)
  refresh()

  return () => {
    if (binding !== current) return
    binding = undefined
    generation += 1
    unsubscribeEvents?.()
    unsubscribeEvents = undefined
    state.set(DEFAULT_MARKET_CAPABILITIES)
  }
}
