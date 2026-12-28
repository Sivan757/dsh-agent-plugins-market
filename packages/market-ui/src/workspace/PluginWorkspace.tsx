/**
 * The plugin workspace: one page, one top tab row.
 *
 * One panel per key in `WORKSPACE_TAB_KEYS` renders inside this shell, so the
 * settings sidebar keeps a single "Agent Plugins" entry and users switch
 * surfaces with the tab row. Each tab's content scrolls inside its own region
 * (never the settings column), which removes the scrollbar show/hide jitter when
 * tabs with different content heights swap.
 * @module client/PluginWorkspace
 */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SettingsSizedDetails } from '../ui/DetailModal.js'
import { TabRail } from '../ui/TabRail.js'
import { useTabLayout, type TabLayoutMessages } from './tab-layout-store.js'
import { WORKSPACE_TAB_KEYS, visibleTabs, type TabLayoutWire, type WorkspaceTabKey } from '../../../market-contracts/src/contracts/tab-layout.js'
import { parseImportLink, parsePolicyLink, type MarketImportIntent, type PolicyLinkIntent } from '../../../market-contracts/src/index.js'
import { WORKSPACE_TAB_META } from './tab-meta.js'
import type { Translate } from '../i18n.js'
import type { ExtensionTranslate } from '../features/extension-presets/types.js'
import type { CredentialApi } from '../credentials.js'
import { MarketSection } from '../features/market/MarketSection.js'
import { McpStatusPanel } from '../features/mcp/StatusPanel.js'
import { LspStatusPanel } from '../features/lsp/LspStatusPanel.js'
import { HooksStatusPanel } from '../features/hooks/StatusPanel.js'
import { InstructionsPanel } from '../features/instructions/InstructionsPanel.js'
import { OutputStylesPanel } from '../features/output-styles/OutputStylesPanel.js'
import { UserPanelSurface } from '../ui/UserPanelSurface.js'
import css from './workspace.module.css'

/**
 * One workspace tab.
 *
 * The key set is the contract's, not a second list kept in step with it: that
 * list is what the server validates a stow request against, so it owns the
 * order and this alias only names the type. Adding a tab edits
 * `WORKSPACE_TAB_KEYS` alone; the label map and the panel switch below then
 * fail to compile until they cover the new key.
 */
export type WorkspaceTab = WorkspaceTabKey

/**
 * Display order of the tab row: the contract's own array, not a copy.
 *
 * Sharing the array is what makes one list the owner, and `resolveHiddenTabs`
 * returns its result in this order too, so the row, the stow menu and the
 * manager all read one sequence.
 */
export const TAB_ORDER: ReadonlyArray<WorkspaceTab> = WORKSPACE_TAB_KEYS

/**
 * The tabs the row renders for one active tab.
 *
 * The stowed list decides, except that the active tab always renders: a hash
 * deep link can select a stowed tab, and the panel below must always have its
 * own tab in the row. The reveal is derived from the layout and the selection,
 * never written back, so following a link cannot change what is saved.
 * The order is the layout's own: every producer builds it through
 * `resolveTabOrder`, which appends every missing key, so it is always the whole
 * row and never needs a fallback.
 * @param layout - the resolved stow list.
 * @param active - the tab the panel shows.
 * @returns the visible tabs in display order.
 */
function rowTabs(layout: TabLayoutWire, active: WorkspaceTab): WorkspaceTab[] {
  return visibleTabs(layout.order, layout, active)
}

export interface PluginWorkspaceProps {
  t: Translate
  credentials?: CredentialApi
  /** The live session the workspace describes; the instructions tab reads its chain. */
  sessionId?: string
  /** The host surface controls only outer spacing; data and actions stay shared. */
  mode?: 'settings' | 'page'
  /** Launches a DSH conversation prefilled with a creation prompt ("通过会话创建"). */
  onStartChat?: ((prompt: string) => void) | undefined
}

/** One page, one tab row per `WORKSPACE_TAB_KEYS`; state is local so switching is instant. */
export function PluginWorkspace({ t, credentials, mode = 'settings', sessionId, onStartChat }: PluginWorkspaceProps): ReactNode {
  const [active, setActive] = useState<WorkspaceTab>('market')
  const [pendingImport, setPendingImport] = useState<{ seq: number; raw: string; intent: MarketImportIntent } | undefined>(undefined)
  const [pendingPolicy, setPendingPolicy] = useState<{ seq: number; intent: PolicyLinkIntent } | undefined>(undefined)
  const importSeqRef = useRef(0)

  // Deep links: a `#/agent-plugins/<tab>` hash selects the tab, or
  // `#/agent-plugins/import?url=...` / `?dsh_import=...` opens the 1-click import modal,
  // or `#/agent-plugins/policy?url=...` / `?dsh_policy=...` opens the team policy modal.
  useEffect(() => {
    const applyLocation = (): void => {
      if (typeof window === 'undefined') return
      const { hash, search, pathname } = window.location

      if (hash.startsWith('#/agent-plugins/policy?')) {
        const parsed = parsePolicyLink(`dsh://agent-plugins/policy?${hash.slice('#/agent-plugins/policy?'.length)}`)
        setActive('market')
        if (parsed.ok) {
          setPendingPolicy({ seq: ++importSeqRef.current, intent: parsed.intent })
        }
        try {
          window.history.replaceState(null, '', pathname + search)
        } catch {
          /* Sandboxed contexts may refuse history writes; the tab still switches. */
        }
        return
      }

      if (new URLSearchParams(search).has('dsh_policy')) {
        const sp = new URLSearchParams(search)
        const params = new URLSearchParams({ url: sp.get('dsh_policy') ?? '' })
        if (sp.get('pubkey')) params.set('pubkey', sp.get('pubkey')!)
        if (sp.get('org')) params.set('org', sp.get('org')!)
        const parsed = parsePolicyLink(`dsh://agent-plugins/policy?${params.toString()}`)
        setActive('market')
        if (parsed.ok) {
          setPendingPolicy({ seq: ++importSeqRef.current, intent: parsed.intent })
        }
        try {
          sp.delete('dsh_policy')
          sp.delete('pubkey')
          sp.delete('org')
          const nextSearch = sp.size === 0 ? '' : `?${sp.toString()}`
          window.history.replaceState(null, '', pathname + nextSearch + hash)
        } catch {
          /* Ignore history write errors in sandboxed contexts. */
        }
        return
      }

      if (hash.startsWith('#/agent-plugins/import?') || hash.startsWith('#/agent-plugins/market?import=')) {
        const parsed = parseImportLink(hash)
        setActive('market')
        if (parsed.ok) {
          setPendingImport({ seq: ++importSeqRef.current, raw: hash, intent: parsed.intent })
        }
        try {
          window.history.replaceState(null, '', pathname + search)
        } catch {
          /* Sandboxed contexts may refuse history writes; the tab still switches. */
        }
        return
      }

      if (new URLSearchParams(search).has('dsh_import')) {
        const parsed = parseImportLink(search)
        setActive('market')
        if (parsed.ok) {
          setPendingImport({ seq: ++importSeqRef.current, raw: search, intent: parsed.intent })
        }
        try {
          const nextParams = new URLSearchParams(search)
          nextParams.delete('dsh_import')
          nextParams.delete('plugin')
          nextParams.delete('branch')
          nextParams.delete('kind')
          const nextSearch = nextParams.size === 0 ? '' : `?${nextParams.toString()}`
          window.history.replaceState(null, '', pathname + nextSearch + hash)
        } catch {
          /* Ignore history write errors in sandboxed contexts. */
        }
        return
      }

      const match = /^#\/agent-plugins\/(\w+)$/.exec(hash)
      if (match === null) return
      const tab = match[1] as WorkspaceTab
      if (!TAB_ORDER.includes(tab)) return
      setActive(tab)
      // Consume it so it cannot outlive the visit and reselect on a later mount.
      // `replaceState` fires no `hashchange`, so this cannot loop.
      try {
        window.history.replaceState(null, '', pathname + search)
      } catch {
        // Sandboxed contexts may refuse history writes; the tab still switches.
      }
    }
    applyLocation()
    if (typeof window === 'undefined') return
    window.addEventListener('hashchange', applyLocation)
    return () => window.removeEventListener('hashchange', applyLocation)
  }, [])

  // One metadata table names every tab, shared with the preset manager and the
  // install confirmation, so a tab never gets renamed in one place and not another.
  const labelKeys: Record<WorkspaceTab, string> = Object.fromEntries(WORKSPACE_TAB_KEYS.map(key => [key, t(WORKSPACE_TAB_META[key].label)])) as Record<WorkspaceTab, string>

  // The layout is shared with the preset manager, which opens inside this screen,
  // so both rows render from one store: a reorder or a stow in either is visible
  // in the other immediately. The store starts from the same default the server
  // answers, so the first paint is the row the workspace really has.
  const layoutMessages = useMemo<TabLayoutMessages>(
    () => ({
      load: (error: unknown) => t('tabLayoutLoadFailed', { error: messageOf(error) }),
      write: (error: unknown) => t('tabLayoutWriteFailed', { error: messageOf(error) })
    }),
    [t]
  )
  const { state: layoutState, move: applyTabMoveTo } = useTabLayout(layoutMessages)
  const layout = layoutState.layout

  const shown = rowTabs(layout, active)

  /**
   * Move one tab and persist the new order.
   *
   * Same shape as stowing: the row paints at once, the write follows, and a
   * failed write restores the confirmed order with a reason. Sorting never
   * touches the stow list, so a tab put away keeps its place for later.
   * @param from - the index of the tab being moved, in the rendered row.
   * @param to - the index it should land on, in the rendered row.
   */
  const reorder = useCallback(
    (from: number, to: number) => {
      // The row renders every tab in the stored order, so the gesture's indices are positions
      // in that same list; reading them against a filtered list would move another tab.
      const moving = layout.order[from]
      const landing = layout.order[to]
      if (moving === undefined || landing === undefined) return
      applyTabMoveTo(moving, landing)
    },
    [applyTabMoveTo, layout.order]
  )

  /**
   * Move a focused tab with the keyboard.
   *
   * The mouse gesture in the manager is one way to sort; this is the same
   * operation without a pointer, and it is what makes sorting reachable for a
   * keyboard or screen-reader user. Alt is required so a plain arrow keeps the
   * host's own tab walk.
   */
  const onKeyDown = useCallback(
    (event: { key: string; altKey: boolean; target: EventTarget | null; preventDefault: () => void }) => {
      if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
      const target = event.target as { closest?: (selector: string) => Element | null } | null
      const tab = target?.closest?.('[role="tab"]') ?? null
      if (tab === null) return
      // The host mints each tab's id from the value, so the id is the reliable
      // way back to the tab a caller moved; a data attribute is only a fallback.
      const raw = tab.getAttribute('data-value') ?? (tab.getAttribute('id') ?? '').replace('agent-plugins-tab-', '')
      const from = shown.indexOf(raw as WorkspaceTab)
      if (from < 0) return
      event.preventDefault()
      const to = from + (event.key === 'ArrowLeft' ? -1 : 1)
      if (to <= 0 || to >= shown.length) return
      reorder(from, to)
    },
    [reorder, shown]
  )

  const rowRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const node = rowRef.current
    if (node === null) return
    const listener = (event: Event): void => onKeyDown(event as unknown as Parameters<typeof onKeyDown>[0])
    node.addEventListener('keydown', listener)
    return () => node.removeEventListener('keydown', listener)
  }, [onKeyDown])

  return h(
    'div',
    { className: mode === 'page' ? `${css.workspace} ${css.pageMode}` : css.workspace, 'data-agent-plugins-workspace': true },
    // The shared tab row: the host owns the roving tab stop, the walk keys and
    // the sliding indicator; the row policy (equal columns, ellipsized labels,
    // no sideways scroll) is the same one the preset manager renders. Panels
    // stay caller-owned: every tab names one shared panel id, and the active
    // section renders inside it below. The row is built from TAB_ORDER, so the
    // stowed tabs are simply the ones it leaves out.
    // display: contents on the wrapper keeps the host's own row layout: the
    // element exists only to carry the Alt+arrow listener, and it adds no box.
    h(
      'div',
      { ref: rowRef, className: css.rowKeys },
      h(TabRail<WorkspaceTab>, {
        // The rail is the section list of this settings page, so it names the
        // page: it used to borrow the market tab's own label, which meant the
        // tablist announced "市场" while the reader was on 连接器 and its step
        // buttons read "市场 · 向后一个".
        label: t('nav'),
        // The step buttons name their direction in the reader's language: the
        // rail carries no translator of its own.
        stepPreviousLabel: t('tabStepPrevious'),
        stepNextLabel: t('tabStepNext'),
        value: active,
        // Switching tabs is local state only; the URL stays the host's.
        onChange: setActive,
        // Every tab, in the stored order: the row is a record of the workspace, and a tab
        // the user is not looking at is still a tab they can reach with one click.
        items: layout.order.map(tab => ({ value: tab, text: labelKeys[tab], id: `agent-plugins-tab-${tab}`, panelId: 'agent-plugins-panel' })),
        // Dragging moves one tab to another's position: the same write the Alt+arrow
        // gesture makes, so both paths persist one order.
        onReorder: reorder
      })
    ),
    layoutState.error === undefined ? null : h('div', { className: css.tabNotice, role: 'status' }, layoutState.error),
    // Every detail dialog these panels open inherits the fixed settings-sized
    // frame, the same chrome the preset manager's details use.
    h(
      'div',
      { className: css.tabPanel, role: 'tabpanel', id: 'agent-plugins-panel', 'aria-labelledby': `agent-plugins-tab-${active}` },
      h(
        SettingsSizedDetails,
        null,
        renderTab(
          active,
          t,
          credentials,
          mode,
          sessionId,
          onStartChat,
          pendingImport,
          () => setPendingImport(undefined),
          pendingPolicy,
          () => setPendingPolicy(undefined)
        )
      )
    )
  )
}

/**
 * Render the panel for one tab.
 *
 * The closed union ends in an exhaustiveness check rather than a default, so a
 * tab added to `WORKSPACE_TAB_KEYS` fails this file to compile until its panel
 * exists. That is the whole contract for adding a tab: the key list, the two
 * locale dictionaries, and this switch.
 * @param tab - the tab whose panel renders.
 * @param t - the translator this page renders through.
 * @param credentials - the credential API an MCP panel needs.
 * @param mode - the host surface the panel renders inside.
 * @param sessionId - the live session, which the instructions panel reads its chain for.
 * @returns the tab's panel.
 */
function renderTab(
  tab: WorkspaceTab,
  t: Translate,
  credentials: CredentialApi | undefined,
  mode: 'settings' | 'page',
  sessionId: string | undefined,
  onStartChat: ((prompt: string) => void) | undefined,
  pendingImport: { seq: number; raw: string; intent: MarketImportIntent } | undefined,
  onConsumeImport: () => void,
  pendingPolicy: { seq: number; intent: PolicyLinkIntent } | undefined,
  onConsumePolicy: () => void
): ReactNode {
  switch (tab) {
    case 'market':
      return h(MarketSection, {
        t,
        mode,
        onStartChat,
        ...(pendingImport === undefined ? {} : { pendingImport }),
        onConsumeImport,
        ...(pendingPolicy === undefined ? {} : { pendingPolicy }),
        onConsumePolicy
      })
    case 'instructions':
      return h(InstructionsPanel, { t, sessionId, onStartChat })
    case 'outputStyles':
      return h(OutputStylesPanel, { t, sessionId, onStartChat })
    case 'skills':
      return h(UserPanelSurface, { t, kind: 'skills', onStartChat })
    case 'commands':
      return h(UserPanelSurface, { t, kind: 'commands', onStartChat })
    case 'personas':
      return h(UserPanelSurface, { t, kind: 'agents', onStartChat })
    case 'mcp':
      return h(McpStatusPanel, { t, credentials, onStartChat })
    case 'lsp':
      return h(LspStatusPanel, { t, onStartChat })
    case 'hooks':
      // Both dictionaries are registered under this one namespace, so the
      // translator already answers the preset keys; the declared split is a
      // typing boundary, reconciled here as the entry point does.
      return h(HooksStatusPanel, { t: t as ExtensionTranslate, onStartChat })
    default:
      return unreachableTab(tab)
  }
}

/** Fail loud on a tab with no panel: the compiler stops this before a user sees it. */
function unreachableTab(tab: never): never {
  throw new Error('unhandled workspace tab: ' + String(tab))
}
/** The text of a thrown value, for a diagnostic that must stay a string. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
