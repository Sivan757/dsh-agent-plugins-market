/**
 * The Agent Plugins Market settings section.
 *
 * Layout: repository sources run along the TOP as chips (全部 first), with
 * edit-current / add / refresh-all controls on the right; below sit search,
 * status tabs, and the card grid. Colors ride the dsh --dsw-alias-* tokens
 * with light-mode fallbacks so the page follows the active theme.
 */
import { Fragment, createElement as h, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Button,
  IconCloseOutlineMedium,
  IconGlobeOutlineMedium,
  IconRefreshOutlineMedium,
  IconShieldOutlineMedium,
  IconSparkleMedium,
  IconTrashOutlineMedium,
  RiskConfirmation,
  Tag,
  Toast
} from '@deepseek-ai/dsh-client-ui-primitives'
import { postAction, syncPolicy, type OverviewData, type SuiteCardData } from '../../api.js'
import type { MarketImportIntent, PolicyLinkIntent } from '../../../../market-contracts/src/index.js'
import { ImportLinkModal, onlineStoreUrl } from './ImportLinkModal.js'
import { PolicyModal, type PolicyPrefill } from './PolicyModal.js'
import { loadOverview, peekOverview, invalidateOverview, startDescriptionRefresh } from './market-resource.js'
import { SourceTabsRow, type SourceTabItem } from '../../ui/SourceTabsRow.js'
import { SourceEditorModal, type EditorState } from './SourceEditorModal.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { InstallConfirmModal, type InstallConfirmState } from './InstallConfirmModal.js'
import type { Translate } from '../../i18n.js'
import { ErrorBoundary } from '../../ErrorBoundary.js'
import { SuiteDetailModal } from './SuiteDetail.js'
import { ResourceSurface } from '../../ui/ResourceSurface.js'
import { buildFaceEntry, type FaceRowFacts } from '../../ui/face-entry.js'
import { surfaceCuts } from '../../ui/surface-facets.js'
import { AiSelectionModal } from '../../ui/AiSelectionModal.js'
import cardCss from '../../ui/resource-card.module.css'
import { BilingualToggle } from '../../ui/BilingualToggle.js'
import { useAssistantEnabled } from '../../ui/capabilities.js'
import { useTranslationEnabled, useTranslationRefresh } from '../../ui/translation-enabled.js'
import { BusyIndicator } from '../../ui/panel.js'
import { buildChatCreationPrompt } from '../../ui/chat-prompts.js'
import css from './market.module.css'
import panelCss from '../../ui/panel.module.css'
import { PanelHeader, PanelActions, ReadFailed } from '../../ui/panel.js'
import { displayText } from '../../ui/translated-text.js'
import { clientErrorMessage } from '../../ui/error-message.js'

export interface MarketSectionProps {
  t: Translate
  /** The host surface controls only outer spacing; data and actions stay shared. */
  mode?: 'settings' | 'page'
  onStartChat?: ((prompt: string) => void) | undefined
  /** Optional 1-click import intent received from a URL deep link. */
  pendingImport?: { seq: number; raw: string; intent: MarketImportIntent }
  onConsumeImport?: () => void
  /** Optional enterprise policy deep link intent. */
  pendingPolicy?: { seq: number; intent: PolicyLinkIntent }
  onConsumePolicy?: () => void
}

/** The source scope in force; `all` selects every source. */
type Category = string

interface ToastState {
  key: number
  message: string
}

interface ConfirmState {
  kind: 'uninstall' | 'removeSource'
  sourceId: string
  suiteId?: string
  /** removeSource only: also physically delete the managed checkout. */
  deleteCheckout: boolean
}

export function MarketSection({ t, mode = 'settings', onStartChat, pendingImport, onConsumeImport, pendingPolicy, onConsumePolicy }: MarketSectionProps): ReactNode {
  // Seeded from the cache without starting a request: the mount effect below is
  // the single owner of that request, and render must not race it.
  const [overview, setOverview] = useState<OverviewData>(() => peekOverview().initial)
  const [loading, setLoading] = useState(() => !peekOverview().cached)
  const [category, setCategory] = useState<Category>('all')
  // A failed read is a state, not a notification: the market keeps saying it until
  // the next read works, the same way every other panel does.
  const [readError, setReadError] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState<string | undefined>(undefined)
  const [toast, setToast] = useState<ToastState | undefined>(undefined)
  const [confirm, setConfirm] = useState<ConfirmState | undefined>(undefined)
  const [installConfirm, setInstallConfirm] = useState<InstallConfirmState | undefined>(undefined)
  // The suites a recommendation named, and whether the ask dialog is open.
  const [pickedIds, setPickedIds] = useState<string[] | undefined>(undefined)
  const [suggesting, setSuggesting] = useState(false)
  const [editor, setEditor] = useState<EditorState>(undefined)
  const [editorError, setEditorError] = useState<string | undefined>(undefined)
  const [importModal, setImportModal] = useState<{ initialValue?: string; initialIntent?: MarketImportIntent } | undefined>(undefined)
  const [policyModal, setPolicyModal] = useState<{ open: boolean; prefill?: PolicyPrefill }>({ open: false })
  // The whole card record, so the detail dialog can offer the same install and
  // uninstall actions the card does.
  const [detail, setDetail] = useState<SuiteCardData | undefined>(undefined)
  // One reading mode for the whole market page: the switch lives here, so the
  // cards, the detail dialog, and both header rows flip together.
  const [showOriginal, setShowOriginal] = useState(false)
  const language = t('localeProbeLang')
  const languageRef = useRef(language)
  languageRef.current = language
  const [overviewLanguage, setOverviewLanguage] = useState<string | undefined>()
  const translationEnabled = useTranslationEnabled()
  const assistantEnabled = useAssistantEnabled()
  const refreshSequence = useRef(0)
  // The irreversible uninstall is gated behind the host's risk acknowledgement.
  const [uninstallAck, setUninstallAck] = useState(false)

  /**
   * Read the overview into this panel's state.
   *
   * A plain read joins the shared request when one is in flight and starts a
   * fresh one otherwise, so a mount that follows a mount costs one request and
   * keeps the last answer for the next first paint. The shared cache is dropped
   * only when the answer itself changed, never merely because a component
   * mounted.
   * @param force - drop the shared cache first: the caller knows the stored
   * answer is no longer the answer, because a mutation landed or the locale the
   * server resolves text for changed.
   */
  const refresh = useCallback(
    async (force = false): Promise<void> => {
      const sequence = ++refreshSequence.current
      const requestedLanguage = languageRef.current
      if (force) invalidateOverview()
      try {
        const data = await loadOverview().promise
        if (refreshSequence.current !== sequence || languageRef.current !== requestedLanguage) return
        setOverview(data)
        setOverviewLanguage(requestedLanguage)
        setReadError(undefined)
      } catch (error) {
        if (refreshSequence.current === sequence) setReadError(clientErrorMessage(t, error))
      } finally {
        if (refreshSequence.current === sequence) setLoading(false)
      }
    },
    [t]
  )

  // The server resolves text in the host's locale preference, so a locale change
  // is a different answer rather than a revalidation of this one.
  useTranslationRefresh(t, () => refresh(true))

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (pendingImport === undefined) return
    setImportModal({ initialValue: pendingImport.raw, initialIntent: pendingImport.intent })
    onConsumeImport?.()
  }, [pendingImport, onConsumeImport])

  useEffect(() => {
    if (pendingPolicy === undefined) return
    setPolicyModal({
      open: true,
      prefill: {
        mode: 'url',
        url: pendingPolicy.intent.url,
        ...(pendingPolicy.intent.pubkey === undefined ? {} : { pubkey: pendingPolicy.intent.pubkey })
      }
    })
    onConsumePolicy?.()
  }, [pendingPolicy, onConsumePolicy])

  // Text translates off the read path, so the first response can carry upstream
  // text plus a count still in flight. Follow that count down and swap the
  // translated cards in; the panel is fully usable throughout.
  const pendingTranslations = overview.translationPending ?? 0
  useEffect(() => {
    if (pendingTranslations === 0) return
    if (overviewLanguage !== language) return
    const sequence = refreshSequence.current
    const handle = startDescriptionRefresh(setOverview, () => refreshSequence.current !== sequence || languageRef.current !== language)
    return () => {
      handle.stop()
    }
  }, [pendingTranslations, language, overviewLanguage])

  const action = useCallback(
    async (key: string, path: string, body: Record<string, unknown>): Promise<boolean> => {
      setBusy(key)
      try {
        await postAction(path, body)
        await refresh(true)
        return true
      } catch (error) {
        setToast({ key: Date.now(), message: `${t('actionFail')}: ${clientErrorMessage(t, error)}` })
        return false
      } finally {
        setBusy(undefined)
      }
    },
    [refresh, t]
  )

  const openUninstall = useCallback((suite: SuiteCardData) => {
    setUninstallAck(false)
    setConfirm({ kind: 'uninstall', sourceId: suite.sourceId, suiteId: suite.suiteId, deleteCheckout: false })
  }, [])

  const confirmAction = useCallback(async () => {
    if (confirm === undefined) return
    if (confirm.kind === 'uninstall' && confirm.suiteId !== undefined) {
      await action(`u:${confirm.suiteId}`, 'uninstall', { sourceId: confirm.sourceId, suiteId: confirm.suiteId })
    } else if (confirm.kind === 'removeSource') {
      // deleteCheckout physically removes self-acquired checkouts (the host
      // still protects adopted/local directories), so the removed source
      // does not reappear as an "unmanaged checkout" entry.
      await action(`s:${confirm.sourceId}`, 'sources/remove', { id: confirm.sourceId, deleteCheckout: confirm.deleteCheckout })
      if (category === confirm.sourceId) setCategory('all')
    }
    setConfirm(undefined)
  }, [confirm, action, category])

  const selectedSource = category === 'all' ? undefined : overview.sources.find(source => source.id === category)

  // Chips read `全部` first, then the selected source, then every other source
  // by id: picking a source keeps it in view once the strip folds, and the
  // rest of the strip never reshuffles. Kind badges are limited to
  // `本地`/`压缩包`; an adopted checkout is an implementation detail, not a
  // user-facing state.
  const sourceItems = useMemo<SourceTabItem[]>(() => {
    const sorted = [...overview.sources].sort((a, b) => a.id.localeCompare(b.id))
    const ordered = selectedSource === undefined ? sorted : [selectedSource, ...sorted.filter(source => source.id !== selectedSource.id)]
    return [
      { id: 'all', label: `${t('tabAll')} ${overview.totals.all}` },
      ...ordered.map(source => {
        const notes = (source.scanNotes ?? []).map(note =>
          note === 'source checkout directory is unavailable; refresh the source to restore it' ? t('sourceNotSyncedHint') : note
        )
        const noteHint = notes.length === 0 ? undefined : `${t('scanNotes')}: ${notes.slice(0, 8).join(t('sourceErrorSeparator'))}`
        const lockHint = source.locked === true ? t('policySourceLockedHint') : undefined
        const combinedTitle = [lockHint, noteHint].filter((x): x is string => x !== undefined).join(t('sourceErrorSeparator'))
        return {
          id: source.id,
          // The qualified name is what a reader recognizes the source by: a bare
          // id can be too short to tell one source from another. The id stays
          // the chip's key and the scope it selects.
          label: `${source.displayName ?? source.id} ${source.suiteIds.length}`,
          ...(combinedTitle === '' ? {} : { title: combinedTitle }),
          editable: source.locked !== true,
          deletable: source.locked !== true
        }
      })
    ]
  }, [overview.sources, overview.totals.all, selectedSource, t])

  const adoptSource = useCallback(
    async (id: string) => {
      await action(`s:adopt:${id}`, 'sources/adopt', { id })
    },
    [action]
  )
  const unmanaged = overview.unmanaged ?? []

  // The renderer owns the toolbar, the search and the status tabs; this page
  // narrows the suites to the selected source and maps each one onto the shared
  // entry contract. The install or add-source button is the card's primary
  // action, the switch says whether an installed suite is enabled, and the
  // destructive uninstall is the card's own hover-revealed danger action: it
  // opens the same risk acknowledgement the detail dialog does, and removes
  // nothing by itself.
  // A recommendation narrows the list to the suites it named, so the reader installs through the
  // confirmation each card already has. Nothing here installs anything.
  const recommended = pickedIds === undefined ? undefined : new Set(pickedIds)
  const scoped = overview.suites.filter(
    suite => (category === 'all' || suite.sourceId === category) && (recommended === undefined || recommended.has(`${suite.sourceId}/${suite.suiteId}`))
  )
  const suiteById = new Map(scoped.map(suite => [`${suite.sourceId}/${suite.suiteId}`, suite]))
  /**
   * The market's rows, adapted onto the facts both surfaces read.
   *
   * A catalogue suite that is not installed is `absent` — listed and reachable, but not here
   * yet — and that is a different thing from a suite that is installed and switched off. The
   * shared builder paints those three states, so this page still owns only the data and the
   * actions: install, add source, refresh.
   */
  const factsOf = (suite: SuiteCardData): FaceRowFacts => {
    const isRemote = suite.remoteUrl !== undefined
    const provenance = isRemote ? t('remoteRef') : suite.dimension === 'user' ? t('panelSourceUser') : t('panelSourcePlugin')
    const description = displayText(suite.translatedDescription, suite.description, t, {
      original: !translationEnabled || showOriginal || overviewLanguage !== language
    })
    const counts = (
      [
        [t('surfaceSkills'), suite.surfaces.skills],
        [t('surfaceMcp'), suite.surfaces.mcp],
        [t('surfaceHooks'), suite.surfaces.hooks],
        [t('surfaceCommands'), suite.surfaces.commands],
        [t('surfaceAgents'), suite.surfaces.agents],
        [t('surfaceLsp'), suite.surfaces.lsp]
      ] as Array<[string, number]>
    )
      .filter(([, count]) => count > 0)
      .map(([label, count]) => ({ label, count }))
    const mcpErrorCount = suite.mcpErrors?.length ?? 0
    const surfaceError = suite.errors.length > 0 ? `${t('errors')} ${suite.errors.length}` : mcpErrorCount > 0 ? `${t('mcpSection')} ${mcpErrorCount}` : undefined
    const policyTag =
      suite.policyBadge === 'blocked'
        ? t('policyBadgeBlocked')
        : suite.policyBadge === 'required'
          ? t('policyBadgeRequired')
          : suite.policyBadge === 'recommended'
            ? t('policyBadgeRecommended')
            : undefined
    const policyNote = suite.policyNote ?? (suite.policyLocked === true ? t('policyLockedNote') : undefined)
    const note = surfaceError !== undefined ? '⚠ ' + surfaceError : policyNote
    return {
      surface: 'market',
      provider: 'suite',
      id: `${suite.sourceId}/${suite.suiteId}`,
      name: suite.name,
      ...(suite.version === null || suite.version === undefined ? {} : { version: suite.version }),
      tag: policyTag ?? provenance,
      description: description === '' ? undefined : description,
      source: suite.sourceId,
      ...(counts.length === 0 ? {} : { counts }),
      // Text the card does not render, so search still finds it.
      keywords: [suite.name, suite.description ?? '', ...suite.keywords].join(' '),
      // Three facts, three edges: running, installed but switched off, and not installed at
      // all. The absent rail is what keeps a market of uninstalled suites from reading as a
      // wall of disabled ones.
      ...(suite.installed ? {} : { absentWord: t('notInstalledLabel') }),
      showSwitch: suite.installed,
      switchability: suite.installed ? (suite.policyLocked === true ? 'unavailable' : 'ready') : 'unavailable',
      on: suite.enabled,
      ...(note === undefined ? {} : { note })
    }
  }
  const entries = scoped.map(suite => {
    const isRemote = suite.remoteUrl !== undefined
    const blocked = suite.policyBadge === 'blocked'
    return {
      ...buildFaceEntry(t, factsOf(suite), 'settings'),
      ...(suite.installed
        ? {
            actions: [
              {
                id: 'refresh',
                label: t('refresh') + ' ' + suite.name,
                title: t('refresh'),
                icon: h(IconRefreshOutlineMedium),
                disabled: busy !== undefined,
                onSelect: () => {
                  void action(`r:${suite.suiteId}`, 'sources/refresh', { id: suite.sourceId })
                }
              },
              ...(suite.policyLocked === true
                ? []
                : [
                    {
                      // The card is the entry point to the uninstall, never the
                      // action itself: the click opens the risk acknowledgement the
                      // page already had, and the suite goes only when the reader
                      // confirms it there.
                      id: 'uninstall',
                      label: t('uninstall') + ' ' + suite.name,
                      title: t('uninstall'),
                      icon: h(IconTrashOutlineMedium),
                      danger: true,
                      disabled: busy !== undefined,
                      onSelect: () => {
                        openUninstall(suite)
                      }
                    }
                  ])
            ]
          }
        : {
            primary: {
              label: blocked ? t('policyBadgeBlocked') : isRemote ? t('addSource') : t('install'),
              ...(blocked && suite.policyNote !== undefined ? { title: suite.policyNote } : isRemote ? { title: suite.remoteUrl } : {}),
              disabled: busy !== undefined || blocked,
              onSelect: () => {
                if (blocked) return
                const source = overview.sources.find(entry => entry.id === suite.sourceId)
                if (isRemote) {
                  if (suite.remoteUrl !== undefined) void action(`a:${suite.suiteId}`, 'sources/add', { url: suite.remoteUrl })
                  return
                }
                setInstallConfirm({
                  suite,
                  ...(source?.lockCommit === undefined ? {} : { lockCommit: source.lockCommit }),
                  ...(source?.local === true ? { localSource: true } : {})
                })
              }
            }
          })
    }
  })
  const handlePolicySyncNow = async (): Promise<void> => {
    setBusy('policy:sync')
    try {
      await syncPolicy()
      await refresh(true)
      setToast({ key: Date.now(), message: t('policySyncedNotice') })
    } catch (error) {
      setToast({ key: Date.now(), message: `${t('actionFail')}: ${clientErrorMessage(t, error)}` })
    } finally {
      setBusy(undefined)
    }
  }
  const activePolicy = overview.policy
  const showPolicyBanner =
    activePolicy !== undefined &&
    (activePolicy.active ||
      activePolicy.binding !== undefined ||
      activePolicy.lastSyncError !== undefined ||
      activePolicy.approvalRequired === true ||
      activePolicy.failClosedBlocked === true)
  const trustMessage = activePolicy?.governance?.trustMessage
  const isConfirmManaged = installConfirm !== undefined && activePolicy?.managedSources?.some(source => source.id === installConfirm.suite.sourceId) === true
  const showInstallTrustBanner = installConfirm !== undefined && trustMessage !== undefined && trustMessage !== '' && !isConfirmManaged
  return h(ErrorBoundary, {
    fallback: error => h('div', { className: panelCss.empty }, `${t('actionFail')}: ${error.message}`),
    children: h(
      'div',
      { className: mode === 'page' ? `${css.market} ${css.pageMode}` : css.market },
      h(
        'div',
        { className: css.header },
        h(PanelHeader, {
          // The Market tab already names this page; the description is the part
          // that says something the tab does not.
          subtitle: t('navDescription'),
          actions: h(PanelActions, {
            addLabel: t('addSource'),
            onAdd: () => {
              setEditorError(undefined)
              setEditor({ mode: 'add' })
            },
            ...(onStartChat === undefined
              ? {}
              : {
                  onStartChat: () => onStartChat(buildChatCreationPrompt(t, 'market')),
                  createByFormLabel: t('createByForm'),
                  createViaChatLabel: t('createViaChat')
                }),
            refreshLabel: t('refreshAll'),
            onRefresh: () => {
              void action('s:refresh:all', 'sources/refresh', {})
            },
            extra: h(
              Fragment,
              null,
              h(
                'button',
                {
                  type: 'button',
                  className: cardCss.iconBtn,
                  title: t('policyButton'),
                  'aria-label': t('policyButton'),
                  onClick: () => setPolicyModal({ open: true })
                },
                h(IconShieldOutlineMedium, { size: 16 })
              ),
              h(
                'button',
                { type: 'button', className: cardCss.iconBtn, title: t('discoverMarketButton'), 'aria-label': t('discoverMarketButton'), onClick: () => setImportModal({}) },
                h(IconGlobeOutlineMedium, { size: 16 })
              ),
              assistantEnabled
                ? h(
                    'button',
                    { type: 'button', className: cardCss.iconBtn, title: t('marketSuggest'), 'aria-label': t('marketSuggest'), onClick: () => setSuggesting(true) },
                    h(IconSparkleMedium, { size: 16 })
                  )
                : null
            ),
            busy: busy !== undefined
          })
        }),
        readError === undefined ? null : h(ReadFailed, { message: readError, retryLabel: t('readRetry'), onRetry: () => void refresh(true) }),
        !showPolicyBanner
          ? null
          : h(
              'div',
              { className: css.policyBanner, role: 'region', 'aria-label': t('policyButton') },
              h(
                'div',
                { className: css.policyBannerMeta },
                h(IconShieldOutlineMedium, { size: 14 }),
                activePolicy.active
                  ? h(
                      Fragment,
                      null,
                      h(
                        'span',
                        { className: css.policyBannerTitle },
                        t('policyBannerSummary', {
                          org: activePolicy.orgName ?? activePolicy.orgId ?? '',
                          rev: activePolicy.revision ?? '-',
                          mode: activePolicy.governance.allowUserSources ? t('policyModeBaseline') : t('policyModeAllowlist')
                        })
                      ),
                      h(
                        Tag,
                        { tone: activePolicy.governance.allowUserSources ? 'info' : 'warning' },
                        t('policyBannerCounts', {
                          required: String(activePolicy.requiredCount),
                          blocked: String(activePolicy.blockedCount)
                        })
                      )
                    )
                  : h('span', null, t('policyStatusInactive')),
                activePolicy.approvalRequired === true ? h(Tag, { tone: 'warning' }, t('policyApprovalBadge')) : null,
                activePolicy.failClosedBlocked === true ? h(Tag, { tone: 'danger' }, t('policyDoctorFailClosedBlocked')) : null,
                activePolicy.lastSyncError === undefined ? null : h(Tag, { tone: 'danger' }, t('policySyncErrorWarn', { error: activePolicy.lastSyncError }))
              ),
              h(
                'div',
                { className: css.policyBannerActions },
                h(Button, { size: 'sm', variant: 'outline', disabled: busy !== undefined, onClick: () => void handlePolicySyncNow() }, t('policySyncNow')),
                h(Button, { size: 'sm', variant: 'ghost', onClick: () => setPolicyModal({ open: true }) }, t('policyDetailsAction'))
              )
            ),
        h(
          'div',
          { className: css.marketControls },
          h(SourceTabsRow, {
            t,
            items: sourceItems,
            activeId: category,
            onSelect: setCategory,
            onDelete: id => setConfirm({ kind: 'removeSource', sourceId: id, deleteCheckout: true }),
            onEdit: id => {
              const source = overview.sources.find(entry => entry.id === id)
              if (source !== undefined) {
                setEditorError(undefined)
                setEditor({ mode: 'edit', source })
              }
            }
          }),
          unmanaged.length === 0
            ? null
            : h(
                'div',
                { className: css.unmanagedRow },
                h('span', { className: css.unmanagedLabel }, t('unmanagedTitle')),
                ...unmanaged.map(entry =>
                  h(
                    'span',
                    { key: entry.id, className: css.unmanagedChip, title: entry.url ?? t('unmanagedNoRemote') },
                    h('span', { className: css.unmanagedChipName }, entry.id),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: css.unmanagedAdopt,
                        disabled: busy !== undefined,
                        title: t('unmanagedAdopt'),
                        onClick: () => {
                          void adoptSource(entry.id)
                        }
                      },
                      '＋'
                    )
                  )
                )
              )
        )
      ),
      // Keep the global mask until both the mutation and list refresh finish.
      busy !== undefined ? h(BusyIndicator, { overlay: true, label: t('panelWorking') }) : null,
      h(ResourceSurface, {
        t,
        entries,
        capabilities: { toggle: true, counts: true },
        // Every row here is a suite, so the face draws the two state cuts and
        // no provider cut: a suite that is switched on and one that is switched
        // off are two lists a reader asks for separately, and a suite that is
        // listed but not installed belongs to neither. The cut is on state, not
        // on installed: the card's rail and its install action already say
        // whether a suite is here yet, and a 已安装/未安装 cut asked the reader
        // to hide rows to find out what they had.
        filters: surfaceCuts('market', t, () => 'suite'),
        searchLabel: t('searchPh'),
        searchPlaceholder: t('searchPh'),
        beforeView: h(BilingualToggle, { t, showOriginal, onToggle: () => setShowOriginal(current => !current) }),
        toListLabel: t('switchToList'),
        toGridLabel: t('switchToGrid'),
        // A first run has one registered source and nothing cloned yet, so the
        // list is empty for the one reader who has no idea what to do next: name
        // the control that fills it instead of reporting a search that found
        // nothing. A filtered or searched miss keeps the matching wording.
        // A first run has one registered source and nothing cloned yet, so the
        // list is empty for the one reader who has no idea what to do next: name
        // the control that fills it instead of reporting a search that found
        // nothing. A filtered or searched miss keeps the matching wording.
        emptyText:
          readError !== undefined && overview.totals.all === 0 ? t('statusUnreadable') : loading ? t('loading') : overview.totals.all === 0 ? t('emptyNoSources') : t('empty'),
        ...(readError === undefined && !loading && overview.totals.all === 0
          ? {
              emptyContent: h(
                'div',
                { className: css.emptyOnboarding },
                h('strong', { className: css.emptyOnboardingTitle }, t('emptyOnboardingTitle')),
                h('p', { className: css.emptyOnboardingDesc }, t('emptyOnboardingDesc')),
                h(
                  'div',
                  { className: css.emptyOnboardingActions },
                  h(
                    Button,
                    {
                      variant: 'primary',
                      size: 'sm',
                      disabled: busy !== undefined,
                      onClick: () => {
                        void action('s:refresh:all', 'sources/refresh', {})
                      }
                    },
                    t('emptyOnboardingSync')
                  ),
                  h(
                    Button,
                    {
                      variant: 'outline',
                      size: 'sm',
                      onClick: () => {
                        window.open(onlineStoreUrl(language), '_blank', 'noopener,noreferrer')
                      }
                    },
                    t('emptyOnboardingStore')
                  ),
                  h(
                    Button,
                    {
                      variant: 'ghost',
                      size: 'sm',
                      onClick: () => {
                        setEditorError(undefined)
                        setEditor({ mode: 'add' })
                      }
                    },
                    t('addSource')
                  )
                )
              )
            }
          : {}),
        onOpen: id => {
          const suite = suiteById.get(id)
          if (suite !== undefined) setDetail(suite)
        },
        onToggle: (id, enabled) => {
          const suite = suiteById.get(id)
          if (suite !== undefined) void action(`e:${suite.suiteId}`, 'set-enabled', { sourceId: suite.sourceId, suiteId: suite.suiteId, enabled })
        },
        isOn: id => suiteById.get(id)?.enabled === true,
        isToggleDisabled: id => busy !== undefined || suiteById.get(id)?.policyLocked === true
      }),
      toast === undefined ? null : h(Toast, { key: toast.key, text: toast.message, onDone: () => setToast(undefined) }),
      // The ask: what is this workspace for? The answer narrows the list, and installation stays
      // the per-suite confirmation it already was.
      assistantEnabled && suggesting
        ? h(AiSelectionModal, {
            t,
            mode: 'install',
            // The reader judges a row from the same card the market draws: name,
            // version, source tag, description and surface counts.
            candidates: overview.suites
              .filter(suite => !suite.enabled)
              .map(suite => ({
                id: `${suite.sourceId}/${suite.suiteId}`,
                label: suite.name,
                ...(suite.description === undefined ? {} : { description: suite.description })
              })),
            candidateFacts: id => {
              const suite = overview.suites.find(candidate => `${candidate.sourceId}/${candidate.suiteId}` === id)
              return suite === undefined ? undefined : factsOf(suite)
            },
            onOpenCandidate: id => {
              const suite = overview.suites.find(candidate => `${candidate.sourceId}/${candidate.suiteId}` === id)
              if (suite !== undefined) setDetail(suite)
            },
            onApply: async (_suggestion, ids) => {
              setPickedIds([...ids])
              setCategory('all')
              setSuggesting(false)
            },
            onClose: () => setSuggesting(false)
          })
        : null,
      pickedIds === undefined
        ? null
        : h(
            'div',
            { className: css.suggestionBanner, role: 'status' },
            h('span', null, t('marketSuggestApplied', { count: String(pickedIds.length) })),
            h(
              'button',
              { type: 'button', className: cardCss.iconBtn, title: t('marketSuggestClear'), 'aria-label': t('marketSuggestClear'), onClick: () => setPickedIds(undefined) },
              h(IconCloseOutlineMedium)
            )
          ),
      installConfirm === undefined
        ? null
        : showInstallTrustBanner
          ? (() => {
              const confirmSuite = installConfirm.suite
              const confirmCounts = factsOf(confirmSuite).counts ?? []
              const confirmExecutable = confirmSuite.surfaces.mcp > 0 || confirmSuite.surfaces.hooks > 0
              const onConfirmTrustInstall = async (): Promise<void> => {
                const ok = await action(`i:${confirmSuite.suiteId}`, 'install', {
                  sourceId: confirmSuite.sourceId,
                  suiteId: confirmSuite.suiteId
                })
                if (ok) setInstallConfirm(undefined)
              }
              return h(DetailModal, {
                open: true,
                onClose: () => setInstallConfirm(undefined),
                title: t('installConfirmTitle'),
                description: t('installConfirmDesc'),
                closeLabel: t('cancel'),
                size: 'md',
                frame: false,
                actions: [
                  h(Button, { key: 'cancel', variant: 'outline', disabled: busy !== undefined, onClick: () => setInstallConfirm(undefined) }, t('cancel')),
                  h(Button, { key: 'confirm', variant: 'primary', disabled: busy !== undefined, onClick: () => void onConfirmTrustInstall() }, t('installConfirmAction'))
                ],
                children: h(
                  'div',
                  { className: css.installConfirmBody },
                  h(
                    'div',
                    { className: css.policyTrustBanner, role: 'alert', 'data-policy-trust-banner': 'true' },
                    h('div', { className: css.policyTrustTitle }, t('policyTrustNoticeTitle')),
                    h('p', { className: css.policyTrustBody }, trustMessage)
                  ),
                  h('div', { className: css.installConfirmSuite }, `${confirmSuite.sourceId} / ${confirmSuite.name}`),
                  confirmSuite.version === undefined ? null : h('div', { className: css.installConfirmMeta }, `${t('version')}: v${confirmSuite.version}`),
                  installConfirm.lockCommit === undefined
                    ? null
                    : h('div', { className: css.installConfirmCommit }, `${t('installConfirmSource')}: ${installConfirm.lockCommit.slice(0, 12)}`),
                  installConfirm.lockCommit === undefined && installConfirm.localSource === true
                    ? h('div', { className: css.installConfirmCommit }, `${t('installConfirmSource')}: ${t('installConfirmLocalTree')}`)
                    : null,
                  confirmCounts.length === 0
                    ? h('div', { className: css.installConfirmMeta }, t('installConfirmNoSurfaces'))
                    : h(
                        'div',
                        { className: css.installConfirmTags },
                        confirmCounts.map(tag => h('span', { key: tag.label, className: css.tag }, `${tag.label} ${tag.count}`))
                      ),
                  confirmExecutable ? h('div', { className: css.installConfirmWarn }, t('installConfirmExecutable')) : null
                )
              })
            })()
          : h(InstallConfirmModal, {
              t,
              state: installConfirm,
              busy: busy !== undefined,
              onClose: () => setInstallConfirm(undefined),
              onConfirm: async () => {
                const ok = await action(`i:${installConfirm.suite.suiteId}`, 'install', {
                  sourceId: installConfirm.suite.sourceId,
                  suiteId: installConfirm.suite.suiteId
                })
                if (ok) setInstallConfirm(undefined)
                return ok
              }
            }),
      // Removing a source also chooses whether the managed checkout goes with
      // it, which is a choice rather than an acknowledgement, so it keeps the
      // plain confirm; uninstall has nothing to choose and takes the host's
      // risk acknowledgement instead.
      confirm !== undefined && confirm.kind === 'removeSource'
        ? h(DetailModal, {
            open: true,
            onClose: () => setConfirm(undefined),
            title: t('removeSourceConfirmTitle', { sourceId: confirm.sourceId }),
            closeLabel: t('cancel'),
            description: t('removeSourceConfirmDesc'),
            // One question and one checkbox: the small frame, and never the
            // settings-sized frame a resource detail rides.
            size: 'sm',
            frame: false,
            actions: [
              h(Button, { key: 'cancel', variant: 'outline', disabled: busy !== undefined, onClick: () => setConfirm(undefined) }, t('cancel')),
              h(
                Button,
                {
                  key: 'confirm',
                  variant: 'primary',
                  disabled: busy !== undefined,
                  onClick: () => {
                    void confirmAction()
                  }
                },
                t('confirmDelete')
              )
            ],
            children: h(
              'label',
              { className: css.confirmCheck },
              h('input', {
                type: 'checkbox',
                checked: confirm.deleteCheckout,
                onChange: event =>
                  setConfirm({
                    ...confirm,
                    deleteCheckout: event.target.checked
                  })
              }),
              confirm.deleteCheckout ? t('removeSourceDeleteFiles') : t('removeSourceKeepFiles')
            )
          })
        : null,
      h(RiskConfirmation, {
        open: confirm !== undefined && confirm.kind === 'uninstall',
        title: t('uninstallConfirmTitle'),
        description: t('uninstallConfirmDesc'),
        acknowledgeLabel: t('uninstallAcknowledge'),
        cancelLabel: t('cancel'),
        closeLabel: t('cancel'),
        confirmLabel: t('confirmDelete'),
        acknowledged: uninstallAck,
        disabled: busy !== undefined,
        onAcknowledgedChange: setUninstallAck,
        onCancel: () => setConfirm(undefined),
        onConfirm: () => {
          void confirmAction()
        }
      }),
      detail === undefined
        ? null
        : h(SuiteDetailModal, {
            t,
            sourceId: detail.sourceId,
            suiteId: detail.suiteId,
            showOriginal,
            onClose: () => setDetail(undefined),
            onInstall: () => {
              const source = overview.sources.find(entry => entry.id === detail.sourceId)
              setInstallConfirm({
                suite: detail,
                ...(source?.lockCommit === undefined ? {} : { lockCommit: source.lockCommit }),
                ...(source?.local === true ? { localSource: true } : {})
              })
              setDetail(undefined)
            },
            onUninstall:
              detail.policyLocked === true
                ? undefined
                : () => {
                    openUninstall(detail)
                    setDetail(undefined)
                  }
          }),
      editor === undefined
        ? null
        : h(SourceEditorModal, {
            t,
            editor,
            busy: busy !== undefined,
            alert: editorError,
            onClose: () => {
              setEditorError(undefined)
              setEditor(undefined)
            },
            onSave: async ({ url, branch, kind, sha256 }) => {
              setEditorError(undefined)
              const key = editor.mode === 'edit' ? `s:edit:${editor.source.id}` : `s:add:${url}`
              const body: Record<string, unknown> = { url, local: kind === 'local', kind }
              if (branch !== '' && kind === 'git') body['branch'] = branch
              if (sha256 !== '' && kind === 'archive') body['sha256'] = sha256
              setBusy(key)
              try {
                if (editor.mode === 'add') {
                  const payload = await postAction('sources/add', body)
                  const derived = (payload['source'] as { id?: string } | undefined)?.id
                  await refresh(true)
                  setEditor(undefined)
                  if (derived !== undefined) setCategory(derived)
                  return true
                }
                await postAction('sources/update', { id: editor.source.id, ...body })
                await refresh(true)
                setEditor(undefined)
                return true
              } catch (error) {
                setEditorError(clientErrorMessage(t, error))
                return false
              } finally {
                setBusy(undefined)
              }
            }
          }),
      importModal === undefined
        ? null
        : h(ImportLinkModal, {
            t,
            language,
            ...(importModal.initialValue === undefined ? {} : { initialValue: importModal.initialValue }),
            ...(importModal.initialIntent === undefined ? {} : { initialIntent: importModal.initialIntent }),
            busy: busy !== undefined,
            onClose: () => setImportModal(undefined),
            onPolicyLink: intent => {
              setImportModal(undefined)
              setPolicyModal({
                open: true,
                prefill: { mode: 'url', url: intent.url, ...(intent.pubkey === undefined ? {} : { pubkey: intent.pubkey }) }
              })
            },
            onConfirm: async intent => {
              const canonical = (value: string): string =>
                value
                  .trim()
                  .replace(/\/+$/, '')
                  .replace(/\.git$/i, '')
                  .replace(/\/+$/, '')
                  .toLowerCase()
              const existing = overview.sources.find(source => canonical(source.url) === canonical(intent.url) && (source.branch ?? '') === (intent.branch ?? ''))
              setBusy(`s:import:${intent.url}`)
              try {
                let targetSourceId = existing?.id
                if (existing !== undefined) {
                  if (intent.kind === 'archive' && intent.sha256 !== undefined && (existing.lockCommit ?? '').toLowerCase() !== intent.sha256) {
                    await postAction('sources/update', {
                      id: existing.id,
                      url: intent.url,
                      local: false,
                      kind: 'archive',
                      sha256: intent.sha256
                    })
                  }
                  await postAction('sources/refresh', { id: existing.id })
                } else {
                  const body: Record<string, unknown> = { url: intent.url, local: false, kind: intent.kind }
                  if (intent.branch !== undefined) body['branch'] = intent.branch
                  if (intent.kind === 'archive' && intent.sha256 !== undefined) body['sha256'] = intent.sha256
                  const payload = await postAction('sources/add', body)
                  targetSourceId = (payload['source'] as { id?: string } | undefined)?.id
                }
                invalidateOverview()
                const fresh = await loadOverview().promise
                setOverview(fresh)
                setOverviewLanguage(languageRef.current)
                setReadError(undefined)
                setImportModal(undefined)
                if (targetSourceId !== undefined) setCategory(targetSourceId)
                if (intent.plugin !== undefined && targetSourceId !== undefined) {
                  const needle = intent.plugin.toLowerCase()
                  const matched = fresh.suites.find(suite => suite.sourceId === targetSourceId && (suite.suiteId.toLowerCase() === needle || suite.name.toLowerCase() === needle))
                  if (matched !== undefined) {
                    setDetail(matched)
                  } else {
                    setToast({ key: Date.now(), message: t('importLinkAddedNotice', { source: targetSourceId }) })
                  }
                } else if (targetSourceId !== undefined) {
                  setToast({ key: Date.now(), message: t('importLinkAddedNotice', { source: targetSourceId }) })
                }
                return true
              } catch (error) {
                setToast({ key: Date.now(), message: `${t('actionFail')}: ${clientErrorMessage(t, error)}` })
                return false
              } finally {
                setBusy(undefined)
              }
            }
          }),
      !policyModal.open
        ? null
        : h(PolicyModal, {
            t,
            policy: overview.policy,
            ...(policyModal.prefill === undefined ? {} : { prefill: policyModal.prefill }),
            onClose: () => setPolicyModal({ open: false }),
            onUpdated: async (_next, notice) => {
              setPolicyModal({ open: false })
              await refresh(true)
              setToast({ key: Date.now(), message: notice })
            }
          })
    )
  })
}
