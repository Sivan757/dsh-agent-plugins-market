/** Typed fetch helpers over the host's `/api/agent-plugins/*` routes. */
import { withBusyOperation } from './ui/busy-operation.js'
import { RequestFailedError, RequestTimeoutError } from './request-error.js'
import {
  MARKET_ROUTES,
  userPanelMutationRoute,
  userPanelRoute,
  userPanelTranslationRoute,
  type UserPanelEntryWire,
  type UserPanelKind
} from '../../market-contracts/src/contracts/market.js'
import {
  EXTENSION_ROUTES,
  type ExtensionHookRunInput,
  type ExtensionHookRunResult,
  type ExtensionHooksOverview,
  type ExtensionPresetCatalogPayload
} from '../../market-contracts/src/contracts/extension-presets.js'
import { documentRoute, MARKET_API_PREFIX, suiteRoute } from '../../market-contracts/src/contracts/market.js'
import type {
  McpAuthorizeResult,
  McpBackendInfo,
  MarketFieldError,
  MenuRowFaceWire,
  OverviewPayload,
  ServerConfigPayload,
  ServerPolicyRequest,
  SuiteDetail,
  SuiteDocumentText,
  SuiteOverviewCard
} from '../../market-contracts/src/contracts/market.js'
import type { McpStatusPayload } from '../../market-contracts/src/contracts/mcp-status.js'
import type { LspStatusPayload } from '../../market-contracts/src/contracts/lsp-status.js'
import type { SurfaceToggleKey, SurfaceToggles } from '../../market-contracts/src/contracts/surface-toggles.js'
import { OUTPUT_STYLE_ROUTES, type OutputStyleSaveRequest, type OutputStylesPayload } from '../../market-contracts/src/contracts/output-styles.js'
import {
  AI_DRAFT_ROUTES,
  type AiDiagnoseFace,
  type AiDiagnoseFailure,
  type AiDiagnosis,
  type AiPresetCandidate,
  type AiPresetSuggestion
} from '../../market-contracts/src/contracts/ai-draft.js'
import { resolveHiddenTabs, resolveTabOrder, type TabLayoutWire } from '../../market-contracts/src/contracts/tab-layout.js'
import { INSTRUCTION_ROUTES } from '../../market-contracts/src/contracts/instructions.js'
import type { InstructionDeleteResult, InstructionsPayload, InstructionSaveRequest } from '../../market-contracts/src/contracts/instructions.js'
import type { DocumentTranslation } from '../../market-contracts/src/contracts/translation.js'
import type { EnterprisePolicyBindInput, EnterprisePolicyOverview } from '../../market-contracts/src/contracts/policy.js'
import type { MarketCapabilities } from '../../market-contracts/src/contracts/settings.js'
import { USER_HOOKS_ROUTES, type UserHookSaveRequest } from '../../market-contracts/src/contracts/user-hooks.js'

export type {
  HookPreview,
  LspPreview,
  MarketFieldError,
  McpAuthorizeResult,
  McpServerDetail,
  OverviewPayload,
  ServerConfigPayload,
  ServerPolicyPayload,
  ServerPolicyRequest,
  ServerTimeoutPolicy,
  SourceOverview,
  SuiteDetail,
  SuiteDocumentMeta,
  SuiteDocumentText,
  SuiteOverviewCard,
  SuiteSkillMeta,
  SuiteSurfaceCounts,
  UserPanelEntryWire,
  UserPanelKind
} from '../../market-contracts/src/contracts/market.js'
export type { McpStatusEntry, McpStatusPayload, McpStatusTool } from '../../market-contracts/src/contracts/mcp-status.js'
export type { LspStatusEntry, LspStatusPayload, LspStatusState, LspLegacySeam, LspLegacySeamMigration } from '../../market-contracts/src/contracts/lsp-status.js'
export type { McpBackendInfo }
export type {
  InstructionDeleteResult,
  InstructionRow,
  InstructionsPayload,
  InstructionRowStatus,
  InstructionScope,
  InstructionSaveRequest
} from '../../market-contracts/src/contracts/instructions.js'
export type { EnterprisePolicyBindInput, EnterprisePolicyOverview } from '../../market-contracts/src/contracts/policy.js'

/** The market overview wire, under the name the client surfaces use. */
export type OverviewData = OverviewPayload
/** One suite card wire, under the name the client surfaces use. */
export type SuiteCardData = SuiteOverviewCard

/** Reads are local and settle in milliseconds; a stalled host must not hold the page. */
export const READ_TIMEOUT_MS = 15_000
/** Mutations may legitimately clone or archive for minutes; this only caps a stalled one. */
export const MUTATION_TIMEOUT_MS = 600_000

/**
 * One same-origin request that gives up waiting after `timeoutMs`.
 *
 * Aborting releases whoever is waiting — the panel, and the blocking overlay
 * with it — while the host keeps working. The next read then reports where the
 * operation actually stands, which is more useful than a spinner that never
 * ends.
 */
async function boundedRequest<T>(url: string, init: RequestInit, timeoutMs: number, consume: (response: Response) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const external = init.signal ?? undefined
  external?.throwIfAborted()
  let rejectStopped: (error: unknown) => void = () => {}
  const stopped = new Promise<never>((_resolve, reject) => {
    rejectStopped = reject
  })
  const forward = (): void => {
    controller.abort(external?.reason)
    rejectStopped(controller.signal.reason)
  }
  if (external?.aborted === true) forward()
  else external?.addEventListener('abort', forward, { once: true })
  const timer = setTimeout(() => {
    const error = new RequestTimeoutError(timeoutMs)
    rejectStopped(error)
    controller.abort(error)
  }, timeoutMs)
  try {
    const work = (async () => {
      const response = await fetch(url, { ...init, signal: controller.signal })
      if (controller.signal.aborted) {
        void response.body?.cancel().catch(() => {})
        controller.signal.throwIfAborted()
      }
      return consume(response)
    })()
    return await Promise.race([work, stopped])
  } finally {
    clearTimeout(timer)
    external?.removeEventListener('abort', forward)
  }
}

async function boundedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  return boundedRequest(url, init, timeoutMs, async response => response)
}

/**
 * One same-origin GET decoded as JSON.
 *
 * `label` names the resource in the thrown message, so a failed load reads the
 * same in every panel that shares this helper.
 */
/**
 * The error a non-2xx answer becomes.
 *
 * A host that explained itself keeps its sentence; one that did not gets the
 * typed status error, so the panel renders the same localized line every other
 * panel renders instead of an English route label.
 */
function statusError(hostReason: string | undefined, label: string, status: number): RequestFailedError {
  return hostReason === undefined || hostReason === '' ? new RequestFailedError(label, status) : new RequestFailedError(label, status, hostReason)
}

async function getJson<T>(url: string, label: string, init?: RequestInit): Promise<T> {
  return boundedRequest(url, { credentials: 'same-origin', ...init }, READ_TIMEOUT_MS, async response => {
    if (!response.ok) throw new RequestFailedError(label, response.status)
    return response.json() as Promise<T>
  })
}

/** One POST carrying the market API's `{ ok, error }` result envelope. */
async function postOkJson<T>(url: string, body: Record<string, unknown>, label: string, timeoutMs = MUTATION_TIMEOUT_MS): Promise<T & { ok?: boolean; error?: string }> {
  return boundedRequest(
    url,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    },
    timeoutMs,
    async response => {
      const payload = (await response.json()) as T & { ok?: boolean; error?: string; fields?: MarketFieldError[]; code?: string }
      if (!response.ok || payload.ok !== true) {
        // The code crosses so a caller can say the same fact in the reader's own words; the
        // message stays the fallback for a failure nobody classified.
        throw Object.assign(new Error(payload.error ?? `${label}: ${response.status}`), { fields: payload.fields, code: payload.code })
      }
      return payload
    }
  )
}

export async function fetchServerConfig(kind: 'mcp' | 'lsp', id: string): Promise<ServerConfigPayload> {
  return withBusyOperation(
    async () => {
      const url = `${MARKET_ROUTES.serverConfig}?${new URLSearchParams({ kind, id })}`
      const response = await boundedFetch(url, { credentials: 'same-origin' }, READ_TIMEOUT_MS)
      const body = (await response.json()) as ServerConfigPayload & { error?: string }
      if (!response.ok) throw statusError(body.error, 'server configuration', response.status)
      return body
    },
    { blocking: false }
  )
}

export async function saveServerConfig(kind: 'mcp' | 'lsp', id: string, config: Record<string, unknown>, policy?: ServerPolicyRequest): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('server-config/save', { kind, id, config, ...(policy === undefined ? {} : { policy }) })
  })
}

/** Load providers, models, or exact-model reasoning options from DSH's live LLM service. */
export async function fetchModelCatalog(
  provider?: string,
  signal?: AbortSignal,
  model?: string
): Promise<import('../../market-contracts/src/contracts/market.js').ModelCatalogPayload> {
  const params = new URLSearchParams()
  if (provider !== undefined) params.set('provider', provider)
  if (model !== undefined) params.set('model', model)
  const query = params.size === 0 ? '' : `?${params}`
  return getJson(`${MARKET_ROUTES.modelCatalog}${query}`, 'DSH model directory failed', { signal })
}

export async function fetchOverview(): Promise<OverviewData> {
  return withBusyOperation(() => getJson<OverviewData>(MARKET_ROUTES.overview, 'overview failed'), { blocking: false })
}

/**
 * The localized face of every `/` menu row this plugin owns.
 *
 * Read on menu mount and on a locale change only. Translation stays lazy on the
 * host: this route reports what the panels already translated and queues
 * nothing, so an uncached row simply arrives without a face.
 */
export async function fetchMenuRowFaces(): Promise<MenuRowFaceWire[]> {
  return getJson<MenuRowFaceWire[]>(MARKET_ROUTES.menuRowFaces, 'menu row faces failed')
}

function sessionRoute(route: string, sessionId?: string): string {
  return sessionId ? route + (route.includes('?') ? '&' : '?') + new URLSearchParams({ sessionId }).toString() : route
}

export async function fetchSuiteDetail(sourceId: string, suiteId: string, sessionId?: string): Promise<SuiteDetail> {
  return withBusyOperation(() => getJson<SuiteDetail>(sessionRoute(suiteRoute(sourceId, suiteId), sessionId), 'suite detail failed'), { blocking: false })
}

export async function fetchMcpStatus(sessionId?: string): Promise<McpStatusPayload> {
  return withBusyOperation(() => getJson<McpStatusPayload>(sessionRoute(MARKET_ROUTES.mcpStatus, sessionId), 'MCP status failed'), { blocking: false })
}

/** Sessionless directory of saved extension presets for the agent-role editor. */
export async function fetchExtensionPresetCatalog(signal?: AbortSignal): Promise<ExtensionPresetCatalogPayload> {
  return getJson<ExtensionPresetCatalogPayload>(EXTENSION_ROUTES.presetCatalog, 'extension preset catalog failed', { ...(signal === undefined ? {} : { signal }) })
}

/** The settings Hooks tab: the configured hook declarations, sessionless. */
export async function fetchHooksOverview(): Promise<ExtensionHooksOverview> {
  return withBusyOperation(() => getJson<ExtensionHooksOverview>(EXTENSION_ROUTES.hooksOverview, 'hooks overview failed'), { blocking: false })
}

/**
 * Dry-run one declared hook. The server resolves the command from the catalog
 * and runs it in the home directory, so the body carries identity only. A run
 * that fails reports its reason in the result instead of rejecting.
 */
export async function runExtensionHook(input: ExtensionHookRunInput): Promise<ExtensionHookRunResult> {
  return boundedRequest(
    EXTENSION_ROUTES.hookRun,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input)
    },
    MUTATION_TIMEOUT_MS,
    async response => {
      const text = await response.text()
      if (!response.ok) {
        let message = 'hook run failed: ' + response.status
        try {
          const payload = JSON.parse(text) as { error?: unknown }
          if (typeof payload.error === 'string' && payload.error !== '') message = payload.error
        } catch {
          /* A non-JSON error body keeps the status as the message. */
        }
        throw new Error(message)
      }
      return JSON.parse(text) as ExtensionHookRunResult
    }
  )
}

export async function fetchLspStatus(background = false, sessionId?: string): Promise<LspStatusPayload> {
  const load = (): Promise<LspStatusPayload> => getJson<LspStatusPayload>(sessionRoute(MARKET_ROUTES.lspStatus, sessionId), 'LSP status failed')
  return background ? load() : withBusyOperation(load, { blocking: false })
}

/**
 * Rebuild every live language-server mount: the manual LSP recovery path.
 *
 * The host reports a dead language-server process only on the next request, so
 * a row can read mounted after its process exited. A restart tears the mount
 * down and re-mounts it, which is the one action that replaces the provider
 * before the next request discovers it is gone.
 */
export async function restartLspServers(id?: string): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('lsp-restart', id === undefined ? {} : { id })
  })
}

/** Add one direct LSP server to the user's table. */
export async function addLspServer(name: string, config: Record<string, unknown>): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('lsp-servers/add', { name, config })
  })
}

/**
 * Remove a profile's hand-written LSP layer — the `cordis.patch.yml` rows an
 * older release told users to add, which now claim the seam this plugin owns.
 */
export async function migrateLspSeam(profile: string): Promise<import('../../market-contracts/src/contracts/lsp-status.js').LspLegacySeamMigration> {
  return withBusyOperation(async () => {
    const payload = await postAction('lsp-servers/migrate-seam', { profile })
    return payload.migration as import('../../market-contracts/src/contracts/lsp-status.js').LspLegacySeamMigration
  })
}

/**
 * One suite document's authored text, whole.
 *
 * This is the market detail page's only document read: a skill, a command, and
 * an agent row all call it when a reader opens the row, so no row renders a
 * body the detail payload shipped (and none can be cut to fit one).
 * @param sourceId - the source the suite belongs to.
 * @param suiteId - the suite's id inside that source.
 * @param kind - which document surface the name belongs to.
 * @param name - the document's name inside that surface.
 * @returns the document's text exactly as authored.
 */
export async function fetchSuiteDocument(sourceId: string, suiteId: string, kind: UserPanelKind, name: string, sessionId?: string): Promise<SuiteDocumentText> {
  return withBusyOperation(() => getJson<SuiteDocumentText>(sessionRoute(documentRoute(sourceId, suiteId, kind, name), sessionId), 'document content failed'), { blocking: false })
}

/**
 * Translate one suite document, chunk by chunk.
 *
 * The call names the suite and the document and nothing else. The server
 * re-reads that file from the suite's own checkout, so a page cannot spend the
 * operator's translation quota on text of its own — and a document that changed
 * since the detail payload was built is translated as it stands on disk, not as
 * the payload remembers it.
 * @param sourceId - the source the suite belongs to.
 * @param suiteId - the suite's id inside that source.
 * @param kind - which document surface the name belongs to.
 * @param name - the document's name inside that surface.
 * @returns the body in the target language, and how many chunks are still in flight.
 */
export async function fetchSuiteDocumentTranslation(
  sourceId: string,
  suiteId: string,
  kind: UserPanelKind,
  name: string,
  sessionId?: string,
  retry = false
): Promise<DocumentTranslation> {
  return withBusyOperation(
    async () => {
      // The session rides the query on every read, POST included: the route validates it
      // with the same reader the GET routes use, never from the body.
      const body = await postOkJson<{ text?: string; bilingualText?: string; pending?: number; failed?: number }>(
        sessionRoute(MARKET_ROUTES.suiteDocumentTranslation, sessionId),
        { sourceId, suiteId, kind, name, ...(retry ? { retry: true } : {}) },
        'document translation failed',
        READ_TIMEOUT_MS
      )
      return {
        text: body.text ?? '',
        pending: body.pending ?? 0,
        ...(typeof body.failed === 'number' ? { failed: body.failed } : {}),
        ...(typeof body.bilingualText === 'string' ? { bilingualText: body.bilingualText } : {})
      }
    },
    { blocking: false }
  )
}

/** Restart one named server in host `mcpManager` or rebuild its plugin mount. */
export async function restartMcpServer(serverName: string): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('mcp-restart', { serverName })
  })
}

/** Probe one named server via host `mcpManager` without disturbing its live instance. */
export async function probeMcpServer(serverName: string): Promise<Record<string, unknown>> {
  return withBusyOperation(async () => {
    const response = await postAction('mcp-probe', { serverName })
    return (response['result'] ?? response) as Record<string, unknown>
  })
}

/** Override prompt tool-loading mode (`eager` or `on-demand`) for a plugin MCP server. */
export async function setMcpServerToolLoading(suiteId: string, serverKey: string, toolLoading: 'eager' | 'on-demand'): Promise<void> {
  const separator = suiteId.indexOf('/')
  const sourceId = separator === -1 ? suiteId : suiteId.slice(0, separator)
  const rawSuiteId = separator === -1 ? suiteId : suiteId.slice(separator + 1)
  return withBusyOperation(async () => {
    await postAction('set-mcp-override', { sourceId, suiteId: rawSuiteId, serverKey, override: { toolLoading } })
  })
}

/** Trigger explicit host OAuth authorization (or sign-out + re-authorize) for one MCP server. */
export async function reauthorizeMcpServer(serverName: string): Promise<McpAuthorizeResult> {
  return withBusyOperation(async () => {
    return await postAction('mcp-reauthorize', { serverName })
  })
}

/**
 * Enable or disable one declared MCP server.
 *
 * @param suiteId - the source-qualified suite id the status row carries.
 * @param serverKey - the server key inside that suite's declaration.
 * @param enabled - the state the user asked for.
 */
export async function setMcpServerEnabled(suiteId: string, serverKey: string, enabled: boolean): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('set-mcp-server-enabled', { suiteId, serverKey, enabled })
  })
}

/**
 * Allow or deny one tool of a declared MCP server.
 *
 * @param suiteId - the source-qualified suite id the status row carries.
 * @param serverKey - the server key inside that suite's declaration.
 * @param tool - the tool's raw name inside the server's namespace.
 * @param enabled - whether the tool is allowed.
 */
export async function setMcpServerTool(suiteId: string, serverKey: string, tool: string, enabled: boolean): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('set-mcp-server-tool', { suiteId, serverKey, tool, enabled })
  })
}

/** Enable or disable one declared language server by its status-row id. */
export async function setLspServerEnabled(id: string, enabled: boolean): Promise<void> {
  return withBusyOperation(async () => {
    await postAction('lsp-servers/enabled', { id, enabled })
  })
}

export async function fetchMcpBackend(): Promise<McpBackendInfo> {
  return getJson<McpBackendInfo>(MARKET_ROUTES.mcpBackend, 'mcp backend failed')
}

export async function fetchCapabilities(): Promise<MarketCapabilities> {
  return getJson<MarketCapabilities>(MARKET_ROUTES.capabilities, 'capabilities failed')
}

export async function postAction(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  return withBusyOperation(() => postOkJson<Record<string, unknown>>(`${MARKET_API_PREFIX}${path}`, body, 'request failed'))
}

/* ---- User panel CRUD (skills / commands / agent personas) -------------- */

/** One user panel entry, client-facing alias of the wire shape. */
export type UserPanelEntry = UserPanelEntryWire

/** List one panel's entries. */
export async function fetchUserPanel(kind: UserPanelKind): Promise<UserPanelEntry[]> {
  return (await readUserPanel(kind)).entries
}

/**
 * One panel read with its translation count.
 *
 * The count is what lets a panel re-read until the translated text lands; the
 * entries-only view above is for callers that just need the rows.
 * @param kind - which panel to read.
 * @param force - ask for a genuine re-read instead of the host's row cache.
 * The Refresh button sets it; the translation poll does not, because the poll
 * runs every 1.5 s and the cache is what keeps that poll cheap.
 * @returns the entries and how many description fields are still in flight.
 */
export async function readUserPanel(kind: UserPanelKind, force = false): Promise<{ entries: UserPanelEntry[]; translationPending: number }> {
  return withBusyOperation(
    async () => {
      const route = force ? `${userPanelRoute(kind)}?refresh=1` : userPanelRoute(kind)
      const body = await getJson<{ entries?: UserPanelEntry[]; translationPending?: number }>(route, 'user panel failed')
      return { entries: body.entries ?? [], translationPending: body.translationPending ?? 0 }
    },
    { blocking: false }
  )
}

/** One entry with the document the list read omits. */
export interface UserPanelEntryDetail extends UserPanelEntry {
  rawText: string
}

/**
 * Read one panel entry, document included.
 *
 * The list route drops every entry's document, so a surface that shows or
 * rewrites one — the detail dialog, the editor seed, the enable switch's
 * frontmatter rewrite — fetches exactly the entry it opened.
 * @param kind - which panel the entry belongs to.
 * @param name - the entry's id (suite-owned entries) or its name (user entries).
 * @returns the entry; rejects when it no longer exists.
 */
export async function fetchUserPanelEntry(kind: UserPanelKind, name: string, sessionId?: string): Promise<UserPanelEntryDetail> {
  return withBusyOperation(
    async () => {
      const body = await getJson<{ entry?: UserPanelEntry }>(sessionRoute(`${userPanelRoute(kind)}/entry?${new URLSearchParams({ name })}`, sessionId), 'user panel entry failed')
      const entry = body.entry
      if (entry?.rawText === undefined) throw new Error('user panel entry carried no document')
      return { ...entry, rawText: entry.rawText }
    },
    { blocking: false }
  )
}

/**
 * Translate one panel entry's document, chunk by chunk.
 *
 * The call names the entry and nothing else. The server re-reads that entry's
 * file, so a page cannot spend the operator's translation quota on text of its
 * own — and a document that changed since it was rendered is translated as it
 * stands, not as the page remembers it.
 * @param kind - which panel the entry belongs to.
 * @param name - the entry's id (suite-owned entries) or its name (user entries).
 * @returns the body in the target language, and how many chunks are still in flight.
 */
export async function fetchDocumentTranslation(kind: UserPanelKind, name: string, sessionId?: string, retry = false): Promise<DocumentTranslation> {
  return withBusyOperation(
    async () => {
      const body = await postOkJson<{ text?: string; bilingualText?: string; pending?: number; failed?: number }>(
        sessionRoute(userPanelTranslationRoute(kind), sessionId),
        { name, ...(retry ? { retry: true } : {}) },
        'document translation failed',
        READ_TIMEOUT_MS
      )
      return {
        text: body.text ?? '',
        pending: body.pending ?? 0,
        ...(typeof body.failed === 'number' ? { failed: body.failed } : {}),
        ...(typeof body.bilingualText === 'string' ? { bilingualText: body.bilingualText } : {})
      }
    },
    { blocking: false }
  )
}

/** Create one panel entry. */
export async function createUserPanelEntry(kind: UserPanelKind, name: string, text: string): Promise<UserPanelEntry> {
  return withBusyOperation(async () => {
    const response = await boundedFetch(
      userPanelMutationRoute(kind, 'create'),
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, text })
      },
      MUTATION_TIMEOUT_MS
    )
    const payload = (await response.json()) as { ok?: boolean; error?: string; entry?: UserPanelEntry }
    if (!response.ok || payload.ok !== true || payload.entry === undefined) throw statusError(payload.error, 'create', response.status)
    return payload.entry
  })
}

/** Replace one panel entry's file content. */
export async function updateUserPanelEntry(kind: UserPanelKind, name: string, text: string): Promise<void> {
  return withBusyOperation(async () => {
    await postOkJson(userPanelMutationRoute(kind, 'update', name), { text }, 'save failed')
  })
}

/** Delete one panel entry. */
export async function deleteUserPanelEntry(kind: UserPanelKind, name: string): Promise<void> {
  return withBusyOperation(async () => {
    await postOkJson(userPanelMutationRoute(kind, 'delete'), { name }, 'delete failed')
  })
}

/** Read this workspace's six surface switches. */
/**
 * Drop every cached translation.
 *
 * Translation is lazy, so nothing is queued here: the next overview read is
 * what repopulates the cache.
 */
export async function clearTranslations(): Promise<void> {
  await postAction(MARKET_ROUTES.clearTranslations, {})
}

export async function loadSurfaceToggles(): Promise<SurfaceToggles> {
  const response = await boundedFetch(MARKET_ROUTES.surfaceToggles, { credentials: 'same-origin' }, READ_TIMEOUT_MS)
  return (await response.json()) as SurfaceToggles
}

/** Flip one surface switch and return the full toggle state. */
export async function setSurfaceToggle(key: SurfaceToggleKey, enabled: boolean): Promise<SurfaceToggles> {
  const payload = await postAction('surface-toggles/set', { key, enabled })
  return payload.toggles as SurfaceToggles
}
/* ---- Workspace tab stowing ---- */

/** Read this workspace's tab row: which tabs are stowed, and in what order. */
export async function loadTabLayout(): Promise<TabLayoutWire> {
  const layout = await getJson<TabLayoutWire>(MARKET_ROUTES.tabLayout, 'tab layout failed')
  return { hidden: resolveHiddenTabs(layout.hidden), order: resolveTabOrder(layout.order) }
}

/** Replace this workspace's stowed tabs and resolve with the committed layout. */
export async function saveTabLayout(hidden: readonly string[]): Promise<TabLayoutWire> {
  const payload = await postOkJson<{ hidden?: unknown; order?: unknown }>(MARKET_ROUTES.setTabLayout, { hidden: [...hidden] }, 'tab layout failed')
  return { hidden: resolveHiddenTabs(payload.hidden), order: resolveTabOrder(payload.order) }
}

/** Replace this workspace's row order and resolve with the committed layout. */
export async function saveTabOrder(order: readonly string[]): Promise<TabLayoutWire> {
  const payload = await postOkJson<{ hidden?: unknown; order?: unknown }>(MARKET_ROUTES.setTabOrder, { order: [...order] }, 'tab order failed')
  return { hidden: resolveHiddenTabs(payload.hidden), order: resolveTabOrder(payload.order) }
}

/* ---- Workspace instructions (AGENTS.md chain) ---- */

/**
 * Read the workspace instruction chain for one workspace.
 *
 * @param sessionId - the live session whose workspace to describe; omitted
 * means the host process working directory.
 * @returns the chain, the rendered baseline and the byte budget it ran under.
 */
export async function fetchInstructions(sessionId?: string): Promise<InstructionsPayload> {
  return withBusyOperation(
    async () => {
      const response = await boundedFetch(sessionRoute(INSTRUCTION_ROUTES.read, sessionId), { credentials: 'same-origin' }, READ_TIMEOUT_MS)
      const payload = (await response.json()) as InstructionsPayload & { error?: string }
      if (!response.ok) throw statusError(payload.error, 'instructions', response.status)
      return payload
    },
    { blocking: false }
  )
}

/* ---- Workspace instructions (AGENTS.md chain) ---- */

/**
 * Create or replace one instruction candidate.
 *
 * The body names a candidate, never a path: the server resolves it against the
 * same chain the read returned.
 * @param request - the scope, directory, candidate name and new text.
 * @param sessionId - the live session whose workspace to write in.
 */
export async function saveInstructionFile(request: InstructionSaveRequest, sessionId?: string): Promise<void> {
  await postOkJson(sessionRoute(INSTRUCTION_ROUTES.save, sessionId), { ...request }, 'save failed')
}

/* ---- Workspace instructions (AGENTS.md chain) ---- */

/**
 * Remove one instruction candidate.
 *
 * @param request - the scope, directory and candidate name to remove.
 * @param sessionId - the live session whose workspace to write in.
 * @returns the other chain entries that resolve to the same file.
 */
export async function deleteInstructionFile(request: Omit<InstructionSaveRequest, 'text'>, sessionId?: string): Promise<InstructionDeleteResult> {
  const payload = await postOkJson<{ aliases?: unknown[]; targetIsLink?: boolean }>(sessionRoute(INSTRUCTION_ROUTES.remove, sessionId), { ...request }, 'delete failed')
  const aliases = Array.isArray(payload.aliases) ? payload.aliases.map(value => String(value)) : []
  return { aliases, targetIsLink: payload.targetIsLink === true }
}
/* ---- Output styles (the selected style's prompt section) ---- */

/**
 * Read every output style, the selection, and the exact text the prompt gets.
 *
 * @param sessionId - the live session whose workspace to describe; omitted
 * means the host process working directory.
 * @returns the styles, the selection and the injected section text.
 */
export async function fetchOutputStyles(sessionId?: string): Promise<OutputStylesPayload> {
  return withBusyOperation(
    async () => {
      const response = await boundedFetch(sessionRoute(OUTPUT_STYLE_ROUTES.read, sessionId), { credentials: 'same-origin' }, READ_TIMEOUT_MS)
      const payload = (await response.json()) as OutputStylesPayload & { error?: string }
      if (!response.ok) throw statusError(payload.error, 'output styles', response.status)
      return payload
    },
    { blocking: false }
  )
}

/**
 * Select one style for this workspace.
 *
 * @param styleId - the style's stable id from the read.
 * @param sessionId - the live session whose workspace to change.
 * @returns the committed read, so the page renders the server's answer.
 */
export async function selectOutputStyle(styleId: string, sessionId?: string): Promise<OutputStylesPayload> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<OutputStylesPayload>(sessionRoute(OUTPUT_STYLE_ROUTES.select, sessionId), { styleId }, 'select failed')
    return {
      styles: payload.styles,
      selected: payload.selected,
      workspace: payload.workspace,
      injected: payload.injected
    }
  })
}

/**
 * Capture one suite style's text through its own SessionStart hook.
 *
 * The capture runs the suite's program once. The page calls this only when a
 * person asks for it, and the captured text is what the prompt receives after.
 * @param suiteKey - the suite address, `sourceId/suiteId`.
 * @param sessionId - the live session whose workspace records the capture.
 * @returns the captured text and the fingerprint it is bound to.
 */
/**
 * Create or replace one user-authored output style.
 *
 * The body names the style's own fields and never a path.
 * @param request - the name, description and body.
 * @param sessionId - the live session whose workspace read answers the change.
 * @returns the committed read.
 */
export async function saveUserOutputStyle(request: OutputStyleSaveRequest, sessionId?: string): Promise<OutputStylesPayload> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<OutputStylesPayload>(sessionRoute(OUTPUT_STYLE_ROUTES.saveUser, sessionId), { ...request }, 'save failed')
    return payload
  })
}

/**
 * Remove one user-authored output style.
 *
 * @param name - the style's file stem.
 * @param sessionId - the live session whose workspace read answers the change.
 * @returns the committed read.
 */
export async function deleteUserOutputStyle(name: string, sessionId?: string): Promise<OutputStylesPayload> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<OutputStylesPayload>(sessionRoute(OUTPUT_STYLE_ROUTES.deleteUser, sessionId), { name }, 'delete failed')
    return payload
  })
}

/* ---- AI drafting ------------------------------------------------------- */

/**
 * Ask the deployment's model to suggest a preset selection from the rows the manager shows.
 *
 * The manager sends its own rows because the suggestion may only name rows that exist: the
 * server checks every id it answers against this list, so a hallucinated id cannot become a
 * preset entry.
 *
 * @param input.intent - what the preset should be for, in the person's own words.
 * @param input.candidates - the rows the manager can put in a preset.
 * @param input.locale - the language the name and the reason should be written in.
 * @returns the suggestion, already filtered to the rows on offer.
 */
export async function requestAiPreset(input: {
  intent: string
  /** Absent with `purpose: 'install'`: the server reads its own catalogue instead. */
  candidates?: readonly AiPresetCandidate[]
  locale: 'zh' | 'en'
  /** `install` asks which catalogue suites to add; absent asks what to switch on. */
  purpose?: 'preset' | 'install'
}): Promise<AiPresetSuggestion> {
  return withBusyOperation(() =>
    postOkJson<AiPresetSuggestion>(
      `${AI_DRAFT_ROUTES.suggestPreset}`,
      {
        intent: input.intent,
        locale: input.locale,
        ...(input.candidates === undefined ? {} : { candidates: [...input.candidates] }),
        ...(input.purpose === undefined ? {} : { purpose: input.purpose })
      },
      'suggestion failed'
    )
  )
}

/**
 * Ask the deployment's model to explain one service failure and name the next step.
 *
 * Only the facts the panel already shows the reader cross the wire: the state word, the code,
 * the reason and the attributed causes. Endpoints and commands stay here, because an endpoint
 * can carry a credential and an explanation is not worth leaking one.
 *
 * @param input.face - the service family that failed.
 * @param input.failure - the facts to explain.
 * @param input.locale - the language the explanation should be written in.
 * @returns the explanation and the route that produced it.
 */
export async function requestAiDiagnosis(input: { face: AiDiagnoseFace; failure: AiDiagnoseFailure; locale: 'zh' | 'en' }): Promise<AiDiagnosis> {
  return withBusyOperation(() => postOkJson<AiDiagnosis>(AI_DRAFT_ROUTES.diagnose, { face: input.face, failure: { ...input.failure }, locale: input.locale }, 'explanation failed'))
}

/* ---- User hooks --------------------------------------------------------- */

/**
 * Append one entry to the reader's own hook document.
 *
 * The append merges into whatever shape the file already has and never rewrites the rest, so a
 * hand-written document survives this call untouched but for the one new entry.
 * @param entry - the event, the command, and an optional matcher.
 * @returns the file the entry landed in.
 */
export async function saveUserHook(entry: UserHookSaveRequest): Promise<{ file: string }> {
  return withBusyOperation(() =>
    postOkJson<{ file: string }>(
      USER_HOOKS_ROUTES.save,
      { event: entry.event, command: entry.command, ...(entry.matcher === undefined ? {} : { matcher: entry.matcher }) },
      'hook save failed'
    )
  )
}

/* ---- Enterprise team policy -------------------------------------------- */

/** Read the current effective enterprise policy overview. */
export async function fetchPolicyStatus(): Promise<EnterprisePolicyOverview> {
  return withBusyOperation(() => getJson<EnterprisePolicyOverview>(MARKET_ROUTES.policyStatus, 'policy status failed'), { blocking: false })
}

/** Bind a user policy subscription (URL, file path, or inline policy) and sync. */
export async function bindPolicy(input: EnterprisePolicyBindInput): Promise<EnterprisePolicyOverview> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<{ policy: EnterprisePolicyOverview }>(MARKET_ROUTES.policyBind, { ...input }, 'policy bind failed')
    return payload.policy
  })
}

/** Unbind the user policy subscription (rejected when OS-managed). */
export async function unbindPolicy(): Promise<EnterprisePolicyOverview> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<{ policy: EnterprisePolicyOverview }>(MARKET_ROUTES.policyUnbind, {}, 'policy unbind failed')
    return payload.policy
  })
}

/** Force an immediate enterprise policy sync and catalog reconciliation. */
export async function syncPolicy(): Promise<EnterprisePolicyOverview> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<{ policy: EnterprisePolicyOverview }>(MARKET_ROUTES.policySync, {}, 'policy sync failed')
    return payload.policy
  })
}

/** Approve a pending high-risk enterprise policy change by its fingerprint. */
export async function approvePolicy(fingerprint: string): Promise<EnterprisePolicyOverview> {
  return withBusyOperation(async () => {
    const payload = await postOkJson<{ policy: EnterprisePolicyOverview }>(MARKET_ROUTES.policyApprove, { fingerprint }, 'policy approve failed')
    return payload.policy
  })
}

/**
 * Fetch the embedded Online Market HTML through the host process so Electron
 * desktop (`file://`) and proxied environments bypass third-party `frame-ancestors`
 * CSP restrictions cleanly.
 */
export async function fetchOnlineMarketHtml(lang: 'zh' | 'en' | 'ja', refresh = false): Promise<string> {
  const url = `${MARKET_ROUTES.onlineMarket}?${new URLSearchParams({ lang, ...(refresh ? { refresh: '1' } : {}) })}`
  const response = await boundedFetch(url, { credentials: 'same-origin' }, 20_000)
  const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; html?: string; error?: string }
  if (!response.ok || payload.ok !== true || typeof payload.html !== 'string') {
    throw statusError(payload.error, 'online market fetch failed', response.status)
  }
  return payload.html
}
