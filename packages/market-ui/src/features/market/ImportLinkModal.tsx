/** Unified Online Market launcher + 1-click URL schema import confirmation modal (`dsh://`, `#/agent-plugins/import`, or `https://`). */
import { Fragment, createElement as h, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { parseImportLink, parsePolicyLink, type MarketImportIntent, type PolicyLinkIntent } from '../../../../market-contracts/src/index.js'
import type { Translate } from '../../i18n.js'
import { FormDialog } from '../../ui/DetailModal.js'
import formCss from '../../ui/form.module.css'
import css from './market.module.css'

export const ONLINE_MARKET_ORIGIN = 'https://agent-plugins-market.app.toolbay.kapukapu.cn'

/** Map host UI language labels (`'中文'`, `'zh-CN'`, `'English'`, `'ja'`, etc.) to Online Store `lang` param. */
export function onlineStoreUrl(language: string): string {
  const lower = language.trim().toLowerCase()
  const lang = lower.startsWith('zh') || language.includes('中') ? 'zh' : lower.startsWith('ja') || language.includes('日本') ? 'ja' : 'en'
  return `${ONLINE_MARKET_ORIGIN}/?lang=${lang}`
}

export interface ImportLinkModalProps {
  t: Translate
  language: string
  initialValue?: string
  initialIntent?: MarketImportIntent
  busy: boolean
  onClose: () => void
  onConfirm: (intent: MarketImportIntent) => Promise<boolean>
  onPolicyLink?: (intent: PolicyLinkIntent) => void
}

export function ImportLinkModal(props: ImportLinkModalProps): ReactNode {
  const { t, language, busy } = props
  const [raw, setRaw] = useState(props.initialValue ?? props.initialIntent?.url ?? '')

  useEffect(() => {
    setRaw(props.initialValue ?? props.initialIntent?.url ?? '')
  }, [props.initialValue, props.initialIntent])

  const isPolicyLink = raw.trim().toLowerCase().startsWith('dsh://agent-plugins/policy')
  const parsedPolicy = isPolicyLink && props.onPolicyLink !== undefined ? parsePolicyLink(raw) : undefined
  const parsed = raw.trim() === '' && props.initialIntent !== undefined ? ({ ok: true, intent: props.initialIntent } as const) : parseImportLink(raw)
  const storeUrl = onlineStoreUrl(language)

  return h(FormDialog, {
    onClose: props.onClose,
    title: t('importLinkTitle'),
    description: t('importLinkSubtitle'),
    frame: false,
    size: 'md',
    height: 'auto',
    closeLabel: t('cancel'),
    actions: [
      h(Button, { key: 'cancel', variant: 'outline', disabled: busy, onClick: props.onClose }, t('cancel')),
      parsedPolicy !== undefined
        ? h(
            Button,
            {
              key: 'confirm',
              variant: 'primary',
              disabled: busy || !parsedPolicy.ok,
              onClick: () => {
                if (parsedPolicy.ok) props.onPolicyLink?.(parsedPolicy.intent)
              }
            },
            t('policyConfirmLink')
          )
        : h(
            Button,
            {
              key: 'confirm',
              variant: 'primary',
              disabled: busy || !parsed.ok,
              onClick: () => {
                if (!parsed.ok) return
                void props.onConfirm(parsed.intent)
              }
            },
            t('importLinkConfirm')
          )
    ],
    children: h(
      Fragment,
      null,
      h(
        'div',
        { className: css.discoverBanner },
        h(
          'div',
          { className: css.discoverBannerMeta },
          h('strong', { className: css.discoverBannerTitle }, t('discoverMarketTitle')),
          h('p', { className: css.discoverBannerDesc }, t('discoverMarketSubtitle'))
        ),
        h(
          Button,
          {
            variant: 'outline',
            size: 'sm',
            onClick: () => {
              window.open(storeUrl, '_blank', 'noopener,noreferrer')
            }
          },
          t('discoverOpenExternal')
        )
      ),
      h(
        'label',
        { className: formCss.field },
        h('span', null, t('importLinkInputLabel')),
        h('input', {
          placeholder: 'dsh://agent-plugins/import?url=https://github.com/org/repo',
          value: raw,
          'aria-label': t('importLinkInputLabel'),
          onChange: (event: { target: HTMLInputElement }) => setRaw(event.target.value)
        })
      ),
      parsedPolicy !== undefined
        ? parsedPolicy.ok
          ? h(
              'div',
              { className: formCss.form },
              h('div', { className: formCss.field }, h('span', null, t('policyUrlLabel')), h('div', { className: formCss.readonly }, parsedPolicy.intent.url)),
              parsedPolicy.intent.org === undefined
                ? null
                : h('div', { className: formCss.field }, h('span', null, t('policyOrgLabel')), h('div', { className: formCss.readonly }, parsedPolicy.intent.org)),
              parsedPolicy.intent.pubkey === undefined
                ? null
                : h('div', { className: formCss.field }, h('span', null, t('policyPubkeyLabel')), h('div', { className: formCss.readonly }, parsedPolicy.intent.pubkey))
            )
          : h('div', { className: formCss.fieldError, role: 'alert' }, `${t('importLinkInvalid')}: ${parsedPolicy.error}`)
        : parsed.ok
          ? h(
              'div',
              { className: formCss.form },
              h('div', { className: formCss.field }, h('span', null, t('importLinkSourceUrl')), h('div', { className: formCss.readonly }, parsed.intent.url)),
              h(
                'div',
                { className: formCss.formGrid },
                h(
                  'div',
                  { className: formCss.field },
                  h('span', null, t('importLinkKind')),
                  h('div', { className: formCss.readonly }, parsed.intent.kind === 'archive' ? t('editorKindArchive') : t('editorKindGit'))
                ),
                parsed.intent.branch === undefined
                  ? null
                  : h('div', { className: formCss.field }, h('span', null, t('branchPh')), h('div', { className: formCss.readonly }, parsed.intent.branch)),
                parsed.intent.plugin === undefined
                  ? null
                  : h('div', { className: formCss.field }, h('span', null, t('importLinkTargetPlugin')), h('div', { className: formCss.readonly }, parsed.intent.plugin)),
                parsed.intent.version === undefined
                  ? null
                  : h('div', { className: formCss.field }, h('span', null, t('importLinkVersion')), h('div', { className: formCss.readonly }, parsed.intent.version))
              ),
              parsed.intent.sha256 === undefined
                ? null
                : h('div', { className: formCss.field }, h('span', null, t('importLinkSha256')), h('div', { className: formCss.readonly }, parsed.intent.sha256)),
              h('div', { className: formCss.hint }, t('importLinkSecurityNote'))
            )
          : raw.trim() === ''
            ? h('div', { className: formCss.hint }, t('importLinkEmptyHint'))
            : h('div', { className: formCss.fieldError, role: 'alert' }, `${t('importLinkInvalid')}: ${parsed.error}`)
    )
  })
}
