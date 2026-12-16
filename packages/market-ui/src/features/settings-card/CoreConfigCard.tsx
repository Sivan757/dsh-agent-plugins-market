/**
 * Row-configuration card for the core `dsh-agent-plugins-market` component
 * (`plugins.row.config`). Manages `downloadRegion` and `scanProjectLayouts`
 * via the host `SettingsForm` frame.
 *
 * @module client/CoreConfigCard
 */
import { createElement as h, useEffect, type ReactNode } from 'react'
import { SegmentedControl, SettingsForm, Switch, Tag, type SettingsFormLabels } from '@deepseek-ai/dsh-client-ui-primitives'
// Import the published slot types only; runtime collaboration uses the host slots service.
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { regionChoice, type CoreConfigActions, type CoreConfigState } from './core-config-form.js'
import css from '../market/market.module.css'

/** Shared `SettingsForm` frame locale keys reused across row-config forms. */
export type SettingsFormBaseKey = 'mcpCardReadonly' | 'settingSaveFailed' | 'settingSave' | 'settingSaving' | 'settingOverridden' | 'settingReset' | 'settingUnavailable'

/** Locale keys rendered by `CoreConfigCard`. */
export type CoreConfigCopyKey =
  SettingsFormBaseKey | 'projectLayoutsLabel' | 'projectLayoutsDesc' | 'regionLabel' | 'regionHint' | 'regionAuto' | 'regionGlobal' | 'regionChina' | 'regionResolved'

/** Build the host `SettingsForm` label bag from a row-config translator. */
export function settingsFormLabels(t: (key: SettingsFormBaseKey) => string): SettingsFormLabels {
  return {
    unavailable: t('settingUnavailable'),
    readOnly: t('mcpCardReadonly'),
    saveFailed: t('settingSaveFailed'),
    save: t('settingSave'),
    saving: t('settingSaving')
  }
}

/** Overridden tag and reset action shared by row-configuration fields. */
export function OverrideBadge(props: { t: (key: 'settingOverridden' | 'settingReset') => string; disabled: boolean; onReset: () => void }): ReactNode {
  return h(
    'span',
    { className: css.pluginFieldBadges },
    h(Tag, { tone: 'neutral' }, props.t('settingOverridden')),
    h('button', { type: 'button', className: css.pluginFieldReset, disabled: props.disabled, onClick: props.onReset }, props.t('settingReset'))
  )
}

/** Label row with an optional overridden badge. */
export function FieldHead(props: { label: string; overridden: boolean; badge: ReactNode }): ReactNode {
  return h('div', { className: css.pluginFieldHead }, h('div', { className: css.pluginCardRowLabel }, props.label), props.overridden ? props.badge : null)
}

/** Props bound by the `plugins.row.config` slot entry for the core component. */
export interface CoreConfigCardProps extends CoreConfigActions, PropsRuntime<'plugins.row.config'> {
  t: (key: CoreConfigCopyKey, params?: Record<string, unknown>) => string
  useCoreConfig: <S>(select: (state: CoreConfigState) => S) => S
}

const REGION_OPTIONS = [
  { value: 'auto', label: 'regionAuto' },
  { value: 'global', label: 'regionGlobal' },
  { value: 'china', label: 'regionChina' }
] as const

export function CoreConfigCard(props: CoreConfigCardProps): ReactNode {
  const { view, t, useCoreConfig, edit, resetField, save, discard, refreshProbe } = props
  const state = useCoreConfig(current => current)

  useEffect(() => {
    if (view === 'page') refreshProbe()
  }, [view, refreshProbe])

  if (view === 'summary') return null

  const disabled = !state.writable || state.saving
  const region = state.downloadRegion
  const layouts = state.scanProjectLayouts
  const effectiveRegion = state.probe?.downloadRegion.effective ?? (region.text === 'china' ? 'china' : 'global')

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
            label: t('regionLabel'),
            overridden: region.overridden,
            badge: h(OverrideBadge, {
              t,
              disabled,
              onReset: () => {
                resetField('downloadRegion')
              }
            })
          }),
          h('div', { className: css.pluginCardDesc }, t('regionHint'))
        ),
        h(SegmentedControl<string>, {
          id: 'plugin-config-market-region',
          label: t('regionLabel'),
          disabled,
          value: regionChoice(region.text),
          options: REGION_OPTIONS.map(option => ({ value: option.value, label: t(option.label) })),
          onChange: value => {
            if (value === 'auto') resetField('downloadRegion')
            else edit('downloadRegion', value)
          }
        })
      ),
      region.overridden ? null : h('p', { className: css.pluginCardDesc }, t('regionResolved', { region: t(effectiveRegion === 'china' ? 'regionChina' : 'regionGlobal') })),
      h(
        'div',
        { className: css.pluginCardRow },
        h(
          'div',
          { className: css.pluginCardText },
          h(FieldHead, {
            label: t('projectLayoutsLabel'),
            overridden: layouts.overridden,
            badge: h(OverrideBadge, {
              t,
              disabled,
              onReset: () => {
                resetField('scanProjectLayouts')
              }
            })
          }),
          h('div', { className: css.pluginCardDesc }, t('projectLayoutsDesc'))
        ),
        h(Switch, {
          checked: layouts.text === 'true',
          label: t('projectLayoutsLabel'),
          disabled,
          onChange: () => {
            edit('scanProjectLayouts', layouts.text === 'true' ? 'false' : 'true')
          }
        })
      )
    )
  })
}
