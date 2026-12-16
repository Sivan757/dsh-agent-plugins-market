/**
 * Row-configuration card for the `market-auto-update` component
 * (`plugins.row.config`). Configures `intervalHours` (`6 | 12 | 24`) through
 * the host `SettingsForm` frame.
 *
 * @module client/AutoUpdateConfigCard
 */
import { createElement as h, type ReactNode } from 'react'
import { SegmentedControl, SettingsForm, type SettingsFormActions } from '@deepseek-ai/dsh-client-ui-primitives'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { intervalChoice, type AutoUpdateConfigState } from './auto-update-config-form.js'
import { FieldHead, OverrideBadge, settingsFormLabels, type SettingsFormBaseKey } from './CoreConfigCard.js'
import css from '../market/market.module.css'

/** Locale keys rendered by `AutoUpdateConfigCard`. */
export type AutoUpdateCopyKey = SettingsFormBaseKey | 'autoUpdateIntervalLabel' | 'autoUpdateIntervalDesc' | 'autoUpdateHours6' | 'autoUpdateHours12' | 'autoUpdateHours24'

/** Props bound by the `plugins.row.config` slot entry for `market-auto-update`. */
export interface AutoUpdateConfigCardProps extends SettingsFormActions, PropsRuntime<'plugins.row.config'> {
  t: (key: AutoUpdateCopyKey, params?: Record<string, unknown>) => string
  useAutoUpdateConfig: <S>(select: (state: AutoUpdateConfigState) => S) => S
}

const INTERVAL_OPTIONS = [
  { value: '6', label: 'autoUpdateHours6' },
  { value: '12', label: 'autoUpdateHours12' },
  { value: '24', label: 'autoUpdateHours24' }
] as const

export function AutoUpdateConfigCard(props: AutoUpdateConfigCardProps): ReactNode {
  const { view, t, useAutoUpdateConfig, edit, resetField, save, discard } = props
  const state = useAutoUpdateConfig(current => current)

  if (view === 'summary') return null

  const disabled = !state.writable || state.saving
  const interval = state.intervalHours

  return h(SettingsForm, {
    labels: settingsFormLabels(t),
    state,
    onSave: save,
    onDiscard: discard,
    children: h(
      'div',
      { className: css.pluginCardBody },
      h(
        'div',
        { className: css.pluginCardRow },
        h(
          'div',
          { className: css.pluginCardText },
          h(FieldHead, {
            label: t('autoUpdateIntervalLabel'),
            overridden: interval.overridden,
            badge: h(OverrideBadge, {
              t,
              disabled,
              onReset: () => {
                resetField('intervalHours')
              }
            })
          }),
          h('div', { className: css.pluginCardDesc }, t('autoUpdateIntervalDesc'))
        ),
        h(SegmentedControl<string>, {
          id: 'plugin-config-auto-update-interval',
          label: t('autoUpdateIntervalLabel'),
          disabled,
          value: intervalChoice(interval.text),
          options: INTERVAL_OPTIONS.map(option => ({ value: option.value, label: t(option.label) })),
          onChange: value => {
            edit('intervalHours', value)
          }
        })
      )
    )
  })
}
