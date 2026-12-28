/** Pure MCP status filtering: the predicate the shared renderer counts tabs through. */
import type { McpStatusEntry } from '../../api.js'
import type { Translate } from '../../i18n.js'
import type { ResourceFilter } from '../../ui/ResourceSurface.js'

export type McpProviderBucket = 'suite' | 'host' | 'user'

/** Classify an MCP entry into Plugin, Host-managed, or non-host User direct. */
export function mcpProviderBucket(entry: McpStatusEntry): McpProviderBucket {
  if (entry.kind === 'plugin') return 'suite'
  if (entry.managed === true) return 'user'
  if (entry.hostManaged === true) return 'host'
  return 'user'
}

/**
 * Provider filter cuts for MCP Connectors: All / Plugin / Host, plus User only
 * when non-host direct entries actually exist.
 */
export function mcpProviderCuts(entries: readonly McpStatusEntry[], t: Translate): ResourceFilter[] {
  const byId = new Map(entries.map(entry => [entry.id, entry]))
  const hasUser = entries.some(entry => mcpProviderBucket(entry) === 'user')
  const cuts: ResourceFilter[] = [
    {
      id: 'suite',
      label: t('mcpPlugin'),
      match: entry => {
        const row = byId.get(entry.id)
        return row !== undefined && mcpProviderBucket(row) === 'suite'
      }
    },
    {
      id: 'host',
      label: t('mcpHostTab'),
      match: entry => {
        const row = byId.get(entry.id)
        return row !== undefined && mcpProviderBucket(row) === 'host'
      }
    }
  ]
  if (hasUser) {
    cuts.push({
      id: 'user',
      label: t('panelSourceUser'),
      match: entry => {
        const row = byId.get(entry.id)
        return row !== undefined && mcpProviderBucket(row) === 'user'
      }
    })
  }
  return cuts
}

/**
 * MCP status list filter.
 *
 * `attention` is the cut a status surface exists for: the rows that need a click.
 * Which suite declared a row is a chip on the row itself, and at seven
 * connectors that distinction fits on one screen, so it earns no tab.
 */
export type McpStatusFilter = 'all' | 'attention' | 'disabled'

/** Filter tabs in display order; the renderer adds `all` itself. */
export const MCP_FILTERS: readonly McpStatusFilter[] = ['attention', 'disabled']

/** The states a reader can act on: something is wrong or missing. */
const NEEDS_ACTION: ReadonlySet<string> = new Set(['failed', 'degraded', 'needs-credentials', 'orphaned'])

/**
 * Whether one row belongs to a filter.
 *
 * The shared renderer counts each tab through this predicate, so a tab's number
 * is always the number of rows clicking it shows. A switched-off row keeps its
 * own scope, so it is reachable both through `plugin`/`direct` and through
 * `disabled`.
 *
 * @param entry - the status row.
 * @param filter - the tab in force.
 * @returns whether the row belongs to that tab.
 */
export function matchesMcpFilter(entry: McpStatusEntry, filter: McpStatusFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'disabled') return entry.state === 'disabled'
  return NEEDS_ACTION.has(entry.state)
}

/** How long the panel waits when a moving connection names no next attempt. */
export const CONNECTION_READ_FALLBACK_MS = 1_500
/** The longest wait, so a panel still notices a change made somewhere else. */
export const CONNECTION_READ_CEILING_MS = 15_000
/** Read just after the supervisor's own attempt, so the answer is the attempt's. */
export const CONNECTION_READ_LEAD_MS = 250
/** The shortest wait, so a nearly-due retry still gets read. */
export const CONNECTION_READ_FLOOR_MS = 500

/**
 * How long until the panel should read the status again by itself.
 *
 * A reconnecting row carries the supervisor's own next attempt time, so the
 * panel does not have to poll to find out: it sleeps until just after that
 * attempt. Polling every second and a half instead costs dozens of reads across
 * a minute-long backoff and still shows the old attempt number most of the time.
 *
 * @param payload - the last status read.
 * @param now - the clock, injectable for tests.
 * @returns milliseconds to wait, or undefined when nothing moves on its own.
 */
export function nextConnectionRead(payload: { entries: readonly McpStatusEntry[] }, now = Date.now()): number | undefined {
  let moving = false
  let earliest: number | undefined
  for (const entry of payload.entries) {
    if (entry.state === 'connecting' || entry.authorizationPending === true) moving = true
    const connection = entry.connection
    if (connection === undefined || (connection.phase !== 'reconnecting' && connection.phase !== 'connecting')) continue
    moving = true
    if (connection.retryAt === undefined) continue
    if (earliest === undefined || connection.retryAt < earliest) earliest = connection.retryAt
  }
  if (!moving) return undefined
  if (earliest === undefined) return CONNECTION_READ_FALLBACK_MS
  const wait = earliest - now + CONNECTION_READ_LEAD_MS
  return Math.min(CONNECTION_READ_CEILING_MS, Math.max(CONNECTION_READ_FLOOR_MS, wait))
}

/** One row of the detail dialog's tool list. */
export interface McpToolRow {
  name: string
  /** The tool registers on the next mount. */
  allowed: boolean
  /** The suite's own declaration leaves the tool out, so the user cannot open it. */
  suiteLimited: boolean
  description?: string
  /** The description translated for the panel's locale; absent means render `description`. */
  translatedDescription?: string
  /** The advertised input schema, so the row can show what the tool takes. */
  parameters?: unknown
}

/**
 * Every tool worth listing: what the server registered, plus every name the
 * suite or the user mentions.
 *
 * A denied tool leaves the live registry, so the stored lists are the only
 * thing keeping it on screen and available to switch back on. The suite's
 * allow-list and deny list both read as suite-limited; the user's own denials
 * stay selectable.
 */
export function mcpToolRows(entry: McpStatusEntry, probedToolNames?: readonly string[]): McpToolRow[] {
  const allowedNames = entry.suiteEnabledTools
  const suiteDenied = new Set(entry.suiteDisabledTools ?? [])
  const userDenied = new Set(entry.userDisabledTools ?? [])
  const probed = probedToolNames?.filter(name => name !== '' && name !== 'load_tools') ?? []
  const observedNames = entry.tools.map(tool => tool.name)
  // When a live probe returned the server's actual tool list for an on-demand mount, hide the synthetic load_tools entry.
  const baseObserved = probed.length > 0 ? observedNames.filter(name => name !== 'load_tools') : observedNames
  const names = new Set<string>([...baseObserved, ...probed, ...(allowedNames ?? []), ...suiteDenied, ...userDenied])
  const observed = new Map(entry.tools.map(tool => [tool.name, tool]))
  return [...names].sort().map(name => {
    const suiteLimited = (allowedNames !== undefined && !allowedNames.includes(name)) || suiteDenied.has(name)
    const tool = observed.get(name)
    return {
      name,
      allowed: !suiteLimited && !userDenied.has(name),
      suiteLimited,
      ...(tool?.description === undefined ? {} : { description: tool.description }),
      ...(tool?.translatedDescription === undefined ? {} : { translatedDescription: tool.translatedDescription }),
      ...(tool?.parameters === undefined ? {} : { parameters: tool.parameters })
    }
  })
}
