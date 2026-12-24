/** Enterprise GPO team-policy viewer, subscription binder, and doctor modal. */
import { Fragment, createElement as h, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, SegmentedControl, SegmentedTabs, Tag, type TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  parseEnterprisePolicyDocument,
  parsePolicyLink,
  type EnterprisePolicyBindInput,
  type EnterprisePolicyOverview,
  type PolicyDiagnostic,
  type PolicyLayerOrigin
} from '../../../../market-contracts/src/index.js'
import { approvePolicy, bindPolicy, syncPolicy, unbindPolicy } from '../../api.js'
import type { Translate } from '../../i18n.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { KvGrid, kvCell } from '../../ui/DetailRows.js'
import { clientErrorMessage } from '../../ui/error-message.js'
import { lastChangeLabel } from '../../ui/last-change.js'
import formCss from '../../ui/form.module.css'
import panelCss from '../../ui/panel.module.css'
import css from './market.module.css'

export type PolicyBindMode = 'url' | 'file' | 'json'
type PolicyModalTab = 'overview' | 'doctor'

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

function diagnosticTone(severity: PolicyDiagnostic['severity']): TagTone {
  if (severity === 'error') return 'danger'
  if (severity === 'warn') return 'warning'
  return 'info'
}

function renderPathList(t: Translate, title: string, items: readonly string[] | undefined): ReactNode {
  return h(
    'div',
    { className: panelCss.block },
    h('h4', { className: panelCss.blockHead }, title),
    items !== undefined && items.length > 0
      ? h(
          'ul',
          { className: css.policyPathList },
          items.map(item => h('li', { key: item, className: css.policyPathItem }, item))
        )
      : h('div', { className: css.installConfirmMeta }, t('policyDoctorNone'))
  )
}

function renderDoctorTab(t: Translate, policy: EnterprisePolicyOverview | undefined, lastSyncText: string): ReactNode {
  const behavior = policy?.managedSourcesBehavior ?? policy?.governance.managedSourcesBehavior ?? 'merge'
  const diagnostics = policy?.diagnostics ?? []
  const activeLayersText = policy?.layers !== undefined && policy.layers.length > 0 ? policy.layers.map(layer => layerLabel(t, layer)).join(', ') : t('policyDoctorNone')
  const skippedLayersText =
    policy?.skippedLayers !== undefined && policy.skippedLayers.length > 0 ? policy.skippedLayers.map(layer => layerLabel(t, layer)).join(', ') : t('policyDoctorNone')

  const cacheStatusTag =
    policy?.failClosedBlocked === true
      ? h(Tag, { tone: 'danger' }, t('policyDoctorFailClosedBlocked'))
      : policy?.cacheExpired === true
        ? h(Tag, { tone: 'warning' }, t('policyDoctorCacheStatusExpired'))
        : policy?.staleCache === true
          ? h(Tag, { tone: 'warning' }, t('policyDoctorCacheStatusStale'))
          : policy?.cacheExpiresAt !== undefined || policy?.lastSyncedAt !== undefined
            ? h(Tag, { tone: 'success' }, t('policyDoctorCacheStatusFresh'))
            : null

  return h(
    Fragment,
    null,
    policy?.failClosedBlocked === true ? h('div', { className: css.policyApprovalCard, role: 'alert' }, t('policyDoctorFailClosedWarn')) : null,
    h(
      'div',
      { className: panelCss.block },
      h(
        'div',
        { className: css.policyTagRow },
        cacheStatusTag,
        h(Tag, { tone: behavior === 'first-wins' ? 'info' : 'neutral' }, behavior === 'first-wins' ? t('policyDoctorBehaviorFirstWins') : t('policyDoctorBehaviorMerge'))
      ),
      h(KvGrid, {
        cells: [
          kvCell(t('policyDoctorWinningLayer'), policy?.layer !== undefined ? layerLabel(t, policy.layer) : t('policyDoctorNone')),
          kvCell(t('policyDoctorActiveLayers'), activeLayersText),
          kvCell(t('policyDoctorSkippedLayers'), skippedLayersText),
          kvCell(t('policyDoctorMergeBehavior'), behavior === 'first-wins' ? t('policyDoctorBehaviorFirstWins') : t('policyDoctorBehaviorMerge')),
          kvCell(t('policyDoctorCacheExpiresAt'), policy?.cacheExpiresAt ?? t('policyDoctorNone'), true),
          kvCell(t('policyLastSyncLabel'), lastSyncText)
        ]
      })
    ),
    renderPathList(t, t('policyDoctorDropInFiles'), policy?.dropInFiles),
    renderPathList(t, t('policyDoctorSeedDirs'), policy?.seedDirs),
    h(
      'div',
      { className: panelCss.block },
      h('h4', { className: panelCss.blockHead }, t('policyDoctorDiagnosticsTitle', { count: String(diagnostics.length) })),
      diagnostics.length === 0
        ? h('div', { className: css.installConfirmMeta }, t('policyDoctorDiagnosticsEmpty'))
        : h(
            'div',
            { className: css.policyDiagTableWrap },
            h(
              'table',
              { className: css.policyDiagTable },
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, t('policyDoctorColSeverity')),
                  h('th', null, t('policyDoctorColAction')),
                  h('th', null, t('policyDoctorColField')),
                  h('th', null, t('policyDoctorColMessage'))
                )
              ),
              h(
                'tbody',
                null,
                diagnostics.map((entry, idx) => {
                  const fieldText = [entry.layer === undefined ? undefined : layerLabel(t, entry.layer), entry.field].filter(Boolean).join(' · ') || '-'
                  return h(
                    'tr',
                    { key: `${entry.action}:${entry.field ?? ''}:${idx}` },
                    h('td', null, h(Tag, { tone: diagnosticTone(entry.severity) }, entry.severity)),
                    h('td', { className: css.policyDiagMono }, entry.action),
                    h('td', { className: css.policyDiagMono }, fieldText),
                    h('td', null, entry.message)
                  )
                })
              )
            )
          )
    )
  )
}

export function PolicyModal({ t, policy, prefill, onClose, onUpdated }: PolicyModalProps): ReactNode {
  const initialMode: PolicyBindMode =
    prefill?.mode ??
    (prefill?.jsonText !== undefined ? 'json' : prefill?.url !== undefined ? 'url' : policy?.binding?.filePath !== undefined ? 'file' : policy?.binding?.hasInline ? 'json' : 'url')
  const [tab, setTab] = useState<PolicyModalTab>('overview')
  const [mode, setMode] = useState<PolicyBindMode>(initialMode)
  const [url, setUrl] = useState(prefill?.url ?? policy?.binding?.url ?? '')
  const [filePath, setFilePath] = useState(policy?.binding?.filePath ?? '')
  const [jsonText, setJsonText] = useState(prefill?.jsonText ?? '')
  const [pubkey, setPubkey] = useState(prefill?.pubkey ?? policy?.binding?.pubkey ?? '')
  const [authToken, setAuthToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState<string | undefined>(undefined)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const tabsId = useId()

  useEffect(() => {
    if (prefill === undefined) return
    setTab('overview')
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
    const resolvedToken = authToken.trim()
    const payload: EnterprisePolicyBindInput = {}

    if (mode === 'url') {
      if (resolvedUrl.toLowerCase().startsWith('dsh://')) {
        const parsed = parsePolicyLink(resolvedUrl)
        if (!parsed.ok) {
          setTab('overview')
          setAlert(parsed.error)
          return
        }
        resolvedUrl = parsed.intent.url
        if (parsed.intent.pubkey !== undefined && resolvedPubkey === '') resolvedPubkey = parsed.intent.pubkey
      }
      if (resolvedUrl === '') {
        setTab('overview')
        setAlert(t('detailRequired'))
        return
      }
      payload.url = resolvedUrl
    } else if (mode === 'file') {
      const resolvedPath = filePath.trim()
      if (resolvedPath === '') {
        setTab('overview')
        setAlert(t('detailRequired'))
        return
      }
      payload.filePath = resolvedPath
    } else {
      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(jsonText)
      } catch {
        setTab('overview')
        setAlert(t('policyInvalidJson'))
        return
      }
      const checked = parseEnterprisePolicyDocument(parsedJson)
      if (!checked.ok) {
        setTab('overview')
        setAlert(checked.error)
        return
      }
      payload.inlinePolicy = checked.document
    }

    if (resolvedPubkey !== '') payload.pubkey = resolvedPubkey
    if (resolvedToken !== '') payload.authToken = resolvedToken

    setBusy(true)
    try {
      const next = await bindPolicy(payload)
      setAuthToken('')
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

  const handleApprove = async (): Promise<void> => {
    const fingerprint = policy?.approvalPendingFingerprint
    if (fingerprint === undefined || fingerprint === '') return
    setAlert(undefined)
    setBusy(true)
    try {
      const next = await approvePolicy(fingerprint)
      await onUpdated(next, t('policyApprovedNotice'))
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

  const overviewTabId = `${tabsId}-overview`
  const overviewPanelId = `${tabsId}-overview-panel`
  const doctorTabId = `${tabsId}-doctor`
  const doctorPanelId = `${tabsId}-doctor-panel`

  const strictMarketplacesTag =
    gov?.strictKnownMarketplaces === undefined
      ? h(Tag, { tone: 'neutral' }, t('policyGovStrictMarketplacesOff'))
      : gov.strictKnownMarketplaces.length === 0
        ? h(Tag, { tone: 'warning' }, t('policyGovStrictMarketplacesBlockAll'))
        : h(Tag, { tone: 'info' }, t('policyGovStrictMarketplacesOn', { count: String(gov.strictKnownMarketplaces.length) }))

  const strictPluginOnlyTag =
    gov?.strictPluginOnlyCustomization === true
      ? h(Tag, { tone: 'warning' }, t('policyGovStrictPluginOnlyOn'))
      : Array.isArray(gov?.strictPluginOnlyCustomization) && gov.strictPluginOnlyCustomization.length > 0
        ? h(Tag, { tone: 'warning' }, t('policyGovStrictPluginOnlySurfaces', { surfaces: gov.strictPluginOnlyCustomization.join(', ') }))
        : h(Tag, { tone: 'neutral' }, t('policyGovStrictPluginOnlyOff'))

  const managedInstructionsTag =
    gov?.managedInstructions !== undefined && gov.managedInstructions !== ''
      ? h(Tag, { tone: 'info' }, t('policyGovManagedInstructionsOn'))
      : h(Tag, { tone: 'neutral' }, t('policyGovManagedInstructionsOff'))

  const overviewPanel = h(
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
    policy?.approvalRequired === true
      ? h(
          'section',
          { className: css.policyApprovalCard, role: 'region', 'aria-label': t('policyApprovalTitle') },
          h(
            'div',
            { className: css.policyApprovalHead },
            h(Tag, { tone: 'warning' }, t('policyApprovalBadge')),
            h('span', { className: css.policyApprovalTitle }, t('policyApprovalTitle'))
          ),
          h('p', { className: css.policyApprovalDesc }, t('policyApprovalDesc')),
          policy.approvalPendingFingerprint === undefined
            ? null
            : h('div', { className: css.policyApprovalFingerprint }, t('policyApprovalFingerprint', { fingerprint: policy.approvalPendingFingerprint })),
          policy.approvalSummary !== undefined && policy.approvalSummary.length > 0
            ? h(
                'ul',
                { className: css.policyApprovalList },
                policy.approvalSummary.map(item => h('li', { key: item }, item))
              )
            : null,
          h(
            'div',
            { className: css.policyApprovalActions },
            h(
              Button,
              {
                variant: 'primary',
                size: 'sm',
                disabled: busy || policy.approvalPendingFingerprint === undefined,
                onClick: () => void handleApprove()
              },
              t('policyApprovalButton')
            )
          )
        )
      : null,
    h(
      'div',
      { className: panelCss.block },
      h(
        'div',
        { className: css.policyTagRow },
        h(Tag, { tone: active ? 'success' : 'neutral' }, active ? t('policyStatusActive') : t('policyStatusInactive')),
        active && gov !== undefined ? h(Tag, { tone: gov.allowUserSources ? 'info' : 'warning' }, gov.allowUserSources ? t('policyModeBaseline') : t('policyModeAllowlist')) : null,
        active && policy?.channel !== undefined ? h(Tag, { tone: 'quiet' }, policy.channel) : null,
        policy?.approvalRequired === true ? h(Tag, { tone: 'warning' }, t('policyApprovalBadge')) : null,
        canSync
          ? h(
              Button,
              {
                size: 'sm',
                variant: 'outline',
                disabled: busy,
                onClick: () => void handleSync()
              },
              t('policySyncNow')
            )
          : null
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
            h(Tag, { tone: gov.allowHttpArchives ? 'info' : 'neutral' }, gov.allowHttpArchives ? t('policyGovHttpArchiveOn') : t('policyGovHttpArchiveOff')),
            strictMarketplacesTag,
            gov.blockedMarketplaces !== undefined && gov.blockedMarketplaces.length > 0
              ? h(Tag, { tone: 'warning' }, t('policyGovBlockedMarketplacesCount', { count: String(gov.blockedMarketplaces.length) }))
              : null,
            strictPluginOnlyTag,
            managedInstructionsTag
          )
        )
      : null,
    h(
      'div',
      { className: `${panelCss.block} ${css.policySection}` },
      h('h4', { className: panelCss.blockHead }, t('policyBindSection')),
      h(SegmentedControl<PolicyBindMode>, {
        id: 'policy-bind-mode',
        value: mode,
        options: [
          { value: 'url', label: t('policyModeUrl') },
          { value: 'file', label: t('policyModeFile') },
          { value: 'json', label: t('policyModeJson') }
        ],
        label: t('policyBindSection'),
        disabled: busy,
        className: formCss.segSelf,
        onChange: setMode
      }),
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
      ),
      h(
        'div',
        { className: formCss.field },
        h(
          'div',
          { className: formCss.rowHead },
          h('span', null, t('policyAuthTokenLabel')),
          policy?.binding?.hasAuthToken === true ? h(Tag, { tone: 'info' }, t('policyAuthTokenBound')) : null
        ),
        h('input', {
          type: 'password',
          autoComplete: 'off',
          value: authToken,
          placeholder: t('policyAuthTokenPh'),
          'aria-label': t('policyAuthTokenLabel'),
          onChange: (event: { target: HTMLInputElement }) => setAuthToken(event.target.value)
        })
      )
    )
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
      h(Button, { key: 'close', variant: 'outline', disabled: busy, onClick: onClose }, t('cancel')),
      h(Button, { key: 'bind', variant: 'primary', disabled: busy, onClick: () => void handleBind() }, t('policyBindSubmit'))
    ],
    children: h(
      Fragment,
      null,
      h(SegmentedTabs<PolicyModalTab>, {
        className: css.policyTabs,
        size: 'sm',
        value: tab,
        onChange: setTab,
        label: t('policyTabsLabel'),
        items: [
          { value: 'overview', id: overviewTabId, panelId: overviewPanelId, label: t('policyTabOverview') },
          { value: 'doctor', id: doctorTabId, panelId: doctorPanelId, label: t('policyTabDoctor') }
        ]
      }),
      tab === 'overview'
        ? h('div', { role: 'tabpanel', id: overviewPanelId, 'aria-labelledby': overviewTabId }, overviewPanel)
        : h('div', { role: 'tabpanel', id: doctorPanelId, 'aria-labelledby': doctorTabId }, renderDoctorTab(t, policy, lastSyncText))
    )
  })
}
