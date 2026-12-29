import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createElement as h } from 'react'
import { PanelActions, PanelHeader, ReadFailed } from '../../ui/panel.js'
import type { Translate } from '../../i18n.js'
import type { CredentialApi } from '../../credentials.js'
import {
  fetchMcpStatus,
  probeMcpServer,
  reauthorizeMcpServer,
  removeMcpServer,
  restartMcpServer,
  setMcpServerEnabled,
  type McpStatusEntry,
  type McpStatusPayload
} from '../../api.js'
import { ResourceSurface } from '../../ui/ResourceSurface.js'
import { buildFaceEntry, type FaceRowFacts } from '../../ui/face-entry.js'
import { mcpRuntimeState } from '../../../../market-contracts/src/contracts/mcp-status.js'
import { pollUntilTranslated } from '../../ui/translation-settle.js'
import { nextConnectionRead, mcpProviderCuts } from './mcp-status-view-model.js'
import { buildChatCreationPrompt } from '../../ui/chat-prompts.js'
import { mcpConnectionNote, mcpDisplayName, mcpStateLabel } from './state-helpers.js'
import { withBusyOperation } from '../../ui/busy-operation.js'
import { clientErrorMessage } from '../../ui/error-message.js'
import { BilingualToggle } from '../../ui/BilingualToggle.js'
import { useTranslationRefresh } from '../../ui/translation-enabled.js'
import { McpDetailModal } from './McpDetailModal.js'
import { McpConfigModal } from './McpConfigModal.js'
import css from './mcp-status.module.css'

interface McpStatusPanelProps {
  t: Translate
  credentials?: CredentialApi
  onStartChat?: ((prompt: string) => void) | undefined
}

const EMPTY_STATUS: McpStatusPayload = {
  entries: [],
  observedAt: '',
  totals: { all: 0, connected: 0, degraded: 0, failed: 0, needsCredentials: 0, orphaned: 0, disabled: 0, foreign: 0 },
  directObservationOnly: true
}

/** DSH-native MCP inventory with a per-state overview and per-service detail. */
export function McpStatusPanel({ t, credentials, onStartChat }: McpStatusPanelProps): ReactNode {
  const [payload, setPayload] = useState<McpStatusPayload>(EMPTY_STATUS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>(undefined)
  const [selected, setSelected] = useState<McpStatusEntry | undefined>(undefined)
  const [editing, setEditing] = useState<McpStatusEntry>()
  const [editorOpen, setEditorOpen] = useState(false)
  // One reading mode for the whole panel: the switch lifts to this surface so a
  // single click re-reads every card and the detail dialog under it.
  const [showOriginal, setShowOriginal] = useState(false)
  const flipOriginal = (): void => setShowOriginal(current => !current)
  const language = t('localeProbeLang')
  const languageRef = useRef(language)
  languageRef.current = language
  const [payloadLanguage, setPayloadLanguage] = useState<string | undefined>()

  const observe = async (id: string): Promise<McpStatusEntry> => {
    const refreshed = await fetchMcpStatus()
    setPayload(refreshed)
    const current = refreshed.entries.find(item => item.id === id)
    if (!current) throw new Error(t('mcpEntryGone'))
    setSelected(current)
    return current
  }
  const retry = (entry: McpStatusEntry): Promise<McpStatusEntry> =>
    withBusyOperation(async () => {
      await restartMcpServer(entry.name)
      return observe(entry.id)
    })
  const reauthorize = (id: string, serverName: string, reset = true): Promise<{ entry: McpStatusEntry; authorizationUrl?: string }> =>
    withBusyOperation(async () => {
      const auth = await reauthorizeMcpServer(serverName, reset)
      if (auth.authorizationUrl !== undefined) {
        window.open(auth.authorizationUrl, '_blank', 'noopener,noreferrer')
      }
      const entry = await observe(id)
      return { entry, ...(auth.authorizationUrl === undefined ? {} : { authorizationUrl: auth.authorizationUrl }) }
    })
  const remove = (entry: McpStatusEntry): Promise<void> =>
    withBusyOperation(async () => {
      if (entry.serverKey === undefined) throw new Error(t('mcpEntryGone'))
      await removeMcpServer(entry.serverKey)
      const refreshed = await fetchMcpStatus()
      setPayload(refreshed)
    })

  // One settle poll at a time: every refresh restarts it, and the effect's
  // cleanup stops the previous one so an unmounted panel never keeps polling.
  const settle = useRef<{ stop: () => void } | undefined>(undefined)
  const refreshSequence = useRef(0)
  const acceptPayload = (next: McpStatusPayload): void => {
    setPayload(next)
    setSelected(current => (current === undefined ? undefined : (next.entries.find(entry => entry.id === current.id) ?? current)))
  }

  const refresh = (): void => {
    const sequence = ++refreshSequence.current
    const requestedLanguage = languageRef.current
    setLoading(true)
    setError(undefined)
    settle.current?.stop()
    settle.current = undefined
    fetchMcpStatus()
      .then(next => {
        if (refreshSequence.current !== sequence || languageRef.current !== requestedLanguage) return
        setPayloadLanguage(requestedLanguage)
        acceptPayload(next)
        // Tool descriptions are translated off the read path, so the first read
        // carries authored text and a count. Polling until the count clears is
        // what swaps the translated text in without a manual refresh.
        if ((next.translationPending ?? 0) > 0) {
          settle.current = pollUntilTranslated({
            read: async () => {
              const polled = await fetchMcpStatus()
              return { value: polled, pending: polled.translationPending ?? 0 }
            },
            report: acceptPayload,
            isStopped: () => refreshSequence.current !== sequence || languageRef.current !== requestedLanguage
          })
        }
      })
      .catch(caught => {
        if (refreshSequence.current === sequence) setError(clientErrorMessage(t, caught))
      })
      .finally(() => {
        if (refreshSequence.current === sequence) setLoading(false)
      })
  }

  useTranslationRefresh(t, refresh)

  // Written through the suite's override record, so the suite's own `mcp.json`
  // stays source-owned. Disabled servers are not mounted at all.
  const toggle = (entry: McpStatusEntry, enabled: boolean): void => {
    const suiteId = entry.suiteId
    const serverKey = entry.serverKey
    if (suiteId === undefined || serverKey === undefined) return
    setError(undefined)
    withBusyOperation(() => setMcpServerEnabled(suiteId, serverKey, enabled))
      .then(() => fetchMcpStatus())
      .then(setPayload)
      .catch(caught => {
        setError(clientErrorMessage(t, caught))
      })
  }

  useEffect(() => {
    refresh()
    return () => {
      refreshSequence.current += 1
      settle.current?.stop()
      settle.current = undefined
    }
  }, [])

  // A reconnecting row moves on its own, and the supervisor says when it will
  // try again. Sleep until just after that attempt instead of polling: a minute
  // of backoff costs one read, not forty. A row that names no time keeps a short
  // interval, and a healthy or stopped row costs no reads at all.
  const nextRead = nextConnectionRead(payload)
  useEffect(() => {
    if (nextRead === undefined) return
    const timer = setTimeout(() => {
      refresh()
    }, nextRead)
    return () => {
      clearTimeout(timer)
    }
  }, [nextRead, payload])

  // The countdown in that sentence has to move, or "45 秒后重试" would sit there
  // reading 45 long after the attempt was due. One tick per second, only while a
  // row is actually waiting.
  const waiting = payload.entries.some(entry => entry.connection?.retryAt !== undefined && entry.connection.retryAt > Date.now())
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [waiting, payload])

  // The renderer owns the toolbar, the filters, the search and the collection;
  // this panel maps its rows onto the shared entry contract and keeps only the
  // domain work (open, toggle, edit) and the dialogs.
  const byId = new Map(payload.entries.map(entry => [entry.id, entry]))
  /**
   * This panel's rows, adapted onto the facts the preset manager reads too.
   *
   * The card itself is the shared builder's work: the same rail, the same failure sentence, the
   * same switch verb on both surfaces. What stays here is what only this panel knows — the live
   * word for each state, the retry the failed row carries, and the handlers.
   */
  const factsOf = (entry: McpStatusEntry): FaceRowFacts => {
    // One sentence for the card and the detail band: the live supervisor's phase when the
    // connection dropped, absent otherwise.
    const connectionNote = mcpConnectionNote(t, entry, now)
    const switchable = entry.suiteId !== undefined && entry.serverKey !== undefined && entry.state !== 'foreign'
    const isHost = entry.kind !== 'plugin' && entry.managed !== true && entry.hostManaged === true
    const transportText = isHost && entry.transport === 'host' ? undefined : entry.transport
    const loadingText = entry.toolLoading === 'on-demand' ? t('mcpOnDemand') : undefined
    const metaText = [transportText, loadingText].filter((part): part is string => part !== undefined).join(' · ')
    const toolCount = entry.advertisedToolCount ?? entry.tools.length
    return {
      surface: 'mcp',
      provider: entry.kind === 'plugin' ? 'suite' : 'user',
      id: entry.id,
      name: mcpDisplayName(entry),
      ...(entry.name === mcpDisplayName(entry) ? {} : { hint: entry.name }),
      mono: true,
      monoBody: connectionNote === undefined && entry.endpoint !== undefined,
      tag: entry.kind === 'plugin' ? t('mcpPlugin') : isHost ? t('mcpHostManaged') : t('mcpDirect'),
      description: connectionNote ?? entry.endpoint ?? (isHost ? t('mcpHostConnectorsLocation') : t('mcpObservedEndpoint')),
      ...(metaText === '' ? {} : { meta: metaText }),
      counts: [{ label: toolCount === 1 ? t('mcpTool') : t('mcpTools'), count: toolCount }],
      keywords: [entry.name, entry.endpoint ?? '', entry.transport, entry.reason ?? '', ...(entry.credentialRefs ?? [])].join(' '),
      showSwitch: switchable,
      on: entry.state !== 'disabled',
      live: {
        state: mcpRuntimeState(entry.state),
        ...(entry.code === undefined ? {} : { code: entry.code }),
        ...(entry.reason === undefined ? {} : { reason: entry.reason }),
        ...(entry.causes === undefined ? {} : { causes: entry.causes }),
        ...(entry.mountMs === undefined ? {} : { mountMs: entry.mountMs })
      },
      liveWord: mcpStateLabel(t, entry.state)
    }
  }
  const entries = payload.entries.map(entry => {
    const switchable = entry.suiteId !== undefined && entry.serverKey !== undefined && entry.state !== 'foreign'
    const disabled = entry.state === 'disabled'
    return {
      ...buildFaceEntry(t, factsOf(entry), 'settings'),
      chip: true,
      source:
        entry.kind === 'plugin'
          ? (entry.suiteId ?? entry.source ?? '—')
          : entry.managed === true
            ? '~/.agents/mcp.json'
            : entry.hostManaged
              ? `${t('mcpHostManaged')} · ${t('mcpReadOnly')}`
              : t('mcpDirect'),
      ...(entry.state === 'failed' || entry.state === 'degraded'
        ? { primary: { label: t('mcpRetryConnection'), title: t('mcpRetryPreservesCredentials'), onSelect: () => void retry(entry) } }
        : {}),
      canEdit: switchable,
      ...(switchable ? {} : { hideToggle: true }),
      ...(disabled ? {} : {})
    }
  })
  return h(
    'div',
    { className: css.surface },
    // The tab row already names this panel; the description is the part that
    // says something the tab does not.
    h(PanelHeader, {
      subtitle: t('mcpStatusSubtitle'),
      actions: h(PanelActions, {
        addLabel: t('mcpAddConnector'),
        onAdd: () => setEditorOpen(true),
        ...(onStartChat === undefined
          ? {}
          : {
              onStartChat: () => onStartChat(buildChatCreationPrompt(t, 'mcp')),
              createByFormLabel: t('createByForm'),
              createViaChatLabel: t('createViaChat'),
              chatMenuHint: t('mcpAddMenuHint')
            }),
        refreshLabel: t('refresh'),
        onRefresh: refresh,
        busy: loading
      })
    }),
    // The last read's failure stays visible above the list: a stale row is
    // still worth seeing, and the retry sits where the failure is.
    error === undefined ? null : h(ReadFailed, { message: error, retryLabel: t('readRetry'), onRetry: refresh }),
    h(ResourceSurface, {
      t,
      entries,
      capabilities: { toggle: true, counts: true },
      searchLabel: t('mcpSearch'),
      searchPlaceholder: t('mcpSearch'),
      filters: mcpProviderCuts(payload.entries, t),
      beforeView: h(BilingualToggle, { t, showOriginal, onToggle: flipOriginal }),
      toListLabel: t('switchToList'),
      toGridLabel: t('switchToGrid'),
      // A read that failed has no rows because nothing was read, not because the
      // connectors are gone: saying 没有匹配的连接器 would answer a question the
      // reader never asked and hide the failure the alert above already reports.
      emptyText: payload.entries.length === 0 && error !== undefined ? t('statusUnreadable') : loading && payload.entries.length === 0 ? t('loading') : t('mcpEmpty'),
      onOpen: id => {
        const row = byId.get(id)
        if (row !== undefined) setSelected(row)
      },
      onToggle: (id, enabled) => {
        const row = byId.get(id)
        if (row !== undefined) toggle(row, enabled)
      },
      onEdit: id => {
        const row = byId.get(id)
        if (row !== undefined) setEditing(row)
      },
      isOn: id => byId.get(id)?.state !== 'disabled',
      isToggleDisabled: id => {
        const row = byId.get(id)
        return row === undefined || row.suiteId === undefined || row.serverKey === undefined || row.state === 'foreign'
      }
    }),
    selected === undefined
      ? null
      : h(McpDetailModal, {
          entry: selected,
          now,
          t,
          ...(credentials === undefined ? {} : { credentials }),
          showOriginal: showOriginal || payloadLanguage !== language,
          onClose: () => {
            setSelected(undefined)
            refresh()
          },
          onRetry: () => retry(selected),
          onReauthorize: reauthorize,
          onProbe: probeMcpServer,
          onDelete: remove,
          onRefresh: observe
        }),
    // The editor opens from the card's own edit action rather than from inside the detail report.
    editing === undefined
      ? null
      : h(McpConfigModal, {
          entry: editing,
          t,
          credentials,
          onClose: () => setEditing(undefined),
          onSaved: refresh
        }),
    editorOpen
      ? h(McpConfigModal, {
          t,
          credentials,
          onClose: () => setEditorOpen(false),
          onSaved: () => {
            setEditorOpen(false)
            refresh()
          }
        })
      : null
  )
}

/**
 * The detail dialog owns every action and every long text: state, reason,
 * credentials, config, tools, and the retry control with its in-place result
 * echo. The state pill is dropped entirely — the dot and the reason box carry
 * that information without a second red stamp.
 */
