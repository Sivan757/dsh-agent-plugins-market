/** Embedded online plugin store modal with host-bridged srcDoc fallback and 1-click postMessage import. */
import { createElement as h, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { parseEnterprisePolicyDocument, parseImportLink, parsePolicyLink, type EnterprisePolicyDocument, type MarketImportIntent } from '../../../../market-contracts/src/index.js'
import { fetchOnlineMarketHtml } from '../../api.js'
import type { Translate } from '../../i18n.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { clientErrorMessage } from '../../ui/error-message.js'
import css from './market.module.css'

export const ONLINE_MARKET_ORIGIN = 'https://agent-plugins-market.app.toolbay.kapukapu.cn'
export const ONLINE_MARKET_URL = `${ONLINE_MARKET_ORIGIN}/`

const DIRECT_LOAD_TIMEOUT_MS = 10_000

export interface PolicyMessageIntent {
  url?: string
  policy?: EnterprisePolicyDocument
  pubkey?: string
}

export interface OnlineMarketModalProps {
  t: Translate
  language: string
  onClose: () => void
  onOpenManualLink: () => void
  onImportIntent: (intent: MarketImportIntent) => void
  onPolicyIntent?: (intent: PolicyMessageIntent) => void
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

/**
 * Non-HTTP/HTTPS parent origins (e.g. DSH Electron desktop on `file://`) are
 * blocked by ToolBay's `frame-ancestors *` header; route those straight through
 * the host-bridged `srcDoc` loader.
 */
function shouldUseHostBridge(): boolean {
  if (typeof window === 'undefined') return false
  const protocol = window.location.protocol
  return protocol !== 'http:' && protocol !== 'https:'
}

export function OnlineMarketModal({ t, language, onClose, onOpenManualLink, onImportIntent, onPolicyIntent }: OnlineMarketModalProps): ReactNode {
  const lang = storeLanguageParam(language)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [mode, setMode] = useState<'direct' | 'bridge'>(() => (shouldUseHostBridge() ? 'bridge' : 'direct'))
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [srcDoc, setSrcDoc] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)

  // Reset to host-appropriate initial mode whenever the requested language changes.
  useEffect(() => {
    setMode(shouldUseHostBridge() ? 'bridge' : 'direct')
    setStatus('loading')
    setSrcDoc(undefined)
    setError(undefined)
  }, [lang])

  // Direct iframe watchdog: if a network/proxy/CSP hurdle stalls direct load, switch to host bridge.
  useEffect(() => {
    if (mode !== 'direct' || status !== 'loading') return
    const timer = setTimeout(() => {
      setMode('bridge')
    }, DIRECT_LOAD_TIMEOUT_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [mode, status])

  // Host-bridged loader: fetches HTML over Node/IPC and renders into sandboxed `srcDoc`.
  useEffect(() => {
    if (mode !== 'bridge') return
    let cancelled = false
    setStatus('loading')
    setError(undefined)
    void fetchOnlineMarketHtml(lang, attempt > 0)
      .then(html => {
        if (cancelled) return
        setSrcDoc(html)
        setStatus('ready')
      })
      .catch(reason => {
        if (cancelled) return
        setSrcDoc(undefined)
        setError(clientErrorMessage(t, reason))
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [mode, lang, attempt, t])

  useEffect(() => {
    const handleMessage = (event: MessageEvent): void => {
      if (mode === 'direct') {
        if (event.origin !== ONLINE_MARKET_ORIGIN) return
      } else {
        if (event.origin !== 'null' || iframeRef.current === null || event.source !== iframeRef.current.contentWindow) return
      }
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const payload = data as Record<string, unknown>
      if (payload['type'] === 'dsh-market:import') {
        const candidate = buildIntentUrlFromMessage(payload)
        if (candidate === undefined) return
        const parsed = parseImportLink(candidate)
        if (parsed.ok) onImportIntent(parsed.intent)
        return
      }
      if (payload['type'] === 'dsh-market:policy' && onPolicyIntent !== undefined) {
        const rawPubkey = typeof payload['pubkey'] === 'string' && payload['pubkey'].trim() !== '' ? payload['pubkey'].trim() : undefined
        if (rawPubkey !== undefined && (rawPubkey.length > 1024 || !/^[A-Za-z0-9+/=_-]+$/.test(rawPubkey))) return
        if (payload['policy'] !== undefined) {
          const parsedPolicy = parseEnterprisePolicyDocument(payload['policy'])
          if (parsedPolicy.ok) {
            onPolicyIntent({ policy: parsedPolicy.document, ...(rawPubkey === undefined ? {} : { pubkey: rawPubkey }) })
          }
          return
        }
        const rawUrl = payload['url']
        if (typeof rawUrl === 'string' && rawUrl.trim() !== '') {
          const trimmed = rawUrl.trim()
          const params = new URLSearchParams({ url: trimmed })
          if (rawPubkey !== undefined) params.set('pubkey', rawPubkey)
          const parsedLink = trimmed.toLowerCase().startsWith('dsh://') ? parsePolicyLink(trimmed) : parsePolicyLink(`dsh://agent-plugins/policy?${params.toString()}`)
          if (parsedLink.ok) {
            onPolicyIntent({
              url: parsedLink.intent.url,
              ...(parsedLink.intent.pubkey === undefined ? {} : { pubkey: parsedLink.intent.pubkey })
            })
          }
        }
      }
    }
    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [mode, onImportIntent, onPolicyIntent])

  const directSrc = `${ONLINE_MARKET_URL}?embed=dsh&lang=${lang}`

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
      'div',
      { className: css.discoverStage },
      h('p', { className: css.discoverHint }, t('discoverMarketOfflineHint')),
      status === 'error'
        ? h(
            'div',
            { className: css.discoverFallback, role: 'alert' },
            h('p', { className: css.discoverError }, t('discoverMarketFailed')),
            error === undefined ? null : h('p', { className: css.discoverHint }, error),
            h(
              Button,
              {
                variant: 'outline',
                size: 'sm',
                onClick: () => {
                  setMode('bridge')
                  setAttempt(n => n + 1)
                }
              },
              t('discoverMarketRetry')
            )
          )
        : h(
            'div',
            { className: css.discoverFrameWrap },
            mode === 'bridge'
              ? srcDoc === undefined
                ? null
                : h('iframe', {
                    ref: iframeRef,
                    className: css.discoverFrame,
                    srcDoc,
                    title: t('discoverMarketTitle'),
                    sandbox: 'allow-scripts allow-popups allow-forms'
                  })
              : h('iframe', {
                  ref: iframeRef,
                  className: css.discoverFrame,
                  src: directSrc,
                  title: t('discoverMarketTitle'),
                  sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms',
                  onLoad: () => setStatus('ready'),
                  onError: () => setMode('bridge')
                }),
            status === 'loading' ? h('div', { className: css.discoverOverlay }, t('discoverMarketLoading')) : null
          )
    )
  })
}
