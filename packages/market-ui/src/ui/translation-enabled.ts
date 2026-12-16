/**
 * Read-only translation capability projection shared by panels and menu integrations.
 * Driven directly from {@link marketCapabilities} so toggling `market-translation`
 * updates panels and `/` menu faces live without a reload.
 * @module client/ui/translation-enabled
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { Translate } from '../i18n.js'
import { DEFAULT_MARKET_CAPABILITIES } from '../../../market-contracts/src/contracts/settings.js'
import { marketCapabilities, subscribeCapability } from './capabilities.js'

const readTranslation = (): boolean => marketCapabilities.getSnapshot().translation

/** Shared read and subscription API. Notifies subscribers only when `.translation` flips. */
export const translationEnabled = {
  getSnapshot: readTranslation,
  subscribe: (listener: () => void): (() => void) => subscribeCapability('translation', listener)
} satisfies ObservableSnapshot<boolean>

/** Revalidate mounted panel data once when its language or display preference changes. */
export function useTranslationRefresh(t: Translate, refresh: () => void | Promise<void>): void {
  const enabled = useTranslationEnabled()
  const language = t('localeProbeLang')
  const previous = useRef({ enabled, language })
  const read = useRef(refresh)
  read.current = refresh
  useEffect(() => {
    if (previous.current.enabled === enabled && previous.current.language === language) return
    previous.current = { enabled, language }
    void read.current()
  }, [enabled, language])
}

/** Read the same capability flag the non-React menu integration subscribes to. */
export function useTranslationEnabled(): boolean {
  return useSyncExternalStore(translationEnabled.subscribe, translationEnabled.getSnapshot, () => DEFAULT_MARKET_CAPABILITIES.translation)
}
