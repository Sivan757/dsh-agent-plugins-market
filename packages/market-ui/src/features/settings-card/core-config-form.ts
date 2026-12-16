/**
 * Core market component (`dsh-agent-plugins-market`) row-configuration form
 * binding over `@deepseek-ai/dsh-client-ui-primitives.SettingsFormModel`.
 *
 * Exposes `downloadRegion` and `scanProjectLayouts` along with the live
 * host-client probe that resolves the effective route when `downloadRegion`
 * follows the interface language.
 *
 * @module client/core-config-form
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
import { type DownloadRegionSetting, type MarketSettings } from '../../../../market-contracts/src/contracts/settings.js'
import type { McpBackendInfo } from '../../api.js'

const REGION_WORDS: readonly DownloadRegionSetting[] = ['auto', 'global', 'china']

/** Resolve the active segment from the staged `downloadRegion` draft text. */
export function regionChoice(draft: string): DownloadRegionSetting {
  return (REGION_WORDS as readonly string[]).includes(draft) ? (draft as DownloadRegionSetting) : 'auto'
}

/** Boolean field spec whose draft text is `'true'` or `'false'`. */
export function settingsBooleanField(field: string): SettingsFieldSpec {
  return {
    field,
    format: value => (typeof value === 'boolean' ? String(value) : ''),
    parse: text => {
      const trimmed = text.trim()
      if (trimmed === 'true') return { kind: 'set', value: true }
      if (trimmed === 'false') return { kind: 'set', value: false }
      return undefined
    }
  }
}

/** Download-region enum spec whose draft text is `'auto' | 'global' | 'china'`. */
export function settingsRegionField(field: string): SettingsFieldSpec {
  return {
    field,
    format: value => (REGION_WORDS.includes(value as DownloadRegionSetting) ? (value as DownloadRegionSetting) : ''),
    parse: text => {
      const trimmed = text.trim()
      return (REGION_WORDS as readonly string[]).includes(trimmed) ? { kind: 'set', value: trimmed } : undefined
    }
  }
}

/** Wrap a form model's actions so edits and resets are ignored while saving. */
export function stagedFormActions<T>(model: SettingsFormModel<T>): SettingsFormActions {
  const actions = model.actions()
  return {
    edit: (field: string, text: string) => {
      if (model.shell().saving) return
      actions.edit(field, text)
    },
    resetField: (field: string) => {
      if (model.shell().saving) return
      actions.resetField(field)
    },
    save: actions.save,
    discard: () => {
      if (model.shell().saving) return
      actions.discard()
    }
  }
}

/** Snapshot rendered by `CoreConfigCard`. */
export interface CoreConfigState extends SettingsFormShell {
  scanProjectLayouts: SettingsFieldState
  downloadRegion: SettingsFieldState
  /** Live host-client probe driving the region hint. */
  probe: McpBackendInfo | undefined
}

/** Actions injected into `CoreConfigCard`. */
export interface CoreConfigActions extends SettingsFormActions {
  refreshProbe: () => void
}

/** Registration-side face injected for the core row's `plugins.row.config` slot. */
export interface CoreConfigFace extends CoreConfigActions {
  hooks: {
    coreConfig: SnapshotStore<CoreConfigState>
  }
}

/** Bind the core market settings scope onto `SettingsFormModel`. */
export function bindCoreConfigForm(
  scope: SettingsFormScope<MarketSettings>,
  probeSource: () => Promise<McpBackendInfo>
): {
  model: SettingsFormModel<MarketSettings>
  face: CoreConfigFace
  dispose: () => void
} {
  const model = new SettingsFormModel<MarketSettings>(scope, [settingsBooleanField('scanProjectLayouts'), settingsRegionField('downloadRegion')])
  const stagedActions = stagedFormActions(model)
  let probe: McpBackendInfo | undefined
  let probeStatus: 'idle' | 'loading' = 'idle'
  let probeGeneration = 0

  const project = (): CoreConfigState => ({
    ...model.shell(),
    scanProjectLayouts: model.field('scanProjectLayouts'),
    downloadRegion: model.field('downloadRegion'),
    probe
  })
  const store = model.bind(project)

  const loadProbe = async (): Promise<void> => {
    if (probeStatus === 'loading') return
    probeStatus = 'loading'
    const generation = probeGeneration
    try {
      const info = await probeSource()
      if (generation !== probeGeneration) return
      probe = info
    } catch {
      // The region hint degrades silently; the controls still work.
    } finally {
      if (generation === probeGeneration) {
        probeStatus = 'idle'
        store.set(project())
      }
    }
  }

  return {
    model,
    face: {
      hooks: { coreConfig: store },
      ...stagedActions,
      refreshProbe: () => {
        void loadProbe()
      }
    },
    dispose: () => {
      probeGeneration += 1
      model.dispose()
    }
  }
}
