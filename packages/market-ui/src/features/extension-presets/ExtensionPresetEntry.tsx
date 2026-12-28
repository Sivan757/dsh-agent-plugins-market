import { createElement as h, useRef, useState, type ReactNode } from 'react'
import {
  Button,
  Input,
  Menu,
  Tooltip,
  Toast,
  IconSettingsOutlineMedium,
  IconChevronDownOutlineRegular,
  IconCloseOutlineMedium,
  IconEllipsisOutlineMedium,
  IconSparkleMedium,
  IconRefreshOutlineMedium
} from '@deepseek-ai/dsh-client-ui-primitives'
import {
  EXTENSION_SELECTION_PROJECTION_KEY,
  stripConfigurationParentIds,
  parseExtensionName,
  parseExtensionPresetTransfer,
  serializeExtensionPresetTransfer,
  type ExtensionPresetInput,
  type ExtensionPresetLibrary,
  type ExtensionResource
} from '../../../../market-contracts/src/contracts/extension-presets.js'
import type { ExtensionSelectionFace, ExtensionTranslate, UseSessionProjection } from './types.js'
import { ResourceList } from './ResourceList.js'
import type { RenderExtensionDetail } from './details.js'
import { useExtensionWindow, type ExtensionWindowObserver } from './use-window.js'
import { canonicalPresetSelection, presetCoverage, presetSuggestionCandidates, resourceSelected, uniquePresetName } from './resource.js'
import { presetRowFacts } from './row-facts.js'
import { useAssistantEnabled } from '../../ui/capabilities.js'
import { useTranslationEnabled } from '../../ui/translation-enabled.js'
import { AiSelectionModal } from '../../ui/AiSelectionModal.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { AddEntryMenu } from '../../ui/AddEntryMenu.js'
import { buildChatCreationPrompt } from '../../ui/chat-prompts.js'
import css from './presets.module.css'
import entryCss from './entry.module.css'
import { AgentExtensionIcon } from '../../ui/AgentExtensionIcon.js'
import sourceCss from '../../ui/source-strip.module.css'
import panelCss from '../../ui/panel.module.css'
import { ConfirmModal, ReadFailed } from '../../ui/panel.js'
import rc from '../../ui/resource-card.module.css'

/** Re-exported from the leaf so an existing import from this module keeps working. */
export type { ExtensionTranslate } from './types.js'

export interface ExtensionPresetEntryProps {
  sessionId: string
  t: ExtensionTranslate
  renderDetail: RenderExtensionDetail
  observer?: ExtensionWindowObserver
  /** Host-computed projection values; absent outside a session-scoped seat. */
  useProjection?: UseSessionProjection
  onStartChat?: ((prompt: string) => void) | undefined
}

export function ExtensionPresetEntry(props: ExtensionPresetEntryProps): ReactNode {
  return h(SessionEntry, { ...props, key: props.sessionId })
}
function SessionEntry({ sessionId, t, renderDetail, observer, useProjection, onStartChat }: ExtensionPresetEntryProps): ReactNode {
  const { data, error, mutate, retry, refresh } = useExtensionWindow(sessionId, observer)
  const selected = data?.intendedSelection ?? data?.state.selection
  const [menu, setMenu] = useState(false),
    [manager, setManager] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<ExtensionPresetInput>({ name: '', enabledIds: [] })
  const draftRef = useRef(draft),
    draftRevision = useRef(0)
  const [dirty, setDirty] = useState(false),
    [libraryDraft, setLibraryDraft] = useState(false)
  const [feedback, setFeedback] = useState(''),
    [writes, setWrites] = useState(0)
  const [toast, setToast] = useState<{ id: number; text: string; success: boolean }>()
  const sequence = useRef(0)
  // The suggestion path reports its own outcome: the manager's report keeps its token to
  // itself, and a suggestion that lands or does not is told apart from every other write.
  const aiToken = useRef(0)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [naming, setNaming] = useState<'save' | 'default' | 'rename' | null>(null),
    [newName, setNewName] = useState('')
  const [deletingId, setDeletingId] = useState<string>()
  const [detail, setDetail] = useState<ExtensionResource>()
  const [suggesting, setSuggesting] = useState(false)
  // One reading mode for the whole manager: the switch lives in the list's
  // toolbar, so the cards and the detail dialog behind them flip together.
  const [showOriginal, setShowOriginal] = useState(false)
  const translationEnabled = useTranslationEnabled()
  const assistantEnabled = useAssistantEnabled()
  const [clipboard, setClipboard] = useState<'copy' | 'paste' | null>(null),
    [clipText, setClipText] = useState('')
  const [leave, setLeave] = useState<{ action: () => void }>()
  const [replacement, setReplacement] = useState<{ presetId: string | null }>()
  // The preset the person just clicked. The commit is a mount, not a database write,
  // so the chip answers the click now and the acknowledged selection reconciles it;
  // holding the old name until a server-side mount finished reads as a frozen control.
  const [pendingSelection, setPendingSelection] = useState<{ id: string | null; name: string | null }>()
  // The same shape the server capture publishes: available, globally on, and
  // never carrying a configuration parent id.
  const globalIds = () =>
    stripConfigurationParentIds(data?.resources.filter(row => row.available && row.control !== 'global-only' && row.globalEnabled !== false).map(row => row.id) ?? [])
  const setLocal = (next: ExtensionPresetInput) => {
    draftRef.current = next
    setDraft(next)
  }
  const loadEditor = (library: ExtensionPresetLibrary, id: string | null = null) => {
    const preset = library.presets.find(p => p.id === id)
    draftRevision.current = library.revision
    setEditing(preset?.id ?? null)
    setLibraryDraft(false)
    setDirty(false)
    setLocal({ name: preset?.name ?? '', enabledIds: preset ? [...preset.enabledIds] : globalIds() })
    setFeedback('')
  }
  /**
   * Commit one preset choice, showing it before the server acknowledges it.
   *
   * The commit mounts suites, hooks and services, so waiting for it before the chip
   * says anything reads as a frozen control. A failure drops the pending name, so the
   * chip falls back to whatever the session still runs; a second click replaces the
   * pending one without the first write's settlement clearing it.
   * @param presetId - the preset to run, or null for the global selection.
   * @param success - the sentence the toast shows once the commit is acknowledged.
   * @returns after the write settles.
   */
  const applyPreset = async (presetId: string | null, success?: string): Promise<void> => {
    const name = presetId === null ? null : data?.library.presets.find(row => row.id === presetId)?.name
    if (name !== undefined) setPendingSelection({ id: presetId, name })
    try {
      await report(() => mutate('select', { presetId }), success)
    } finally {
      setPendingSelection(current => (current?.id === presetId ? undefined : current))
    }
  }
  /**
   * Choose a preset, and say what it changed besides the switches.
   *
   * A preset can carry an output style now, so selecting one may change how the session
   * answers as well as what is installed. A silent change to the reader's style is the
   * kind of surprise this surface is supposed to remove, so the toast names it.
   */
  const selectPreset = (presetId: string | null): void => {
    const styleRow = presetId === null ? undefined : styleOfPreset(presetId)
    // The menu keeps closing itself, and a modified selection still asks before replacing;
    // only the confirmation sentence is this function's business.
    setMenu(false)
    if (selected?.modified) {
      setReplacement({ presetId })
      return
    }
    void applyPreset(presetId, styleRow === undefined ? t('epSelected') : t('epSelectedWithStyle', { style: styleRow }))
  }
  /**
   * One line saying what a set of ids covers.
   *
   * The counts are the manager's own rows, so the sentence cannot disagree with the tabs
   * below it: capabilities switched on, the single style when one is chosen, and the
   * instruction files, which have no switch and are listed regardless.
   */
  const summaryOf = (ids: readonly string[]): string => {
    // The counts come from one helper so the sentence cannot drift from the faces: suites
    // in the unit the market face totals, the single style when chosen, and the instruction
    // files — with the ones the host does not inject named, not smoothed over.
    const coverage = presetCoverage(data?.resources ?? [], ids)
    const files =
      coverage.missingFiles === 0
        ? t('epSummaryFiles', { count: String(coverage.files) })
        : t('epSummaryFilesPartial', { count: String(coverage.files), missing: String(coverage.missingFiles) })
    return [
      t('epSummaryCapabilities', { count: String(coverage.suites) }),
      coverage.style === undefined
        ? t('epSummaryNoStyle')
        : coverage.styleInEffect
          ? t('epSummaryStyle', { style: coverage.style })
          : t('epSummaryStylePending', { style: coverage.style }),
      files
    ].join(' · ')
  }
  /** The style name a preset carries, when the inventory knows it. */
  const styleOfPreset = (presetId: string): string | undefined => {
    const preset = data?.library.presets.find(row => row.id === presetId)
    const styleId = preset?.enabledIds.find(id => id.startsWith('outputStyles:'))
    if (styleId === undefined) return undefined
    return data?.resources.find(row => row.id === styleId)?.name
  }
  const report = async (operation: () => Promise<unknown>, success = t('epSaved')) => {
    const token = ++sequence.current
    setWrites(value => value + 1)
    setFeedback(t('epSaving'))
    try {
      await operation()
      if (token === sequence.current) {
        setFeedback(success)
        if (!manager) setToast({ id: token, text: success, success: true })
      }
    } catch (reason) {
      if (token === sequence.current) {
        const text = t('epFailed') + ' ' + String(reason)
        setFeedback(text)
        if (!manager) setToast({ id: token, text, success: false })
      }
    } finally {
      setWrites(value => value - 1)
    }
  }
  const transition = (action: () => void) => {
    if (writes > 0) return
    if (dirty) {
      setLeave({ action })
      return
    }
    action()
  }
  const dismiss = () => transition(() => setManager(false))
  const saveNamed = (next: ExtensionPresetInput) => {
    if (!editing) return
    setDirty(true)
    void report(async () => {
      await mutate('update', { id: editing, ...next }, draftRevision)
      if (draftRef.current === next) setDirty(false)
    })
  }
  const patch = (row: ExtensionResource, enabled: boolean) => {
    if (!row.available || row.control === 'global-only') return
    // The closure a selection keeps — a row under a suite carries the suite, a suite
    // carries the rows under it — is the one the suggestion path uses too.
    const ids = canonicalPresetSelection(data?.resources ?? [], draftRef.current.enabledIds, [{ id: row.id, enabled }])
    const next = { ...draftRef.current, enabledIds: ids }
    setLocal(next)
    if (editing) saveNamed(next)
    else {
      setLibraryDraft(true)
      setDirty(true)
    }
  }
  const openManager = () => {
    if (!data || manager) return
    setMenu(false)
    refresh()
    loadEditor(data.library, selected?.presetId ?? null)
    setManager(true)
  }
  const beginName = (mode: 'save' | 'default' | 'rename') => {
    setActionsOpen(false)
    setNewName(mode === 'rename' ? draft.name : uniquePresetName(draft.name || t('epCustom'), data?.library.presets.map(p => p.name) ?? []))
    setNaming(mode)
  }
  const save = () => {
    if (writes > 0) return
    let name: string
    try {
      name = parseExtensionName(newName)
    } catch {
      setFeedback(t('epInvalid'))
      return
    }
    const mode = naming
    if (mode === 'rename') {
      const next = { ...draftRef.current, name }
      setLocal(next)
      setNaming(null)
      saveNamed(next)
      return
    }
    const before = new Set(data?.library.presets.map(p => p.id))
    void report(async () => {
      let next = await mutate('create', { name, enabledIds: draftRef.current.enabledIds })
      const created = next.library.presets.find(p => !before.has(p.id))
      if (!created) throw new Error(t('epLoadFailed'))
      // Publish the successful save before attempting the separate default mutation.
      loadEditor(next.library, created.id)
      setNaming(null)
      if (mode === 'default') {
        next = await mutate('default', { id: created.id })
        draftRevision.current = next.library.revision
      }
    })
  }
  const copy = async () => {
    if (!editing) return
    const text = serializeExtensionPresetTransfer(draftRef.current)
    try {
      await navigator.clipboard.writeText(text)
      setFeedback(t('epCopied'))
    } catch {
      setClipText(text)
      setClipboard('copy')
    }
  }
  const importText = (text: string) => {
    let input: ExtensionPresetInput
    try {
      input = parseExtensionPresetTransfer(text)
    } catch {
      setFeedback(t('epInvalid'))
      return
    }
    const name = uniquePresetName(input.name, data?.library.presets.map(p => p.name) ?? [])
    const before = new Set(data?.library.presets.map(p => p.id))
    void report(async () => {
      const next = await mutate('create', { ...input, name })
      loadEditor(next.library, next.library.presets.find(p => !before.has(p.id))?.id)
      setClipboard(null)
    })
  }
  const paste = async () => {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      setClipText('')
      setClipboard('paste')
      return
    }
    importText(text)
  }
  const defaultSelected = !libraryDraft && data?.library.defaultPresetId === editing
  const setDefault = () => {
    if (libraryDraft) {
      beginName('default')
      return
    }
    void report(async () => {
      const next = await mutate('default', { id: editing })
      draftRevision.current = next.library.revision
    })
  }
  const unready = data?.status?.ready === false
  // The host folds the committed selection into a session projection, so the chip
  // has an answer before any request runs: this is the same carrier the host's own
  // composer chips read, and it exists for a session that has no Agent yet. A
  // pending request is the newer intent, so an answered panel wins over the fold.
  const projected = useProjection?.(EXTENSION_SELECTION_PROJECTION_KEY) as ExtensionSelectionFace | undefined
  const face =
    pendingSelection !== undefined
      ? { presetId: pendingSelection.id, presetName: pendingSelection.name, modified: false }
      : selected === undefined
        ? projected
        : { presetId: selected.presetId, presetName: selected.presetName, modified: selected.modified }
  // What the entry says beside its icon: the preset this session is in, or the
  // global word when it follows no preset. The modified suffix stays in the tooltip
  // and the accessible name, because the composer row is shared with Permissions
  // and Plan and a translated suffix would push it wider without answering the
  // reader's question. Nothing is drawn before the first answer: a state word here
  // would be a wait the other composer chips never ask for.
  const label = face === undefined ? (error === '' ? undefined : t('epLoadFailed')) : (face.presetName ?? t('epGlobal'))
  const name = label === undefined ? t('epTitle') : label + (face?.modified === true ? ' · ' + t('epModified') : '')
  const accessibleName = label === undefined ? t('epTitle') : t('epTitle') + ' · ' + name
  const savedDirty = dirty && !libraryDraft
  const duplicate = data?.library.presets.some(p => p.name === newName.trim() && (naming !== 'rename' || p.id !== editing)) === true
  const editableClipboard = (target: EventTarget | null) => target instanceof HTMLElement && !!target.closest('input, textarea, select, [contenteditable="true"]')
  return (
    <span>
      <Menu
        open={menu}
        onClose={() => setMenu(false)}
        portal
        side="top"
        dense
        selection="check"
        selectedId={unready || face?.modified === true ? undefined : (face?.presetId ?? 'global')}
        anchor={
          <Tooltip label={accessibleName} side="top">
            <span>
              <button
                type="button"
                className={entryCss.entryTrigger}
                aria-label={accessibleName}
                aria-haspopup="menu"
                aria-expanded={menu}
                disabled={manager}
                onClick={() => {
                  if (!menu) refresh()
                  setMenu(value => !value)
                }}
              >
                <span className={entryCss.entryIcon} aria-hidden>
                  <AgentExtensionIcon />
                </span>
                {label !== undefined && <span className={entryCss.entryLabel}>{label}</span>}
                <span className={menu ? `${entryCss.entryChevron} ${entryCss.entryChevronOpen}` : entryCss.entryChevron} aria-hidden>
                  <IconChevronDownOutlineRegular />
                </span>
              </button>
            </span>
          </Tooltip>
        }
        footer={[{ id: 'manage', label: t('epManage'), icon: <IconSettingsOutlineMedium />, disabled: !data }]}
        items={[
          { type: 'label', id: 'heading', text: t('epTitle') },
          { id: 'global', label: t('epGlobal'), icon: <IconRefreshOutlineMedium />, disabled: !data || unready || writes > 0 },
          ...(data?.library.presets.map(p => ({ id: p.id, label: p.name, icon: <AgentExtensionIcon size={16} />, disabled: unready || writes > 0 })) ?? []),

          // A session whose selection could not be published is a failed read, not a
          // wait: the panel names the failure the same way every other read failure
          // is named, and offers the recovery that clears it.
          ...(unready
            ? [
                {
                  type: 'label' as const,
                  id: 'not-ready',
                  text: t('epLoadFailed') + (data?.status?.error === undefined ? '' : ' ' + data.status.error)
                },
                ...(data?.status?.recoverable === true ? [{ id: 'recover', label: t('epRecover'), disabled: data.busy || writes > 0 }] : [])
              ]
            : []),
          // The session is ready but its catalog read is in flight, so its tools
          // are hidden for a moment. Without this line the only report is the
          // model saying a tool is gone.
          ...(data?.status?.inventoryPending === true && !unready ? [{ type: 'label' as const, id: 'inventory-pending', text: t('epInventoryPending') }] : []),
          ...(error
            ? [
                { type: 'label' as const, id: 'error', text: t('epLoadFailed') + ' ' + error },
                { id: 'retry', label: t('epRetry') }
              ]
            : [])
        ]}
        onSelect={id =>
          id === 'manage' ? openManager() : id === 'retry' ? retry() : id === 'recover' ? void report(() => mutate('recover', {})) : selectPreset(id === 'global' ? null : id)
        }
      />
      {toast && <Toast key={toast.id} text={toast.text} tone={toast.success ? 'success' : undefined} holdMs={toast.success ? 3000 : 10000} onDone={() => setToast(undefined)} />}
      {manager && data && (
        <DetailModal
          open
          title={t('epManageTitle')}
          closeLabel={t('epClose')}
          size="lg"
          height="frame"
          contentClassName={css.modalContent}
          onClose={dismiss}
          actions={
            <>
              <Button variant="outline" disabled={writes > 0 || savedDirty || defaultSelected} onClick={setDefault}>
                {defaultSelected ? t('epIsDefault') : t('epDefault')}
              </Button>
              <Button variant="primary" disabled={writes > 0 || savedDirty} onClick={libraryDraft ? () => beginName('save') : dismiss}>
                {libraryDraft ? t('epSave') : t('epDone')}
              </Button>
            </>
          }
        >
          <div
            className={`${css.managerBody} ${panelCss.shell}`}
            tabIndex={0}
            onKeyDown={event => {
              if (!(event.ctrlKey || event.metaKey) || event.altKey || editableClipboard(event.target) || window.getSelection()?.toString()) return
              if (event.key.toLowerCase() === 'c' && editing) {
                event.preventDefault()
                void copy()
              }
              if (event.key.toLowerCase() === 'v' && !writes) {
                event.preventDefault()
                transition(() => void paste())
              }
            }}
            onCopy={event => {
              if (editableClipboard(event.target) || window.getSelection()?.toString() || !editing) return
              event.preventDefault()
              event.clipboardData.setData('text/plain', serializeExtensionPresetTransfer(draftRef.current))
              setFeedback(t('epCopied'))
            }}
            onPaste={event => {
              if (editableClipboard(event.target) || window.getSelection()?.toString() || writes) return
              const text = event.clipboardData.getData('text/plain')
              if (!text) return
              event.preventDefault()
              transition(() => importText(text))
            }}
          >
            {error === undefined || error === '' ? null : h(ReadFailed, { message: t('epLoadFailed') + ' ' + error, retryLabel: t('readRetry'), onRetry: retry })}
            {/* What this preset covers, in the reader's own units: capabilities that are
                on, the style it carries, and the prompt files it lists. */}
            <p className={panelCss.subtitle} data-preset-summary>
              {summaryOf(draft.enabledIds)}
            </p>
            <div className={css.planBar}>
              <div className={`${css.planStrip} ${sourceCss.sourceTabsBoxLine}`} role="group" aria-label={t('epTitle')}>
                <div className={sourceCss.sourceTabsRow}>
                  <div className={!editing && !libraryDraft ? sourceCss.srcTabOn : sourceCss.srcTab}>
                    <button
                      type="button"
                      className={sourceCss.srcTabMain}
                      aria-pressed={!editing && !libraryDraft}
                      disabled={writes > 0 || savedDirty}
                      onClick={() => transition(() => loadEditor(data.library))}
                    >
                      {t('epGlobal')}
                      {data.library.defaultPresetId === null ? ' · ' + t('epDefaultMarker') : ''}
                    </button>
                  </div>
                  {data.library.presets.map(p => (
                    <div className={editing === p.id ? sourceCss.srcTabOn : sourceCss.srcTab} key={p.id}>
                      <button
                        type="button"
                        className={sourceCss.srcTabMain}
                        aria-pressed={editing === p.id}
                        disabled={writes > 0 || savedDirty}
                        onClick={() => transition(() => loadEditor(data.library, p.id))}
                      >
                        {p.name}
                        {data.library.defaultPresetId === p.id ? ' · ' + t('epDefaultMarker') : ''}
                      </button>
                      <span className={sourceCss.srcTabControls}>
                        <button
                          type="button"
                          className={sourceCss.srcTabDel}
                          aria-label={t('epDelete') + ' ' + p.name}
                          disabled={writes > 0 || dirty}
                          onClick={() => setDeletingId(p.id)}
                        >
                          <IconCloseOutlineMedium size={12} />
                        </button>
                      </span>
                    </div>
                  ))}
                  {libraryDraft && (
                    <div className={sourceCss.srcTabOn}>
                      <button type="button" className={sourceCss.srcTabMain} aria-pressed>
                        {t('epDraft')} ·
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {assistantEnabled && (
                <button type="button" className={rc.iconBtn} aria-label={t('aiSelectTitle')} title={t('aiSelectTitle')} disabled={writes > 0} onClick={() => setSuggesting(true)}>
                  <IconSparkleMedium size={16} />
                </button>
              )}
              <AddEntryMenu
                addLabel={t('epSaveAs')}
                onAddForm={() => beginName('save')}
                onStartChat={
                  onStartChat === undefined
                    ? undefined
                    : () =>
                        transition(() => {
                          setManager(false)
                          onStartChat(buildChatCreationPrompt(t, 'presets'))
                        })
                }
                createByFormLabel={t('epSaveAs')}
                createViaChatLabel={t('epCreateViaChat')}
                busy={writes > 0 || savedDirty}
              />
              <Menu
                open={actionsOpen}
                onClose={() => setActionsOpen(false)}
                portal
                compact
                align="end"
                anchor={
                  <Button size="sm" variant="ghost" aria-label={t('epActions')} aria-haspopup="menu" aria-expanded={actionsOpen} onClick={() => setActionsOpen(value => !value)}>
                    <IconEllipsisOutlineMedium size={16} />
                  </Button>
                }
                items={[
                  { id: 'rename', label: t('epRename'), disabled: !editing || writes > 0 || dirty },
                  { id: 'copy', label: t('epCopy'), disabled: !editing },
                  { id: 'paste', label: t('epPaste'), disabled: writes > 0 }
                ]}
                onSelect={id => {
                  setActionsOpen(false)
                  if (id === 'rename') beginName('rename')
                  else if (id === 'copy') void copy()
                  else
                    transition(() => {
                      setClipText('')
                      setClipboard('paste')
                    })
                }}
              />
            </div>
            {savedDirty && writes === 0 && (
              <div className={`${css.inlineStatus} ${panelCss.subtitle}`} role="alert">
                <span>{feedback}</span>
                {savedDirty && writes === 0 && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        draftRevision.current = data.library.revision
                        saveNamed(draftRef.current)
                      }}
                    >
                      {t('epRetry')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => loadEditor(data.library, editing)}>
                      {t('epDiscard')}
                    </Button>
                  </>
                )}
              </div>
            )}
            <ResourceList
              resources={data.resources}
              ids={draft.enabledIds}
              disabled={false}
              t={t}
              showOriginal={showOriginal}
              onToggleShowOriginal={() => setShowOriginal(current => !current)}
              onToggle={patch}
              onView={setDetail}
            />
          </div>
        </DetailModal>
      )}
      <DetailModal
        open={naming !== null}
        title={t(naming === 'rename' ? 'epRename' : 'epSave')}
        closeLabel={t('epCancel')}
        size="sm"
        frame={false}
        onClose={() => {
          if (!writes) setNaming(null)
        }}
        actions={
          <>
            <Button variant="outline" onClick={() => setNaming(null)} disabled={writes > 0}>
              {t('epCancel')}
            </Button>
            <Button variant="primary" disabled={writes > 0 || !newName.trim() || duplicate} onClick={save}>
              {t(naming === 'default' ? 'epSaveDefault' : naming === 'rename' ? 'epRename' : 'epSave')}
            </Button>
          </>
        }
      >
        <Input
          data-modal-autofocus
          aria-label={t('epName')}
          value={newName}
          maxLength={80}
          aria-invalid={duplicate}
          onChange={event => setNewName(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && !duplicate && newName.trim()) save()
          }}
        />
        {duplicate && <p role="alert">{t('epDuplicate')}</p>}
        {feedback.startsWith(t('epFailed')) && <p role="alert">{feedback}</p>}
      </DetailModal>
      <ConfirmModal
        state={
          deletingId === undefined
            ? undefined
            : {
                title: t('epDelete'),
                description: t('epDeleteConfirm'),
                onConfirm: () =>
                  report(async () => {
                    const next = await mutate('delete', { id: deletingId })
                    if (deletingId === editing) loadEditor(next.library)
                    else draftRevision.current = next.library.revision
                    setDeletingId(undefined)
                  })
              }
        }
        confirmLabel={t('epDelete')}
        cancelLabel={t('epCancel')}
        busy={writes > 0}
        onClose={() => {
          if (!writes) setDeletingId(undefined)
        }}
      />
      <DetailModal
        open={clipboard !== null}
        title={t(clipboard === 'copy' ? 'epCopy' : 'epPaste')}
        description={t(clipboard === 'copy' ? 'epCopyFallback' : 'epPasteHint')}
        closeLabel={t(clipboard === 'paste' ? 'epCancel' : 'epClose')}
        size="sm"
        frame={false}
        onClose={() => {
          if (!writes) setClipboard(null)
        }}
        actions={
          <>
            <Button variant="outline" disabled={writes > 0} onClick={() => setClipboard(null)}>
              {t(clipboard === 'paste' ? 'epCancel' : 'epClose')}
            </Button>
            {clipboard === 'paste' ? (
              <Button variant="primary" disabled={writes > 0 || !clipText.trim()} onClick={() => importText(clipText)}>
                {t('epImport')}
              </Button>
            ) : null}
          </>
        }
      >
        <textarea
          className={css.clipboardText}
          aria-label={t(clipboard === 'copy' ? 'epCopy' : 'epPaste')}
          value={clipText}
          readOnly={clipboard === 'copy'}
          onChange={event => setClipText(event.target.value)}
          onFocus={event => {
            if (clipboard === 'copy') event.target.select()
          }}
        />
        {feedback && <p role="status">{feedback}</p>}
      </DetailModal>
      <ConfirmModal
        state={
          leave === undefined
            ? undefined
            : {
                title: t('epDiscard'),
                description: t('epDiscardHint'),
                onConfirm: () => {
                  const action = leave.action
                  setDirty(false)
                  action()
                }
              }
        }
        confirmLabel={t('epDiscardContinue')}
        cancelLabel={t('epCancel')}
        onClose={() => setLeave(undefined)}
      />
      <ConfirmModal
        state={
          replacement === undefined
            ? undefined
            : {
                title: t('epReplace'),
                description: t('epReplaceHint'),
                onConfirm: () => {
                  const presetId = replacement.presetId
                  void applyPreset(presetId)
                }
              }
        }
        confirmLabel={t('epReplace')}
        cancelLabel={t('epCancel')}
        busy={writes > 0}
        onClose={() => setReplacement(undefined)}
      />
      {assistantEnabled && suggesting
        ? h(AiSelectionModal, {
            t,
            // The rows a preset can carry: everything the manager lists that the runtime
            // has, in the order that keeps the ones that carry a selection when the list
            // is cut at the bound the contract states.
            candidates: presetSuggestionCandidates(data?.resources ?? []),
            // The suggestion rows are the manager's own cards: the facts come
            // from the adapter both surfaces share, and a card opens the same
            // detail dialog the list opens.
            candidateFacts: id => {
              const row = data?.resources.find(resource => resource.id === id)
              return row === undefined ? undefined : presetRowFacts({ t, row, resources: data?.resources ?? [], on: false, showOriginal, translationEnabled })
            },
            onOpenCandidate: id => {
              const row = data?.resources.find(resource => resource.id === id)
              if (row !== undefined) setDetail(row)
            },
            onApply: async (suggestion, ids) => {
              // The suggestion names rows the way a person does, so the preset has to carry
              // the same closure the manager's switches build. A row under a suite carries
              // the suite that owns it, and a suite carries the rows under it: without
              // that the rows it named are stored and read back as nothing selected.
              const enabledIds = canonicalPresetSelection(
                data?.resources ?? [],
                [],
                ids.map(id => ({ id, enabled: true }))
              )
              // The name the model chose may already be taken. A conflict would fail the
              // create and lose the suggestion, so the name is made unique first.
              let name: string
              try {
                name = parseExtensionName(suggestion.name)
              } catch {
                setToast({ id: ++aiToken.current, text: t('epInvalid'), success: false })
                return
              }
              const presetName = uniquePresetName(name, data?.library.presets.map(preset => preset.name) ?? [])
              const before = new Set(data?.library.presets.map(preset => preset.id))
              setWrites(value => value + 1)
              try {
                const next = await mutate('create', { name: presetName, enabledIds })
                // The new preset is the one that appeared, not one found by the name the
                // model asked for: the name may have been changed to make room for it.
                const created = next.library.presets.find(preset => !before.has(preset.id))
                if (created === undefined) throw new Error(t('epLoadFailed'))
                loadEditor(next.library, created.id)
                setToast({ id: ++aiToken.current, text: t('epSaved'), success: true })
                setSuggesting(false)
              } catch (reason) {
                // A refused save has to say so. The suggestion is still on screen, and
                // nothing else would tell the reader that it did not land.
                const text = t('epFailed') + ' ' + String(reason)
                setFeedback(text)
                setToast({ id: ++aiToken.current, text, success: false })
              } finally {
                setWrites(value => value - 1)
              }
            },
            onClose: () => setSuggesting(false)
          })
        : null}
      {detail
        ? renderDetail({
            resource: detail,
            t,
            showOriginal,
            onClose: () => setDetail(undefined),
            checked: detail.available && resourceSelected(detail, draft.enabledIds),
            disabled: !detail.available || detail.control === 'global-only',
            // A row the list draws without a switch must not grow one inside the dialog.
            ...(detail.available && detail.control !== 'global-only' && detail.unavailableReason === undefined ? { onToggle: (enabled: boolean) => patch(detail, enabled) } : {})
          })
        : null}
    </span>
  )
}
