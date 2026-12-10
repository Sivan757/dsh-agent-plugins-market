/** Embedded online plugin store modal with origin-checked 1-click postMessage import bridge. */
import { Fragment, createElement as h, useEffect, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { parseImportLink, type MarketImportIntent } from '../../../../market-contracts/src/index.js'
import type { Translate } from '../../i18n.js'
import { DetailModal } from '../../ui/DetailModal.js'
import css from './market.module.css'

export const ONLINE_MARKET_ORIGIN = 'https://agent-plugins-market.app.toolbay.kapukapu.cn'
export const ONLINE_MARKET_URL = `${ONLINE_MARKET_ORIGIN}/`

export interface OnlineMarketModalProps {
  t: Translate
  language: string
  onClose: () => void
  onOpenManualLink: () => void
  onImportIntent: (intent: MarketImportIntent) => void
}

function storeLanguageParam(language: string): 'zh' | 'en' | 'ja' {
  const lower = language.toLowerCase()
  if (lower.startsWith('zh')) return 'zh'
  if (lower.startsWith('ja')) return 'ja'
  return 'en'
}

function buildIntentUrlFromMessage(payload: Record<string, unknown>): string | undefined {
  const url = payload['url']
  if (typeof url !== 'string' || url.trim() === '') return undefined
  const params = new URLSearchParams()
  params.set('url', url.trim())
  for (const key of ['kind', 'plugin', 'branch', 'sha256', 'version'] as const) {
    const val = payload[key]
    if (typeof val === 'string' && val.trim() !== '') params.set(key, val.trim())
  }
  return `dsh://agent-plugins/import?${params.toString()}`
}

export function OnlineMarketModal({ t, language, onClose, onOpenManualLink, onImportIntent }: OnlineMarketModalProps): ReactNode {
  useEffect(() => {
    const handleMessage = (event: MessageEvent): void => {
      if (event.origin !== ONLINE_MARKET_ORIGIN) return
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const payload = data as Record<string, unknown>
      if (payload['type'] !== 'dsh-market:import') return
      const candidate = buildIntentUrlFromMessage(payload)
      if (candidate === undefined) return
      const parsed = parseImportLink(candidate)
      if (parsed.ok) onImportIntent(parsed.intent)
    }
    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [onImportIntent])

  const src = `${ONLINE_MARKET_URL}?embed=dsh&lang=${storeLanguageParam(language)}`

  return h(DetailModal, {
    open: true,
    onClose,
    title: t('discoverMarketTitle'),
    description: t('discoverMarketSubtitle'),
    size: 'lg',
    height: 'frame',
    frame: false,
    closeLabel: t('cancel'),
    actions: [
      h(Button, { key: 'manual', variant: 'outline', onClick: onOpenManualLink }, t('importLinkButton')),
      h(
        Button,
        {
          key: 'external',
          variant: 'outline',
          onClick: () => {
            window.open(ONLINE_MARKET_URL, '_blank', 'noopener,noreferrer')
          }
        },
        t('discoverOpenExternal')
      ),
      h(Button, { key: 'close', variant: 'ghost', onClick: onClose }, t('cancel'))
    ],
    children: h(
      Fragment,
      null,
      h('p', { className: css.discoverHint }, t('discoverMarketOfflineHint')),
      h('iframe', {
        className: css.discoverFrame,
        src,
        title: t('discoverMarketTitle'),
        sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms'
      })
    )
  })
}
