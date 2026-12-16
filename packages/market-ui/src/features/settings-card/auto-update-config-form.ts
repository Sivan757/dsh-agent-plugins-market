/**
 * Background source-update (`market-auto-update`) row-configuration form
 * binding over `@deepseek-ai/dsh-client-ui-primitives.SettingsFormModel`.
 *
 * @module client/auto-update-config-form
 */
import {
  SettingsFormModel,
  type SettingsFieldSpec,
  type SettingsFieldState,
  type SettingsFormActions,
  type SettingsFormScope,
  type SettingsFormShell
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { AutoUpdateSettings } from '../../../../market-contracts/src/contracts/settings.js'
import { stagedFormActions } from './core-config-form.js'

/** Wire spelling of supported background update intervals (in hours). */
export type AutoUpdateIntervalWire = '6' | '12' | '24'

/** Resolve the active segment from the staged `intervalHours` draft text. */
export function intervalChoice(draft: string): AutoUpdateIntervalWire {
  return draft === '12' || draft === '24' ? draft : '6'
}

/** Interval-hours field spec (`6 | 12 | 24`) mapped to `'6' | '12' | '24'`. */
export function settingsIntervalHoursField(field: string): SettingsFieldSpec {
  return {
    field,
    format: value => (value === 6 || value === 12 || value === 24 ? String(value) : ''),
    parse: text => {
      const trimmed = text.trim()
      if (trimmed === '6') return { kind: 'set', value: 6 }
      if (trimmed === '12') return { kind: 'set', value: 12 }
      if (trimmed === '24') return { kind: 'set', value: 24 }
      return undefined
    }
  }
}

/** Snapshot rendered by `AutoUpdateConfigCard`. */
export interface AutoUpdateConfigState extends SettingsFormShell {
  intervalHours: SettingsFieldState
}

/** Registration-side face injected for the auto-update row's `plugins.row.config` slot. */
export interface AutoUpdateConfigFace extends SettingsFormActions {
  hooks: {
    autoUpdateConfig: SnapshotStore<AutoUpdateConfigState>
  }
}

/** Bind the auto-update settings scope onto `SettingsFormModel`. */
export function bindAutoUpdateConfigForm(scope: SettingsFormScope<AutoUpdateSettings>): {
  model: SettingsFormModel<AutoUpdateSettings>
  face: AutoUpdateConfigFace
  dispose: () => void
} {
  const model = new SettingsFormModel<AutoUpdateSettings>(scope, [settingsIntervalHoursField('intervalHours')])
  const stagedActions = stagedFormActions(model)
  const store = model.bind((): AutoUpdateConfigState => ({
    ...model.shell(),
    intervalHours: model.field('intervalHours')
  }))
  return {
    model,
    face: {
      hooks: { autoUpdateConfig: store },
      ...stagedActions
    },
    dispose: () => {
      model.dispose()
    }
  }
}
