/**
 * Row-configuration card for the `market-translation` component
 * (`plugins.row.config`). The component row switch itself toggles translation;
 * this page exposes local translation cache clearing and the translation chain note.
 *
 * @module client/TranslationConfigCard
 */
import { createElement as h, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { clearTranslations } from '../../api.js'
import css from '../market/market.module.css'

/** Locale keys rendered by `TranslationConfigCard`. */
export type TranslationCopyKey = 'translationCacheLabel' | 'translationCacheDesc' | 'translationChainNote' | 'translationReset' | 'translationResetDone'

/** Props bound by the `plugins.row.config` slot entry for `market-translation`. */
export interface TranslationConfigCardProps extends PropsRuntime<'plugins.row.config'> {
  t: (key: TranslationCopyKey, params?: Record<string, unknown>) => string
}

function ResetButton(props: { t: TranslationConfigCardProps['t']; onClear: () => Promise<void> }): ReactNode {
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle')

  useEffect(() => {
    if (phase !== 'done') return
    const timer = setTimeout(() => {
      setPhase('idle')
    }, 1600)
    return () => {
      clearTimeout(timer)
    }
  }, [phase])

  return h(
    Button,
    {
      variant: 'ghost',
      size: 'sm',
      disabled: phase === 'busy',
      onClick: () => {
        if (phase === 'busy') return
        setPhase('busy')
        void props.onClear().then(
          () => {
            setPhase('done')
          },
          () => {
            setPhase('idle')
          }
        )
      }
    },
    props.t(phase === 'done' ? 'translationResetDone' : 'translationReset')
  )
}

export function TranslationConfigCard(props: TranslationConfigCardProps): ReactNode {
  if (props.view === 'summary') return null
  const { t } = props

  return h(
    'div',
    { className: css.pluginCardBody },
    h(
      'div',
      { className: css.pluginCardRow },
      h(
        'div',
        { className: css.pluginCardText },
        h('div', { className: css.pluginCardRowLabel }, t('translationCacheLabel')),
        h('div', { className: css.pluginCardDesc }, t('translationCacheDesc'))
      ),
      h(ResetButton, { t, onClear: clearTranslations })
    ),
    h('p', { className: css.pluginCardDesc }, t('translationChainNote'))
  )
}
