/** Enterprise GPO team-policy viewer and subscription binder modal. */
import { Fragment, createElement as h, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { parseEnterprisePolicyDocument, parsePolicyLink, type EnterprisePolicyDocument, type PolicyLayerOrigin } from '../../../../market-contracts/src/index.js'
import { bindPolicy, syncPolicy, unbindPolicy, type EnterprisePolicyOverview } from '../../api.js'
import type { Translate } from '../../i18n.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { KvGrid, kvCell } from '../../ui/DetailRows.js'
import { clientErrorMessage } from '../../ui/error-message.js'
import { lastChangeLabel } from '../../ui/last-change.js'
import formCss from '../../ui/form.module.css'
import panelCss from '../../ui/panel.module.css'
import css from './market.module.css'

export type PolicyBindMode = 'url' | 'file' | 'json'

export interface PolicyPrefill {
  mode?: PolicyBindMode
  url?: string
  pubkey?: string
  jsonText?: string
}

export interface PolicyModalProps {
  t: Translate
  policy: EnterprisePolicyOverview | undefined
  prefill?: PolicyPrefill
  onClose: () => void
  onUpdated: (next: EnterprisePolicyOverview, notice: string) => Promise<void> | void
}

function layerLabel(t: Translate, layer: PolicyLayerOrigin | undefined): string {
  if (layer === 'os-managed') return t('policyLayerOsManaged')
  if (layer === 'workspace') return t('policyLayerWorkspace')
  return t('policyLayerUserSub')
}

export function PolicyModal({ t, policy, prefill, onClose, onUpdated }: PolicyModalProps): ReactNode {
  const initialMode: PolicyBindMode =
    prefill?.mode ??
    (prefill?.jsonText !== undefined ? 'json' : prefill?.url !== undefined ? 'url' : policy?.binding?.filePath !== undefined ? 'file' : policy?.binding?.hasInline ? 'json' : 'url')
  const [mode, setMode] = useState<PolicyBindMode>(initialMode)
  const [url, setUrl] = useState(prefill?.url ?? policy?.binding?.url ?? '')
  const [filePath, setFilePath] = useState(policy?.binding?.filePath ?? '')
  const [jsonText, setJsonText] = useState(prefill?.jsonText ?? '')
  const [pubkey, setPubkey] = useState(prefill?.pubkey ?? policy?.binding?.pubkey ?? '')
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState<string | undefined>(undefined)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (prefill === undefined) return
    if (prefill.mode !== undefined) setMode(prefill.mode)
    else if (prefill.jsonText !== undefined) setMode('json')
    else if (prefill.url !== undefined) setMode('url')
    if (prefill.url !== undefined) setUrl(prefill.url)
    if (prefill.pubkey !== undefined) setPubkey(prefill.pubkey)
    if (prefill.jsonText !== undefined) setJsonText(prefill.jsonText)
    setAlert(undefined)
  }, [prefill])

  const handleUrlChange = (value: string): void => {
    const trimmed = value.trim()
    if (trimmed.toLowerCase().startsWith('dsh://agent-plugins/policy')) {
      const parsed = parsePolicyLink(trimmed)
      if (parsed.ok) {
        setUrl(parsed.intent.url)
        if (parsed.intent.pubkey !== undefined) setPubkey(parsed.intent.pubkey)
        setAlert(undefined)
        return
      }
    }
    setUrl(value)
  }

  const handleBind = async (): Promise<void> => {
    setAlert(undefined)
    let resolvedUrl = url.trim()
    let resolvedPubkey = pubkey.trim()
    const payload: { url?: string; filePath?: string; inlinePolicy?: EnterprisePolicyDocument; pubkey?: string } = {}

    if (mode === 'url') {
      if (resolvedUrl.toLowerCase().startsWith('dsh://')) {
        const parsed = parsePolicyLink(resolvedUrl)
        if (!parsed.ok) {
          setAlert(parsed.error)
          return
        }
        resolvedUrl = parsed.intent.url
        if (parsed.intent.pubkey !== undefined && resolvedPubkey === '') resolvedPubkey = parsed.intent.pubkey
      }
      if (resolvedUrl === '') {
        setAlert(t('detailRequired'))
        return
      }
      payload.url = resolvedUrl
    } else if (mode === 'file') {
      const resolvedPath = filePath.trim()
      if (resolvedPath === '') {
        setAlert(t('detailRequired'))
        return
      }
      payload.filePath = resolvedPath
    } else {
      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(jsonText)
      } catch {
        setAlert(t('policyInvalidJson'))
        return
      }
      const checked = parseEnterprisePolicyDocument(parsedJson)
      if (!checked.ok) {
        setAlert(checked.error)
        return
      }
      payload.inlinePolicy = checked.document
    }

    if (resolvedPubkey !== '') payload.pubkey = resolvedPubkey

    setBusy(true)
    try {
      const next = await bindPolicy(payload)
      await onUpdated(next, t('policyBoundNotice'))
    } catch (error) {
      setAlert(clientErrorMessage(t, error))
    } finally {
      setBusy(false)
    }
  }

  const handleSync = async (): Promise<void> => {
    setAlert(undefined)
    setBusy(true)
    try {
      const next = await syncPolicy()
      await onUpdated(next, t('policySyncedNotice'))
    } catch (error) {
      setAlert(clientErrorMessage(t, error))
    } finally {
      setBusy(false)
    }
  }

  const handleUnbind = async (): Promise<void> => {
    setAlert(undefined)
    setBusy(true)
    try {
      const next = await unbindPolicy()
      await onUpdated(next, t('policyUnboundNotice'))
    } catch (error) {
      setAlert(clientErrorMessage(t, error))
    } finally {
      setBusy(false)
    }
  }

  const active = policy?.active === true
  const gov = policy?.governance
  const canUnbind = policy?.binding !== undefined && policy.osManaged !== true
  const canSync = active || policy?.binding !== undefined
  const lastSyncText = policy?.lastSyncedAt === undefined ? t('policyNeverSynced') : (lastChangeLabel(t, policy.lastSyncedAt) ?? policy.lastSyncedAt)

  const segment = (value: PolicyBindMode, label: string): ReactNode =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': mode === value,
        onClick: () => setMode(value)
      },
      label
    )

  return h(DetailModal, {
    open: true,
    onClose,
    title: t('policyModalTitle'),
    description: t('policyModalDesc'),
    alert,
    size: 'lg',
    height: 'auto',
    frame: false,
    closeLabel: t('cancel'),
    actions: [
      canUnbind ? h(Button, { key: 'unbind', variant: 'ghost', disabled: busy, onClick: () => void handleUnbind() }, t('policyUnbind')) : null,
      canSync ? h(Button, { key: 'sync', variant: 'outline', disabled: busy, onClick: () => void handleSync() }, t('policySyncNow')) : null,
      h(Button, { key: 'close', variant: 'outline', disabled: busy, onClick: onClose }, t('cancel')),
      h(Button, { key: 'bind', variant: 'primary', disabled: busy, onClick: () => void handleBind() }, t('policyBindSubmit'))
    ],
    children: h(
      Fragment,
      null,
      policy?.osManaged === true ? h('div', { className: css.installConfirmWarn, role: 'status' }, t('policyOsManagedNotice')) : null,
      policy?.lastSyncError !== undefined
        ? h(
            'div',
            { className: css.warnLine, role: 'alert' },
            policy.staleCache ? t('policyStaleCacheWarn', { error: policy.lastSyncError }) : t('policySyncErrorWarn', { error: policy.lastSyncError })
          )
        : null,
      h(
        'div',
        { className: panelCss.block },
        h(
          'div',
          { className: css.policyTagRow },
          h(Tag, { tone: active ? 'success' : 'neutral' }, active ? t('policyStatusActive') : t('policyStatusInactive')),
          active && gov !== undefined
            ? h(Tag, { tone: gov.allowUserSources ? 'info' : 'warning' }, gov.allowUserSources ? t('policyModeBaseline') : t('policyModeAllowlist'))
            : null,
          active && policy?.channel !== undefined ? h(Tag, { tone: 'quiet' }, policy.channel) : null
        ),
        active && policy !== undefined
          ? h(KvGrid, {
              cells: [
                kvCell(t('policyOrgLabel'), `${policy.orgName ?? ''} (${policy.orgId ?? ''})`),
                kvCell(t('policyRevisionLabel'), policy.revision ?? '-', true),
                kvCell(t('policyLayerLabel'), layerLabel(t, policy.layer)),
                kvCell(t('policyLastSyncLabel'), lastSyncText),
                kvCell(t('policySourcesCountLabel'), String(policy.managedSourcesCount)),
                kvCell(t('policyRequiredCountLabel'), String(policy.requiredCount)),
                kvCell(t('policyRecommendedCountLabel'), String(policy.recommendedCount)),
                kvCell(t('policyBlockedCountLabel'), String(policy.blockedCount)),
                kvCell(t('policyPresetsCountLabel'), String(policy.managedPresetsCount))
              ]
            })
          : null
      ),
      active && gov !== undefined
        ? h(
            'div',
            { className: panelCss.block },
            h('h4', { className: panelCss.blockHead }, t('policyGovernanceDetails')),
            h(
              'div',
              { className: css.policyTagRow },
              h(Tag, { tone: gov.allowUserSources ? 'neutral' : 'warning' }, gov.allowUserSources ? t('policyGovUserSourcesOn') : t('policyGovUserSourcesOff')),
              h(Tag, { tone: gov.allowExternalHooks ? 'warning' : 'success' }, gov.allowExternalHooks ? t('policyGovHooksOn') : t('policyGovHooksOff')),
              h(Tag, { tone: gov.allowExternalStdioMcp ? 'warning' : 'success' }, gov.allowExternalStdioMcp ? t('policyGovStdioOn') : t('policyGovStdioOff')),
              h(Tag, { tone: gov.allowHttpArchives ? 'info' : 'neutral' }, gov.allowHttpArchives ? t('policyGovHttpArchiveOn') : t('policyGovHttpArchiveOff'))
            )
          )
        : null,
      h(
        'div',
        { className: `${panelCss.block} ${css.policySection}` },
        h('h4', { className: panelCss.blockHead }, t('policyBindSection')),
        h('div', { className: formCss.seg }, segment('url', t('policyModeUrl')), segment('file', t('policyModeFile')), segment('json', t('policyModeJson'))),
        mode === 'url'
          ? h(
              'label',
              { className: formCss.field },
              h('span', null, t('policyUrlLabel')),
              h('input', {
                value: url,
                placeholder: t('policyUrlPh'),
                'aria-label': t('policyUrlLabel'),
                onChange: (event: { target: HTMLInputElement }) => handleUrlChange(event.target.value)
              })
            )
          : mode === 'file'
            ? h(
                'label',
                { className: formCss.field },
                h('span', null, t('policyFilePathLabel')),
                h('input', {
                  value: filePath,
                  placeholder: t('policyFilePathPh'),
                  'aria-label': t('policyFilePathLabel'),
                  onChange: (event: { target: HTMLInputElement }) => setFilePath(event.target.value)
                })
              )
            : h(
                'div',
                { className: formCss.field },
                h(
                  'div',
                  { className: css.policyUploadRow },
                  h('span', null, t('policyJsonLabel')),
                  h(
                    Button,
                    {
                      variant: 'outline',
                      size: 'sm',
                      disabled: busy,
                      onClick: () => fileInputRef.current?.click()
                    },
                    t('policyUploadJson')
                  ),
                  h('input', {
                    ref: fileInputRef,
                    type: 'file',
                    accept: '.json,application/json',
                    className: css.policyFileInput,
                    onChange: (event: { target: HTMLInputElement }) => {
                      const file = event.target.files?.[0]
                      if (file === undefined) return
                      void file.text().then(text => setJsonText(text))
                    }
                  })
                ),
                h('textarea', {
                  className: formCss.jsonArea,
                  value: jsonText,
                  placeholder: t('policyJsonPh'),
                  'aria-label': t('policyJsonLabel'),
                  onChange: (event: { target: HTMLTextAreaElement }) => setJsonText(event.target.value)
                })
              ),
        h(
          'label',
          { className: formCss.field },
          h('span', null, t('policyPubkeyLabel')),
          h('input', {
            value: pubkey,
            placeholder: t('policyPubkeyPh'),
            'aria-label': t('policyPubkeyLabel'),
            onChange: (event: { target: HTMLInputElement }) => setPubkey(event.target.value)
          })
        )
      )
    )
  })
}
