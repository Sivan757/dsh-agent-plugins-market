import { Fragment, useState, type ReactNode } from 'react'
import { createElement as h } from 'react'
import { Button, IconRefreshOutlineMedium, IconSearchOutlineMedium, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { DetailModal } from '../../ui/DetailModal.js'
import { StatusBand, bandTone } from '../../ui/StatusBand.js'
import { DiagnoseBlock } from '../../ui/DiagnoseBlock.js'
import { FAILURE_GUIDANCE_LABEL, failureGuidanceKey } from '../../ui/failure-guidance.js'
import type { Translate } from '../../i18n.js'
import type { McpStatusEntry } from '../../api.js'
import { mcpDetailActions } from './detail-actions.js'
import { clientErrorMessage } from '../../ui/error-message.js'
import { TOOL_PAGE_SIZE, toolParameterRows } from './detail-helpers.js'
import { KvGrid, kvCell } from '../../ui/DetailRows.js'
import { McpCredentialFields, credentialUsage, literalSeats, type McpSecretEntry } from '../../ui/McpCredentialFields.js'
import type { CredentialApi } from '../../credentials.js'
import { displayText } from '../../ui/translated-text.js'
import { useAssistantEnabled } from '../../ui/capabilities.js'
import { useTranslationEnabled } from '../../ui/translation-enabled.js'
import { hintProps, hoverHint } from '../../ui/hover-hint.js'
import { mcpCardState, mcpConnectionNote, mcpDisplayName, mcpDotState, mcpStateLabel, mcpTagTone } from './state-helpers.js'
import { mcpProviderBucket, mcpToolRows } from './mcp-status-view-model.js'
import { copyText, diagnosticsText } from '../../ui/diagnostics.js'
import { setMcpServerTool, setMcpServerToolLoading } from '../../api.js'
import css from './mcp-status.module.css'
import detailCss from '../../ui/detail.module.css'
import panelCss from '../../ui/panel.module.css'

export function McpDetailModal({
  entry,
  now = Date.now(),
  t,
  credentials,
  showOriginal = false,
  readOnly = false,
  onClose,
  onRetry,
  onReauthorize,
  onProbe,
  onDelete,
  onRefresh
}: {
  entry: McpStatusEntry
  /** The panel's clock, so a retry countdown reads the same here as on the card. */
  now?: number
  t: Translate
  /** Host credential wire for fixing `needs-credentials` servers directly in Detail. */
  credentials?: CredentialApi
  /** The panel's text view, and the switch that drives it. */
  showOriginal?: boolean
  /** Prevent global tool-filter and authentication changes in preset details. */
  readOnly?: boolean
  onClose: () => void
  onRetry: (entryId: string) => Promise<McpStatusEntry>
  onReauthorize: (id: string, serverName: string, reset?: boolean) => Promise<{ entry: McpStatusEntry; authorizationUrl?: string }>
  onProbe?: (serverName: string) => Promise<Record<string, unknown>>
  /** Remove one personal MCP declaration from `~/.agents/mcp.json`; absent on read-only surfaces. */
  onDelete?: (entry: McpStatusEntry) => Promise<void>
  onRefresh: (id: string) => Promise<McpStatusEntry>
}): ReactNode {
  const [pending, setPending] = useState(false)
  const [confirmAuth, setConfirmAuth] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [authUrlOverride, setAuthUrlOverride] = useState<string | undefined>()
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>()
  const [probedToolNames, setProbedToolNames] = useState<string[] | undefined>()
  const [toolBusy, setToolBusy] = useState(false)
  const [toolsExpanded, setToolsExpanded] = useState(false)
  const [toolSearch, setToolSearch] = useState('')
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({})
  // The dialog renders the panel's view and flips that same state, so the two
  // switches are one control seen from two places rather than two states.
  const translationEnabled = useTranslationEnabled()
  const assistantEnabled = useAssistantEnabled()
  const view = { original: !translationEnabled || showOriginal === true }
  const actions = mcpDetailActions(entry)
  const guidance = failureGuidanceKey({ code: entry.code, reason: entry.reason, causes: entry.causes })
  const guidanceSentence = guidance === undefined ? '' : t(FAILURE_GUIDANCE_LABEL[guidance])
  const tools = mcpToolRows(entry, probedToolNames)
  const totalToolCount = probedToolNames !== undefined ? tools.length : (entry.advertisedToolCount ?? tools.length)
  const onlyLoaderObserved =
    probedToolNames === undefined && entry.state === 'connected' && entry.toolLoading === 'on-demand' && entry.tools.every(tool => tool.name === 'load_tools')
  const needle = toolSearch.trim().toLowerCase()
  const matchingTools = needle === '' ? tools : tools.filter(tool => tool.name.toLowerCase().includes(needle))
  const shownTools = toolsExpanded ? matchingTools : matchingTools.slice(0, TOOL_PAGE_SIZE)
  const hiddenToolCount = matchingTools.length - shownTools.length
  // A foreign mount belongs to another owner and a host-observed row has no
  // declaration here, so both stay read-only; a declared server is this
  // plugin's to edit, probe, and pick tools for.
  const editableServer = entry.suiteId !== undefined && entry.serverKey !== undefined && entry.state !== 'foreign'
  const isHostOwned = mcpProviderBucket(entry) === 'host'
  const toolsEditable = editableServer && !readOnly
  const currentToolLoading: 'eager' | 'on-demand' = entry.toolLoading ?? 'on-demand'
  const toggleTool = (tool: string, enabled: boolean): void => {
    const suiteId = entry.suiteId
    const serverKey = entry.serverKey
    if (!toolsEditable || suiteId === undefined || serverKey === undefined) return
    setToolBusy(true)
    setFeedback(undefined)
    void setMcpServerTool(suiteId, serverKey, tool, enabled)
      .then(() => onRefresh(entry.id))
      .catch(reason => setFeedback({ error: true, text: clientErrorMessage(t, reason) }))
      .finally(() => setToolBusy(false))
  }
  const toggleToolLoading = (next: 'eager' | 'on-demand'): void => {
    const suiteId = entry.suiteId
    const serverKey = entry.serverKey
    if (!toolsEditable || suiteId === undefined || serverKey === undefined) return
    setToolBusy(true)
    setFeedback(undefined)
    void setMcpServerToolLoading(suiteId, serverKey, next)
      .then(() => onRefresh(entry.id))
      .catch(reason => setFeedback({ error: true, text: clientErrorMessage(t, reason) }))
      .finally(() => setToolBusy(false))
  }
  const probe = async (): Promise<void> => {
    if (readOnly || onProbe === undefined) return
    setPending(true)
    setFeedback(undefined)
    try {
      const result = await onProbe(entry.name)
      const ok = result['ok'] === true
      if (ok) {
        const discovered = Array.isArray(result['toolNames']) ? result['toolNames'].filter((item): item is string => typeof item === 'string') : []
        if (discovered.length > 0) setProbedToolNames(discovered)
        const durationMs = typeof result['durationMs'] === 'number' ? Math.round(result['durationMs']) : 0
        const truncated = result['truncated'] === true
        const summary = t(truncated ? 'mcpProbeSummaryTruncated' : 'mcpProbeSummary', { count: discovered.length, ms: durationMs })
        setFeedback({ error: false, text: summary })
      } else {
        const stage = typeof result['stage'] === 'string' ? result['stage'] : 'connect'
        const rawMessage = typeof result['message'] === 'string' ? result['message'] : typeof result['error'] === 'string' ? result['error'] : undefined
        const errorText = rawMessage !== undefined ? t('mcpProbeFailedStage', { stage, message: rawMessage }) : t('mcpStillUnavailable')
        setFeedback({ error: true, text: errorText })
      }
    } catch (reason) {
      setFeedback({ error: true, text: t('actionFail') + ': ' + clientErrorMessage(t, reason) })
    } finally {
      setPending(false)
    }
  }
  const run = async (authorize: boolean, reset = true): Promise<void> => {
    if (readOnly) return
    setConfirmAuth(false)
    setPending(true)
    setFeedback(undefined)
    try {
      if (authorize) {
        const result = await onReauthorize(entry.id, entry.name, reset)
        if (result.authorizationUrl !== undefined) {
          setAuthUrlOverride(result.authorizationUrl)
          setFeedback({ error: false, text: t('mcpAuthOpened') })
          return
        }
        const connected = result.entry.state === 'connected'
        setFeedback({ error: !connected, text: connected ? t('mcpRetrySuccess') : t('mcpStillUnavailable') })
        return
      }
      const current = await onRetry(entry.id)
      const connected = current.state === 'connected'
      // The reason itself is reported by the band, from the row the operation
      // just refreshed, so this echo only says what the operation did.
      setFeedback({ error: !connected, text: connected ? t('mcpRetrySuccess') : t('mcpStillUnavailable') })
    } catch (reason) {
      setFeedback({ error: true, text: t('actionFail') + ': ' + clientErrorMessage(t, reason) })
    } finally {
      setPending(false)
    }
  }
  const runDelete = async (): Promise<void> => {
    if (onDelete === undefined) return
    setPending(true)
    setFeedback(undefined)
    try {
      await onDelete(entry)
    } catch (reason) {
      setFeedback({ error: true, text: t('actionFail') + ': ' + clientErrorMessage(t, reason) })
      setPending(false)
      return
    }
    setPending(false)
    onClose()
  }
  // The block a reader pastes when they ask someone else why a service failed.
  const diagnostics = diagnosticsText({
    surface: t('mcpSection'),
    name: mcpDisplayName(entry),
    state: mcpStateLabel(t, entry.state),
    facts: [
      { label: 'endpoint', value: entry.endpoint ?? '' },
      { label: 'transport', value: entry.transport },
      { label: 'tools', value: String(totalToolCount) },
      { label: 'reason', value: entry.reason ?? '' },
      { label: 'advice', value: guidanceSentence },
      { label: 'mountMs', value: entry.mountMs === undefined ? '' : String(entry.mountMs) },
      { label: 'proxy', value: entry.proxyMismatch === undefined ? '' : entry.proxyMismatch.proxy + ' (host not in NO_PROXY: ' + entry.proxyMismatch.host + ')' }
    ],
    causes: entry.causes === undefined ? [] : [...entry.causes]
  })
  // Every action this detail offers stands on the footer row: the body states
  // the service's facts and tools, and a reader never meets a button beside the
  // text they came to read. The destructive one leads the row, away from the
  // close action at its trailing edge.
  const secondary: ReactNode[] = [
    ...(!readOnly && onDelete !== undefined && entry.managed === true
      ? [
          h(
            Button,
            {
              key: 'delete',
              variant: 'ghost',
              disabled: pending,
              onClick: () => {
                setConfirmDelete(true)
                setFeedback(undefined)
              }
            },
            t('panelDelete')
          )
        ]
      : []),
    h(
      Button,
      {
        key: 'diagnostics',
        variant: 'ghost',
        className: detailCss.footerUtility,
        title: t('copyDiagnosticsExplain'),
        onClick: () => {
          void copyText(diagnostics).then(copied => setFeedback({ error: !copied, text: t(copied ? 'diagnosticsCopied' : 'diagnosticsCopyFailed') }))
        }
      },
      t('copyDiagnostics')
    )
  ]
  if (!readOnly && actions.retry) {
    secondary.push(
      h(
        Button,
        {
          key: 'retry',
          variant: actions.reauthorize ? 'outline' : 'primary',
          disabled: pending,
          title: t('mcpRetryPreservesCredentials'),
          'aria-label': t('mcpRetryConnection'),
          onClick: () => {
            void run(false)
          }
        },
        h(IconRefreshOutlineMedium),
        t('mcpRetryConnection')
      )
    )
  }
  if (!readOnly && actions.reauthorize) {
    secondary.push(
      h(
        Button,
        {
          key: 'reauthorize',
          variant: entry.authorizationPending || guidance === 'auth' ? 'primary' : 'outline',
          disabled: pending,
          title: t('mcpReauthExplain'),
          onClick: () => {
            if (entry.authorizationPending) {
              void run(true, false)
              return
            }
            setConfirmAuth(true)
            setFeedback(undefined)
          }
        },
        entry.authorizationPending ? t('mcpAuthorize') : t('mcpReauthorize')
      )
    )
  }
  /** One closing path for the header's close control and Escape. */
  const close = (): void => {
    if (!pending) onClose()
  }
  // The live phase sentence, when a supervisor reports a lost connection: it
  // carries the attempt the user is waiting on and the last error.
  const connectionNote = mcpConnectionNote(t, entry, now)
  const liveAuthUrl = authUrlOverride ?? entry.authorizationUrl
  const canProbe =
    !readOnly && onProbe !== undefined && (entry.kind === 'plugin' || entry.managed === true || isHostOwned) && entry.state !== 'disabled' && entry.state !== 'foreign'
  const credentialUse = credentialUsage(t, entry.config)
  for (const ref of entry.credentialRefs ?? []) {
    if (credentialUse[ref] === undefined) credentialUse[ref] = []
  }
  const secretEntries: McpSecretEntry[] = Object.entries(credentialUse).map(([ref, usage]) => ({ kind: 'reference', ref, usage }))
  for (const seat of literalSeats(t, entry.config)) {
    secretEntries.push({ kind: 'literal', label: seat.label })
  }
  const overviewCells = [
    entry.kind === 'plugin' ? kvCell(t('sourceLabel'), entry.suiteId ?? entry.source ?? '—', true) : null,
    entry.name === (entry.serverKey ?? entry.name) ? null : kvCell(t('mcpMountNameLabel'), entry.name, true),
    entry.mountMs === undefined ? null : kvCell(t('mcpMountDurationLabel'), t('mcpMountDurationValue', { ms: entry.mountMs }), true),
    entry.toolLoading !== undefined && !toolsEditable ? kvCell(t('mcpToolLoadingLabel'), t(entry.toolLoading === 'on-demand' ? 'mcpOnDemand' : 'mcpEager')) : null
  ].filter((cell): cell is ReactNode => cell !== null)
  return h(DetailModal, {
    open: true,
    onClose: close,
    title: mcpDisplayName(entry),
    closeLabel: t('mcpClose'),
    actions: secondary,
    children: h(
      'div',
      { className: panelCss.detailStack },
      h(StatusBand, {
        t,
        dot: mcpDotState(entry.state),
        tone: bandTone(mcpCardState(entry.state)),
        labels: h(
          Fragment,
          null,
          h(Tag, { tone: mcpTagTone(entry.state) }, mcpStateLabel(t, entry.state)),
          h(Tag, null, entry.kind === 'plugin' ? t('mcpPlugin') : isHostOwned ? t('mcpHostManaged') : t('mcpDirect')),
          isHostOwned ? h(Tag, { tone: 'quiet' }, t('mcpReadOnly')) : null,
          isHostOwned && entry.transport === 'host' ? null : h(Tag, { tone: 'quiet' }, entry.transport)
        ),
        ...(canProbe
          ? {
              actions: h(
                Button,
                {
                  size: 'sm',
                  variant: 'outline',
                  disabled: pending,
                  onClick: () => {
                    void probe()
                  }
                },
                t('mcpProbe')
              )
            }
          : {}),
        ...(feedback === undefined ? {} : { echo: feedback }),
        ...(guidance === undefined ? {} : { guidance }),
        // A dropped connection's own sentence outranks the recorded diagnostic:
        // it names the phase and the attempt the user is waiting on.
        ...((connectionNote ?? entry.reason) === undefined ? {} : { reason: connectionNote ?? entry.reason }),
        ...(entry.causes === undefined ? {} : { causes: entry.causes }),
        ...(entry.endpoint === undefined && isHostOwned ? {} : { mono: entry.endpoint ?? t('mcpObservedEndpoint') }),
        // A failed or degraded connection has something to explain; a mounted one does not, and
        // a read-only surface keeps the explanation available because reading is all it does.
        ...(assistantEnabled && (entry.state === 'failed' || entry.state === 'degraded')
          ? {
              footer: h(DiagnoseBlock, {
                t,
                face: 'mcp',
                failure: {
                  state: entry.state,
                  ...(entry.code === undefined ? {} : { code: entry.code }),
                  ...((connectionNote ?? entry.reason) === undefined ? {} : { reason: connectionNote ?? entry.reason }),
                  ...(entry.causes === undefined ? {} : { causes: entry.causes }),
                  transport: entry.transport,
                  ...(entry.mountMs === undefined ? {} : { mountMs: entry.mountMs })
                },
                disabled: pending
              })
            }
          : {})
      }),
      isHostOwned ? h('div', { className: panelCss.notice, role: 'status' }, t('mcpHostReadOnlyHint')) : null,
      entry.managed === true ? h('div', { className: panelCss.notice, role: 'status' }, t('mcpUserFileCompatHint')) : null,
      // The one destructive confirmation sits directly under the band it
      // belongs to, and keeps its in-line shape rather than becoming a panel
      // or the host's risk dialog.
      confirmAuth && !readOnly
        ? h(
            'div',
            { className: css.reauthConfirm, role: 'alert' },
            h('p', { className: css.reauthExplain }, t('mcpReauthExplain')),
            h(
              'div',
              { className: css.reauthActions },
              h(Button, { variant: 'ghost', onClick: () => setConfirmAuth(false) }, t('cancel')),
              h(
                Button,
                {
                  variant: 'primary',
                  disabled: pending,
                  onClick: () => {
                    void run(true)
                  }
                },
                t('mcpConfirmReauth')
              )
            )
          )
        : null,
      confirmDelete && !readOnly && onDelete !== undefined
        ? h(
            'div',
            { className: css.reauthConfirm, role: 'alert' },
            h('p', { className: css.reauthExplain }, t('mcpDeleteExplain', { name: entry.serverKey ?? mcpDisplayName(entry) })),
            h(
              'div',
              { className: css.reauthActions },
              h(Button, { variant: 'ghost', onClick: () => setConfirmDelete(false) }, t('cancel')),
              h(
                Button,
                {
                  variant: 'primary',
                  disabled: pending,
                  onClick: () => {
                    void runDelete()
                  }
                },
                t('confirmDelete')
              )
            )
          )
        : null,
      liveAuthUrl === undefined
        ? null
        : h('p', { className: panelCss.detailProse }, h('a', { href: liveAuthUrl, target: '_blank', rel: 'noopener noreferrer' }, t('mcpAuthOpenLink'))),
      overviewCells.length === 0
        ? null
        : h('div', { className: panelCss.block }, h('h4', { className: panelCss.blockHead }, t('overviewSection')), h(KvGrid, { cells: overviewCells })),
      !readOnly && !isHostOwned && secretEntries.length > 0 && credentials !== undefined
        ? h(McpCredentialFields, {
            t,
            api: credentials,
            secrets: secretEntries,
            defaultOpen: entry.state === 'needs-credentials',
            onChanged: () => {
              void onRefresh(entry.id)
            }
          })
        : null,
      // A failure this machine's proxy explains says so here, next to the advice:
      // the service owner cannot answer it, and the reader would otherwise spend the
      // next hour on the remote side.
      entry.proxyMismatch === undefined
        ? null
        : h(
            'div',
            { className: css.proxyNotice, role: 'note', 'data-proxy-mismatch': '' },
            t('mcpProxyMismatch', { proxy: entry.proxyMismatch.proxy, host: entry.proxyMismatch.host })
          ),
      entry.kind === 'direct' && !entry.managed && !isHostOwned ? h('p', { className: panelCss.detailProse }, t('mcpDirectBoundary')) : null,
      toolsEditable
        ? h(
            'label',
            { className: css.settingRow },
            h('input', {
              type: 'checkbox',
              className: css.settingCheckbox,
              checked: currentToolLoading === 'on-demand',
              disabled: toolBusy,
              onChange: (event: { target: HTMLInputElement }) => toggleToolLoading(event.target.checked ? 'on-demand' : 'eager')
            }),
            h(
              'span',
              { className: css.settingText },
              h('span', { className: css.settingTitle }, t('mcpToolLoadingLabel')),
              h('span', { className: css.settingHint }, t('mcpToolLoadingHint'))
            )
          )
        : null,
      h(
        'div',
        { className: panelCss.block },
        h(
          'div',
          { className: css.blockHeadRow },
          h('div', { className: css.toolsHead }, h('h4', { className: panelCss.blockHead }, `${t('mcpTools')} (${totalToolCount})`)),
          // A long capability list is worth filtering; a short one needs no
          // control above it.
          tools.length > TOOL_PAGE_SIZE
            ? h(
                'label',
                { className: css.toolSearch },
                h(Input, {
                  icon: h(IconSearchOutlineMedium),
                  value: toolSearch,
                  placeholder: t('mcpToolsSearch'),
                  'aria-label': t('mcpToolsSearch'),
                  onChange: (event: { target: { value: string } }) => setToolSearch(event.target.value)
                })
              )
            : null
        ),
        onlyLoaderObserved ? h('p', { className: panelCss.detailProse }, t('mcpOnDemandCatalogHint')) : null,
        tools.length === 0
          ? h(
              'p',
              { className: panelCss.detailProse },
              // A failed mount has no registry to read, so the empty list is a
              // symptom of the state rather than a statement about the server.
              entry.state === 'failed' || entry.state === 'degraded' || entry.state === 'needs-credentials' || entry.state === 'orphaned' || entry.state === 'connecting'
                ? t('mcpToolsUnreachable')
                : entry.state === 'connected' && entry.advertisedTools === false
                  ? t('mcpZeroTools')
                  : t('mcpNoTools')
            )
          : matchingTools.length === 0
            ? h('p', { className: panelCss.detailProse }, t('mcpToolsNoMatch'))
            : h(
                'div',
                { className: css.toolList },
                shownTools.map(tool => {
                  // Resolved once: the visible line and its hover hint are the same text.
                  const toolDescriptionText = displayText(tool.translatedDescription, tool.description, t, view) ?? ''
                  return h(
                    'div',
                    { key: tool.name, className: css.tool },
                    h(
                      'span',
                      { className: css.toolIdentity },
                      toolsEditable
                        ? h('input', {
                            type: 'checkbox',
                            checked: tool.allowed,
                            disabled: toolBusy || tool.suiteLimited,
                            'aria-label': `${t('mcpAllowTool')} ${tool.name}`,
                            onChange: (event: { target: HTMLInputElement }) => toggleTool(tool.name, event.target.checked)
                          })
                        : null,
                      // A name with a schema is the control that reveals what the tool
                      // takes. The name, the description, and the note each clip to
                      // one line, so every one carries its full text as a hint —
                      // through the host tooltip, which has no show delay.
                      tool.parameters === undefined
                        ? hoverHint(tool.name, h('span', hintProps({ className: css.toolName }), tool.name))
                        : hoverHint(
                            tool.name,
                            h(
                              'button',
                              hintProps({
                                type: 'button',
                                className: `${css.toolName} ${css.toolNameButton}`,
                                'aria-expanded': expandedTools[tool.name] === true,
                                onClick: () => setExpandedTools(current => ({ ...current, [tool.name]: current[tool.name] !== true }))
                              }),
                              tool.name
                            )
                          )
                    ),
                    toolDescriptionText === '' ? null : hoverHint(toolDescriptionText, h('span', hintProps({ className: css.toolDescription }), toolDescriptionText)),
                    tool.suiteLimited ? hoverHint(t('mcpToolSuiteLimited'), h('span', hintProps({ className: css.toolNote }), t('mcpToolSuiteLimited'))) : null,
                    expandedTools[tool.name] === true ? h('div', { className: css.toolParams }, toolParameterRows(tool.parameters, t)) : null
                  )
                }),
                hiddenToolCount > 0
                  ? h('button', { type: 'button', className: css.toolMore, onClick: () => setToolsExpanded(true) }, t('mcpToolsMore', { count: hiddenToolCount }))
                  : null
              )
      )
    )
  })
}
