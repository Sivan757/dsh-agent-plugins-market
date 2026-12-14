import { createElement as h, useEffect, useState, type ReactNode } from 'react'
import type { Translate } from '../i18n.js'
import { fetchExtensionPresetCatalog, fetchModelCatalog } from '../api.js'
import type { ExtensionPresetCatalogEntry } from '../../../market-contracts/src/contracts/extension-presets.js'
import type { ModelCatalogPayload } from '../../../market-contracts/src/contracts/market.js'
import formCss from './form.module.css'
import { readRoleFields, updateFrontmatter, updateRoleExtensionPreset, updateRoleReasoning } from './frontmatter.js'

/** Structured controls edit the same frontmatter as the raw Markdown editor. */
export function RoleMetadataFields(props: { text: string; onChange: (text: string) => void; t: Translate; disabled?: boolean }): ReactNode {
  let fields: ReturnType<typeof readRoleFields>
  try {
    fields = readRoleFields(props.text)
  } catch (error) {
    return h('p', { className: formCss.fieldError, role: 'alert' }, props.t('personaMetadataInvalid'), ' ', String(error instanceof Error ? error.message : error))
  }
  return h(RoleFields, { ...props, fields })
}

function RoleFields(props: { text: string; onChange: (text: string) => void; t: Translate; disabled?: boolean; fields: ReturnType<typeof readRoleFields> }): ReactNode {
  const { fields, t } = props
  const [providers, setProviders] = useState<ModelCatalogPayload['providers']>([])
  const [models, setModels] = useState<ModelCatalogPayload['models']>([])
  const [loading, setLoading] = useState(true)
  const [providerError, setProviderError] = useState(false)
  const [modelError, setModelError] = useState(false)
  const [revision, setRevision] = useState(0)
  const [reasoning, setReasoning] = useState<{ route: string; value: ModelCatalogPayload['reasoning'] }>()
  const [effortError, setEffortError] = useState<string>()
  const [presets, setPresets] = useState<ExtensionPresetCatalogEntry[]>([])
  const qualified = providers.filter(entry => fields.model.startsWith(`${entry.id}/`)).sort((a, b) => b.id.length - a.id.length)[0]
  const provider = fields.provider || qualified?.id || ''
  const model = !fields.provider && qualified ? fields.model.slice(qualified.id.length + 1) : fields.model === 'inherit' ? '' : fields.model
  const route = JSON.stringify([provider, model])
  const hasRoute = provider !== '' && model !== ''
  // The executor applies only an exact provider + model pair. Anything else that is
  // stored on disk is ignored and the child inherits the session route, so the form
  // has to say so instead of presenting it as a working route.
  const storedModel = fields.model === 'inherit' ? '' : fields.model
  const ignoredRoute = (fields.provider === '') !== (storedModel === '') || (storedModel !== '' && qualified !== undefined)
  const effortLoading = hasRoute && reasoning?.route !== route && effortError !== route
  const efforts = reasoning?.route === route ? (reasoning.value?.efforts ?? []) : []

  useEffect(() => {
    const controller = new AbortController()
    setProviderError(false)
    void fetchModelCatalog(undefined, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setProviders(data.providers)
      })
      .catch(() => {
        if (!controller.signal.aborted) setProviderError(true)
      })
    void fetchExtensionPresetCatalog(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setPresets(data.presets)
      })
      .catch(() => {
        // Optional directory: inherit/none and any saved value remain selectable.
      })
    return () => controller.abort()
  }, [revision])

  useEffect(() => {
    const controller = new AbortController()
    setModels([])
    setModelError(false)
    if (provider === '') {
      setLoading(false)
      return () => controller.abort()
    }
    setLoading(true)
    void fetchModelCatalog(provider, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setModels(data.models)
      })
      .catch(() => {
        if (!controller.signal.aborted) setModelError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [provider, revision])

  useEffect(() => {
    const controller = new AbortController()
    setReasoning(undefined)
    setEffortError(undefined)
    if (!hasRoute) return () => controller.abort()
    void fetchModelCatalog(provider, controller.signal, model)
      .then(data => {
        if (!controller.signal.aborted) setReasoning({ route, value: data.reasoning })
      })
      .catch(() => {
        if (!controller.signal.aborted) setEffortError(route)
      })
    return () => controller.abort()
  }, [provider, model, route, hasRoute, revision])

  const selectProvider = (value: string): void => {
    const next = updateFrontmatter(props.text, 'provider', value)
    props.onChange(updateRoleReasoning(updateFrontmatter(next, 'model', value === '' ? 'inherit' : ''), ''))
  }
  return h(
    'fieldset',
    { className: `${formCss.fieldset} ${formCss.roleFieldset}`, disabled: props.disabled },
    h('legend', null, props.t('personaRuntimeConfig')),
    h(
      'label',
      { className: formCss.field },
      h('span', null, t('personaProvider')),
      h(
        'select',
        { 'aria-label': t('personaProvider'), value: provider, onChange: (event: { target: HTMLSelectElement }) => selectProvider(event.target.value) },
        h('option', { value: '' }, t('personaInherit')),
        provider !== '' && !providers.some(entry => entry.id === provider) ? h('option', { value: provider }, `${provider} (${t('personaUnavailable')})`) : null,
        providers.map(entry => h('option', { key: entry.id, value: entry.id }, entry.name))
      )
    ),
    h(
      'label',
      { className: formCss.field },
      h('span', null, t('personaModel')),
      h(
        'select',
        {
          'aria-label': t('personaModel'),
          value: model,
          disabled: provider === '' || loading,
          onChange: (event: { target: HTMLSelectElement }) =>
            props.onChange(updateRoleReasoning(updateFrontmatter(updateFrontmatter(props.text, 'provider', provider), 'model', event.target.value), ''))
        },
        h('option', { value: '', disabled: provider !== '' }, provider === '' ? t('personaInherit') : loading ? t('loading') : t('personaSelectModel')),
        model !== '' && !models.some(entry => entry.id === model) ? h('option', { value: model }, `${model} (${t('personaUnavailable')})`) : null,
        models.map(entry => h('option', { key: entry.id, value: entry.id }, entry.name))
      )
    ),
    h(
      'label',
      { className: formCss.field },
      h('span', null, t('personaReasoningEffort')),
      h(
        'select',
        {
          'aria-label': t('personaReasoningEffort'),
          value: fields.reasoningEffort,
          disabled: effortLoading,
          onChange: (event: { target: HTMLSelectElement }) => props.onChange(updateRoleReasoning(props.text, event.target.value))
        },
        h('option', { value: '' }, effortLoading ? t('loading') : t('personaEffortAutomatic')),
        fields.reasoningEffort !== '' && !efforts.some(effort => effort.id === fields.reasoningEffort)
          ? h('option', { value: fields.reasoningEffort }, `${fields.reasoningEffort} (${t(reasoning?.route === route ? 'personaUnavailable' : 'personaEffortSaved')})`)
          : null,
        efforts.map(effort =>
          h(
            'option',
            { key: effort.id, value: effort.id, title: effort.description },
            reasoning?.value?.defaultEffort === effort.id ? `${effort.name} (${t('personaEffortModelDefault')})` : effort.name
          )
        )
      )
    ),
    (() => {
      const nameCounts = new Map<string, number>()
      for (const preset of presets) nameCounts.set(preset.name, (nameCounts.get(preset.name) ?? 0) + 1)
      const options = presets.map(preset => {
        const value = (nameCounts.get(preset.name) ?? 0) > 1 ? preset.id : preset.name
        const scopeLabel = preset.scope === 'user' ? t('personaExtensionPresetScopeUser') : t('personaExtensionPresetScopeWorkspace')
        return { key: `${preset.scope}:${preset.id}`, value, label: `${preset.name} (${scopeLabel} · ${preset.enabledCount})` }
      })
      const savedKnown = fields.extensionPreset === '' || fields.extensionPreset === 'none' || options.some(o => o.value === fields.extensionPreset)
      return h(
        'label',
        { className: formCss.field },
        h('span', null, t('personaExtensionPreset')),
        h(
          'select',
          {
            'aria-label': t('personaExtensionPreset'),
            value: fields.extensionPreset,
            disabled: props.disabled,
            onChange: (event: { target: HTMLSelectElement }) => props.onChange(updateRoleExtensionPreset(props.text, event.target.value))
          },
          h('option', { value: '' }, t('personaExtensionPresetInherit')),
          h('option', { value: 'none' }, t('personaExtensionPresetNone')),
          !savedKnown ? h('option', { value: fields.extensionPreset }, `${fields.extensionPreset} (${t('personaEffortSaved')})`) : null,
          options.map(option => h('option', { key: option.key, value: option.value }, option.label))
        )
      )
    })(),
    providerError || modelError || effortError === route
      ? h(
          'div',
          { role: 'alert', className: `${formCss.fieldError} ${formCss.full}` },
          t('personaCatalogError'),
          h('button', { type: 'button', onClick: () => setRevision(value => value + 1) }, t('refresh'))
        )
      : null,
    ignoredRoute ? h('p', { className: `${formCss.hint} ${formCss.full}`, role: 'status' }, t('personaRouteIgnored')) : null,
    // The route the child will actually run with, resolved from the two
    // selectors above.
    h('p', { className: `${formCss.hint} ${formCss.full}` }, props.t('personaRouteCurrent'), h('code', null, hasRoute ? `${provider} / ${model}` : props.t('personaInherit')))
  )
}
