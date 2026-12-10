/**
 * Cross-terminology search alias matching for ResourceSurface.
 *
 * Users may search by either localized lifestyle terms (连接器, 语言引擎,
 * 钩子, 快捷指令, 专家, 扩展) or industry/legacy terms (MCP, LSP, Hooks,
 * Command, Agent, Subagent, Plugin, Suite). Matching against an entry's
 * actual surface, counts, and provenance tag keeps search intuitive without
 * cluttering visible UI labels with bilingual parentheses.
 *
 * @module client/ui/search-aliases
 */
import type { ResourceSurface } from './ResourceCard.js'

/** Minimal structural slice of a ResourceEntry needed for search matching. */
export interface SearchableResourceEntry {
  name: string
  description?: string
  keywords?: string
  tag?: string
  source?: string
  surface?: ResourceSurface
  mono?: boolean
  counts?: readonly { label: string; count: number }[]
}

const MARKET_ALIASES: readonly string[] = ['plugin', 'plugins', 'suite', 'suites', 'marketplace', 'market', '套件', '扩展', '扩展包', '扩展市场']

const SURFACE_ALIASES: Record<string, readonly string[]> = {
  market: MARKET_ALIASES,
  skills: ['skill', 'skills', '技能'],
  commands: ['command', 'commands', 'slash', 'shortcuts', '命令', '快捷指令'],
  personas: ['agent', 'agents', 'subagent', 'experts', '专家', '角色'],
  mcp: ['mcp', 'server', 'connectors', '连接器'],
  lsp: ['lsp', 'language server', 'language engine', '语言引擎', '语言服务器'],
  hooks: ['hook', 'hooks', '钩子']
}

const COUNT_LABEL_SURFACE: Record<string, keyof typeof SURFACE_ALIASES> = {
  skills: 'skills',
  技能: 'skills',
  commands: 'commands',
  shortcuts: 'commands',
  快捷指令: 'commands',
  agents: 'personas',
  experts: 'personas',
  专家: 'personas',
  mcp: 'mcp',
  connectors: 'mcp',
  连接器: 'mcp',
  lsp: 'lsp',
  'language engines': 'lsp',
  语言引擎: 'lsp',
  hooks: 'hooks',
  钩子: 'hooks'
}

const PLUGIN_TAGS = new Set(['plugin', '扩展', 'suite', '套件'])
const USER_TAGS = new Set(['user', '用户'])
const USER_ALIASES: readonly string[] = ['user', '用户']

function matchesAliasList(aliases: readonly string[], needle: string): boolean {
  if (needle.length < 2) return aliases.includes(needle)
  return aliases.some(alias => alias.startsWith(needle) || needle.includes(alias))
}

/**
 * Determine whether a ResourceEntry matches a lower-cased search needle.
 *
 * @param entry - rendered resource entry.
 * @param needle - trimmed, lower-cased search query.
 * @returns true when direct text or an applicable terminology alias matches.
 */
export function matchesResourceSearch(entry: SearchableResourceEntry, needle: string): boolean {
  if (
    entry.name.toLowerCase().includes(needle) ||
    (entry.description ?? '').toLowerCase().includes(needle) ||
    // Text the card renders elsewhere or not at all still has to be findable:
    // an endpoint, a transport, a recorded reason, a provenance tag or source.
    (entry.keywords ?? '').toLowerCase().includes(needle) ||
    (entry.tag ?? '').toLowerCase().includes(needle) ||
    (entry.source ?? '').toLowerCase().includes(needle)
  ) {
    return true
  }

  // Output styles and instructions borrow `surface: 'commands'` solely for card layout,
  // whereas real slash commands set `mono: true`.
  const ownSurface = entry.surface === 'commands' && entry.mono !== true ? undefined : entry.surface
  if (ownSurface !== undefined) {
    const surfaceAliases = SURFACE_ALIASES[ownSurface]
    if (surfaceAliases !== undefined && matchesAliasList(surfaceAliases, needle)) return true
  }

  if (entry.counts !== undefined) {
    for (const item of entry.counts) {
      if (item.count <= 0) continue
      const surfaceKey = COUNT_LABEL_SURFACE[item.label.toLowerCase()]
      const countAliases = surfaceKey === undefined ? undefined : SURFACE_ALIASES[surfaceKey]
      if (countAliases !== undefined && matchesAliasList(countAliases, needle)) return true
    }
  }

  const tagKey = entry.tag?.toLowerCase()
  if (tagKey !== undefined) {
    if (PLUGIN_TAGS.has(tagKey) && matchesAliasList(MARKET_ALIASES, needle)) return true
    if (USER_TAGS.has(tagKey) && matchesAliasList(USER_ALIASES, needle)) return true
  }

  return false
}
