/**
 * Conversational AI management tool (`agent_plugins_manage`) for searching plugins,
 * inspecting suites/sources/presets/inventory, managing sources and plugins, and
 * CRUD + session selection for workspace extension presets.
 */
import { homedir } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { SkillRegistration, SkillRegistry } from '@deepseek-ai/dsh-skill'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'
import {
  parseExtensionIds,
  parseExtensionName,
  stripConfigurationParentIds,
  type ExtensionPresetInput,
  type ExtensionPresetLibrary,
  type ExtensionResource
} from '../../../../market-contracts/src/contracts/extension-presets.js'
import type { OverviewPayload, SuiteDetail, SuiteOverviewCard } from '../../../../market-contracts/src/contracts/market.js'
import type { SourceRef } from '../../../../market-contracts/src/model/types.js'
import type { SourceInput } from '../../../../market-contracts/src/ports/ports.js'
import { redactErrorMessage, redactFilePaths, redactMcpConfig, redactUrl } from '../../../../market-contracts/src/redaction.js'
import { skillEntryRejection } from '../../../../market-catalog/src/index.js'
import { parseAgentRole } from '../../application/agent-roles.js'
import { parseFrontmatterRecord, serializeFrontmatter, USER_ENTRY_NAME, USER_ENTRY_PATH } from '../../application/panels/user-store.js'
import { isUserSkillEntryName } from '../panels/user-panels.js'
import { optionalService } from '../core/context.js'
import { toolsServiceOf } from './tool-registry-observer.js'

export const AGENT_PLUGINS_MANAGE_TOOL_NAME = 'agent_plugins_manage'
export const AGENT_PLUGINS_SKILL_NAME = 'agent-plugins'

const MAX_SEARCH_RESULTS = 25
const MAX_RESOURCE_NAME_LENGTH = 64
const MAX_NESTED_PATH_LENGTH = 128
const OUTPUT_STYLE_NAME = /^[a-z0-9][a-z0-9._-]*$/
const SHA256_HEX = /^[a-f0-9]{64}$/i
const CAPABILITY_KEYS = ['skills', 'commands', 'agents', 'mcp', 'lsp', 'hooks'] as const

type CapabilityKey = (typeof CAPABILITY_KEYS)[number]
export type MarkdownResourceKind = 'skills' | 'agents' | 'commands' | 'output_styles'

/** JSON-serializable tool payload type. */
export type MarketJson = null | boolean | number | string | MarketJson[] | { [key: string]: MarketJson }
/** Standard tool output envelope. */
export type MarketToolOutput = { ok: boolean; action: string } & { [key: string]: MarketJson }

/** Host ports required by the conversational `agent_plugins_manage` tool. */
export interface MarketAssistantPorts {
  /** Shared Agent layout root (`~/.agents`), kept for host layout alignment. */
  agentsRoot?: string
  /** Fallback workspace path when neither `args.workspace` nor `exec.agent` supplies one. */
  defaultWorkspace?: string
  overview(): Promise<OverviewPayload>
  addSource(input: SourceInput): Promise<SourceRef>
  refreshSource(sourceId?: string): Promise<void>
  install(sourceId: string, pluginId: string): Promise<void>
  setEnabled(sourceId: string, pluginId: string, enabled: boolean): Promise<void>
  listPresets(workspace: string): Promise<ExtensionPresetLibrary>
  savePreset(workspace: string, input: ExtensionPresetInput): Promise<ExtensionPresetLibrary>

  // Extended inspection, source, plugin, and preset operations.
  suiteDetail?(sourceId: string, suiteId: string, projectCwd?: string): Promise<SuiteDetail>
  unmanagedSources?(): Promise<Array<{ id: string; url?: string }>>
  inventory?(workspace: string): Promise<ExtensionResource[]>
  removeSource?(sourceId: string, deleteCheckout?: boolean): Promise<void>
  uninstall?(sourceId: string, pluginId: string): Promise<void>
  updatePreset?(workspace: string, expectedRevision: number, id: string, input: ExtensionPresetInput): Promise<ExtensionPresetLibrary>
  deletePreset?(workspace: string, expectedRevision: number, id: string): Promise<ExtensionPresetLibrary>
  setDefaultPreset?(workspace: string, expectedRevision: number, id: string | null): Promise<ExtensionPresetLibrary>
  selectSessionPreset?(input: { sessionId: string; presetId: string | null; expectedRevision?: number }): Promise<void>
}

interface AliasRule {
  capability?: CapabilityKey
  terms: readonly string[]
}

const ALIAS_RULES: readonly AliasRule[] = [
  { capability: 'mcp', terms: ['mcp', '连接器', 'connector', 'connectors', 'server'] },
  { capability: 'lsp', terms: ['lsp', '语言引擎', '语言服务器', 'language-server', 'language-engine'] },
  { capability: 'hooks', terms: ['hooks', 'hook', '钩子'] },
  { capability: 'commands', terms: ['command', 'commands', '快捷指令', '命令', 'slash'] },
  { capability: 'agents', terms: ['agent', 'agents', 'subagent', '专家', '角色'] },
  { capability: 'skills', terms: ['skill', 'skills', '技能'] },
  { terms: ['plugin', 'plugins', '扩展', '扩展包', '套件', 'suite'] }
]

const SearchArgsSchema = z.object({
  action: z.literal('search'),
  query: z.string().optional(),
  capability: z.enum(CAPABILITY_KEYS).optional(),
  installedOnly: z.boolean().optional(),
  includeUnmanagedSources: z.boolean().optional()
})

const InspectArgsSchema = z.object({
  action: z.literal('inspect'),
  target: z.enum(['suite', 'sources', 'presets', 'inventory']),
  sourceId: z.string().optional(),
  suiteId: z.string().optional(),
  pluginId: z.string().optional(),
  workspace: z.string().optional()
})

const SourceArgsSchema = z.object({
  action: z.literal('source'),
  subAction: z.enum(['add', 'remove', 'refresh']),
  id: z.string().optional(),
  sourceId: z.string().optional(),
  url: z.string().optional(),
  sourceUrl: z.string().optional(),
  branch: z.string().optional(),
  kind: z.enum(['git', 'archive', 'local']).optional(),
  sha256: z.string().optional(),
  local: z.boolean().optional(),
  deleteCheckout: z.boolean().optional(),
  confirm: z.boolean().optional()
})

const PluginArgsSchema = z.object({
  action: z.literal('plugin'),
  subAction: z.enum(['install', 'uninstall', 'enable', 'disable']),
  sourceUrl: z.string().optional(),
  sourceId: z.string().optional(),
  suiteId: z.string().optional(),
  pluginId: z.string().optional(),
  confirm: z.boolean().optional()
})

const PresetArgsSchema = z.object({
  action: z.literal('preset'),
  subAction: z.enum(['create', 'update', 'delete', 'set_default', 'select_session']),
  workspace: z.string().optional(),
  id: z.string().nullable().optional(),
  name: z.string().optional(),
  enabledIds: z.array(z.string()).optional(),
  expectedRevision: z.number().int().nonnegative().optional(),
  sessionId: z.string().optional(),
  confirm: z.boolean().optional()
})

const AgentPluginsManageArgsSchema = z.discriminatedUnion('action', [SearchArgsSchema, InspectArgsSchema, SourceArgsSchema, PluginArgsSchema, PresetArgsSchema])

/** Fail closed with a JSON-serializable error response. */
export function failClosed(action: string, error: string, extra?: Record<string, MarketJson>): MarketToolOutput {
  return { ok: false, action, error: maskToolText(error), ...(extra ?? {}) }
}

/** Mask secrets in embedded URLs and filesystem paths from tool output/error text. */
export function maskToolText(raw: string): string {
  return redactErrorMessage(redactFilePaths(raw))
}

/** Resolve an absolute workspace path from explicit args, live agent session, or default fallback. */
export function resolveWorkspace(explicit: string | undefined, agent: unknown, fallback: string | undefined): string | undefined {
  if (explicit !== undefined && explicit.trim() !== '') {
    const trimmed = explicit.trim()
    return isAbsolute(trimmed) ? trimmed : undefined
  }
  const cwd = (agent as { session?: { header?: { cwd?: unknown } } } | undefined)?.session?.header?.cwd
  if (typeof cwd === 'string' && isAbsolute(cwd)) return cwd
  if (fallback !== undefined && isAbsolute(fallback)) return fallback
  return undefined
}

/** Resolve the calling agent's session id when available. */
export function resolveSessionId(explicit: string | undefined, agent: unknown): string | undefined {
  if (explicit !== undefined && explicit.trim() !== '') return explicit.trim()
  const id = (agent as { session?: { id?: unknown } } | undefined)?.session?.id
  return typeof id === 'string' && id.trim() !== '' ? id.trim() : undefined
}

/** Validate a markdown resource name according to its surface rules. */
export function validateMarkdownResourceName(kind: MarkdownResourceKind | 'skill' | 'command' | 'agent', name: string): string | undefined {
  if (name.includes('\\') || name.includes('..') || name === '' || name === '.') {
    return 'resource name must not be empty or contain "\\" or ".."'
  }
  if (kind === 'output_styles') {
    if (name.includes('/')) return 'output style name must not contain path separators'
    if (name.length > MAX_RESOURCE_NAME_LENGTH || !OUTPUT_STYLE_NAME.test(name)) {
      return 'output style name must be 1-64 chars matching ^[a-z0-9][a-z0-9._-]*$'
    }
    return undefined
  }
  if (kind === 'skill' || kind === 'skills') {
    if (name.includes('/')) return 'skill name must be flat (no "/")'
    if (name.length > MAX_RESOURCE_NAME_LENGTH || !USER_ENTRY_NAME.test(name) || !isUserSkillEntryName(name)) {
      return 'skill name must be lowercase kebab-case starting with a letter (^[a-z][a-z0-9-]*$, no underscores)'
    }
    return undefined
  }
  if (kind === 'command' || kind === 'commands') {
    if (name.length > MAX_NESTED_PATH_LENGTH || !USER_ENTRY_PATH.test(name)) {
      return 'command name must match ^[a-z][a-z0-9_-]*(?:/[a-z][a-z0-9_-]*)*$ (nested "/" and "_" allowed)'
    }
    return undefined
  }
  // agents / agent: nested USER_ENTRY_PATH where every segment satisfies isUserSkillEntryName
  if (name.length > MAX_NESTED_PATH_LENGTH || !USER_ENTRY_PATH.test(name) || !name.split('/').every(segment => isUserSkillEntryName(segment))) {
    return 'agent name must match nested kebab-case segments (e.g. "review/code-audit", no underscores)'
  }
  return undefined
}

export interface MarkdownBuildInput {
  kind: 'skills' | 'agents' | 'commands'
  name: string
  description: string
  body: string
  argumentHint?: string
  model?: string
  provider?: string
  tools?: string | string[]
  disabled?: boolean
}

/** Build frontmatter + Markdown document for a skill, command, or agent persona. */
export function buildMarkdownResource(input: MarkdownBuildInput): string {
  const meta: Record<string, unknown> = { description: input.description.trim() }
  if (input.kind === 'skills') {
    meta.name = input.name
  } else if (input.kind === 'commands') {
    if (input.argumentHint !== undefined && input.argumentHint.trim() !== '') meta['argument-hint'] = input.argumentHint.trim()
  } else {
    meta.name = input.name
    if (input.model !== undefined && input.model.trim() !== '') meta.model = input.model.trim()
    if (input.provider !== undefined && input.provider.trim() !== '') meta.provider = input.provider.trim()
    if (input.tools !== undefined) meta.tools = input.tools
  }
  if (input.disabled !== undefined) meta.disabled = input.disabled
  return `${serializeFrontmatter(meta)}\n${input.body.trim()}\n`
}

/** Validate serialized skill, command, or agent Markdown fail-closed. */
export function validateMarkdownResource(kind: 'skills' | 'commands' | 'agents', markdown: string): string | undefined {
  if (kind === 'skills') {
    return skillEntryRejection(markdown)
  }
  if (kind === 'commands') {
    try {
      const record = parseFrontmatterRecord(markdown)
      if (typeof record['description'] !== 'string' || record['description'].trim() === '') {
        return 'command frontmatter requires a non-empty description'
      }
      if (record['disabled'] !== undefined && typeof record['disabled'] !== 'boolean') {
        return 'command frontmatter "disabled" must be a boolean'
      }
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }
  try {
    const record = parseFrontmatterRecord(markdown)
    if (record['disabled'] !== undefined && typeof record['disabled'] !== 'boolean') {
      return 'agent frontmatter "disabled" must be a boolean'
    }
    const policy = parseAgentRole(markdown)
    if (policy.provider !== undefined && policy.model === undefined) {
      return 'agent provider requires a model'
    }
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/** Normalize bare `source/suite` plugin IDs into `market:source/suite` and canonicalize. */
export function normalizePluginPresetIds(rawIds: readonly string[]): string[] {
  const mapped = rawIds.map(raw => {
    const trimmed = raw.trim()
    if (!trimmed.includes(':') && /^[a-z0-9@._-]+\/[a-z0-9._-]+$/i.test(trimmed)) {
      return `market:${trimmed}`
    }
    return trimmed
  })
  return stripConfigurationParentIds(parseExtensionIds(mapped))
}

function validateRemoteHttpsUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: false, error: 'source url must be a non-empty HTTPS URL' }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: 'source url is not a valid URL' }
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: `unsupported source url protocol "${parsed.protocol}"; only https: is allowed` }
  }
  return { ok: true, url: parsed.toString() }
}

function validateLocalSourcePath(raw: string): { ok: true; path: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: false, error: 'local source path must be non-empty' }
  const segments = trimmed.split(/[\\/]+/)
  if (segments.includes('..')) return { ok: false, error: 'local source path must not contain ".."' }
  if (trimmed === '~' || trimmed.startsWith('~/')) {
    const expanded = trimmed === '~' ? homedir() : resolve(homedir(), trimmed.slice(2))
    return { ok: true, path: expanded }
  }
  if (!isAbsolute(trimmed)) return { ok: false, error: 'local source path must be an absolute path or start with ~/' }
  return { ok: true, path: resolve(trimmed) }
}

function matchAliasRule(token: string): AliasRule | undefined {
  return ALIAS_RULES.find(rule => rule.terms.includes(token))
}

function suiteSearchText(card: SuiteOverviewCard): string {
  return [card.sourceId, card.suiteId, card.name, card.description, card.translatedDescription, ...card.keywords]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ')
    .toLowerCase()
}

function suiteMatchesToken(card: SuiteOverviewCard, token: string, text: string): boolean {
  const rule = matchAliasRule(token)
  if (rule === undefined) return text.includes(token)
  if (rule.capability === undefined) return true
  if (card.surfaces[rule.capability] > 0) return true
  return rule.terms.some(term => text.includes(term))
}

function formatSourceRow(
  src: SourceRef | { id: string; url?: string; kind?: string; branch?: string; cloned?: boolean; suiteIds?: string[]; managed?: boolean; locked?: boolean; error?: string }
): {
  [key: string]: MarketJson
} {
  const out: { [key: string]: MarketJson } = { id: src.id }
  if (src.url !== undefined) out.url = isAbsolute(src.url) || src.url.startsWith('~') ? redactFilePaths(src.url) : redactUrl(src.url)
  if ('kind' in src && src.kind !== undefined) out.kind = src.kind
  if ('branch' in src && src.branch !== undefined) out.branch = src.branch
  if ('cloned' in src && src.cloned !== undefined) out.cloned = src.cloned
  if ('suiteIds' in src && Array.isArray(src.suiteIds)) out.suiteIds = [...src.suiteIds]
  if ('managed' in src && src.managed !== undefined) out.managed = src.managed
  if ('locked' in src && src.locked !== undefined) out.locked = src.locked
  if ('error' in src && typeof src.error === 'string') out.error = maskToolText(src.error)
  return out
}

async function handleSearch(args: z.infer<typeof SearchArgsSchema>, ports: MarketAssistantPorts): Promise<MarketToolOutput> {
  const overview = await ports.overview()
  const tokens = (args.query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(token => token.length > 0)

  const matched = overview.suites.filter(card => {
    if (args.installedOnly === true && !card.installed) return false
    if (args.capability !== undefined && card.surfaces[args.capability] <= 0) return false
    if (tokens.length === 0) return true
    const text = suiteSearchText(card)
    return tokens.every(token => suiteMatchesToken(card, token, text))
  })

  const unmanaged =
    args.includeUnmanagedSources === true
      ? (overview.unmanaged ?? (ports.unmanagedSources ? await ports.unmanagedSources() : [])).map(item => ({
          id: item.id,
          ...(item.url === undefined ? {} : { url: redactUrl(item.url) })
        }))
      : undefined

  return {
    ok: true,
    action: 'search',
    totalMatched: matched.length,
    truncated: matched.length > MAX_SEARCH_RESULTS,
    results: matched.slice(0, MAX_SEARCH_RESULTS).map(card => ({
      sourceId: card.sourceId,
      pluginId: card.suiteId,
      name: card.name,
      ...(card.version === undefined ? {} : { version: card.version }),
      description: card.translatedDescription ?? card.description ?? '',
      installed: card.installed,
      enabled: card.enabled,
      surfaces: { ...card.surfaces }
    })),
    sourcesSummary: {
      count: overview.sources.length,
      ids: overview.sources.map(src => src.id)
    },
    ...(overview.policy === undefined ? {} : { policy: overview.policy as unknown as MarketJson }),
    ...(unmanaged === undefined ? {} : { unmanagedSources: unmanaged })
  }
}

async function handleInspect(args: z.infer<typeof InspectArgsSchema>, agent: unknown, ports: MarketAssistantPorts): Promise<MarketToolOutput> {
  const target = args.target
  const suiteId = args.suiteId?.trim() || args.pluginId?.trim()
  const sourceId = args.sourceId?.trim()

  if (target === 'suite') {
    if (!sourceId || !suiteId) return failClosed('inspect', 'target "suite" requires sourceId and suiteId')
    if (ports.suiteDetail) {
      const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
      const detail = await ports.suiteDetail(sourceId, suiteId, workspace)
      return {
        ok: true,
        action: 'inspect',
        target,
        suite: {
          sourceId: detail.sourceId,
          suiteId: detail.suiteId,
          name: detail.name,
          version: detail.version,
          description: detail.translatedDescription ?? detail.description,
          author: detail.author,
          keywords: detail.keywords,
          layout: detail.layout,
          dimension: detail.dimension,
          remoteUrl: detail.remoteUrl === null ? null : redactUrl(detail.remoteUrl),
          installed: detail.installed,
          enabled: detail.enabled,
          surfaceToggles: detail.surfaceToggles as unknown as MarketJson,
          skills: detail.skills.map(s => ({ name: s.name, description: s.description })),
          commands: detail.commands.map(c => ({ name: c.name, description: c.description ?? '' })),
          agents: detail.agents.map(a => ({ name: a.name, description: a.description ?? '' })),
          hooks: { count: detail.hooks.count },
          mcpServers: detail.mcpServers.map(s => ({
            key: s.key,
            type: s.type,
            ...(s.url === undefined ? {} : { url: redactUrl(s.url) })
          })),
          lsp: detail.lsp as unknown as MarketJson,
          errors: detail.errors.map(maskToolText),
          mcpErrors: detail.mcpErrors.map(maskToolText),
          ...(detail.mcpOverrides === undefined ? {} : { mcpOverrides: redactMcpConfig(detail.mcpOverrides) as MarketJson }),
          ...(detail.policyBadge === undefined ? {} : { policyBadge: detail.policyBadge }),
          ...(detail.policyLocked === undefined ? {} : { policyLocked: detail.policyLocked }),
          ...(detail.policyNote === undefined ? {} : { policyNote: maskToolText(detail.policyNote) })
        }
      }
    }
    const overview = await ports.overview()
    const card = overview.suites.find(item => item.sourceId === sourceId && item.suiteId === suiteId)
    if (card === undefined) return failClosed('inspect', `suite "${sourceId}/${suiteId}" not found`)
    return {
      ok: true,
      action: 'inspect',
      target,
      suite: {
        sourceId: card.sourceId,
        suiteId: card.suiteId,
        name: card.name,
        ...(card.version === undefined ? {} : { version: card.version }),
        description: card.translatedDescription ?? card.description ?? '',
        installed: card.installed,
        enabled: card.enabled,
        surfaces: { ...card.surfaces },
        errors: card.errors.map(maskToolText),
        mcpErrors: (card.mcpErrors ?? []).map(maskToolText)
      }
    }
  }

  if (target === 'sources') {
    const overview = await ports.overview()
    const unmanaged = (overview.unmanaged ?? (ports.unmanagedSources ? await ports.unmanagedSources() : [])).map(item => ({
      id: item.id,
      ...(item.url === undefined ? {} : { url: redactUrl(item.url) })
    }))
    return {
      ok: true,
      action: 'inspect',
      target,
      sources: overview.sources.map(formatSourceRow),
      unmanagedSources: unmanaged
    }
  }

  const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
  if (workspace === undefined) return failClosed('inspect', 'workspace is required and must be an absolute path')

  if (target === 'presets') {
    const library = await ports.listPresets(workspace)
    return {
      ok: true,
      action: 'inspect',
      target,
      workspace,
      revision: library.revision,
      defaultPresetId: library.defaultPresetId,
      presets: library.presets.map(p => ({ id: p.id, name: p.name, revision: p.revision, enabledCount: p.enabledIds.length, enabledIds: p.enabledIds }))
    }
  }

  // target === 'inventory'
  if (ports.inventory) {
    const items = await ports.inventory(workspace)
    return {
      ok: true,
      action: 'inspect',
      target,
      workspace,
      count: items.length,
      items: items.map(item => ({
        id: item.id,
        face: item.face,
        name: item.name,
        source: item.source,
        available: item.available,
        ...(item.globalEnabled === undefined ? {} : { globalEnabled: item.globalEnabled }),
        ...(item.control === undefined ? {} : { control: item.control }),
        ...(item.description === undefined ? {} : { description: item.description })
      }))
    }
  }

  const overview = await ports.overview()
  const fallbackItems: MarketJson[] = overview.suites
    .filter(s => s.installed)
    .map(s => ({ id: `market:${s.sourceId}/${s.suiteId}`, face: 'market', name: s.name, source: s.sourceId, available: s.enabled }))
  return { ok: true, action: 'inspect', target, workspace, count: fallbackItems.length, items: fallbackItems }
}

async function handleSource(args: z.infer<typeof SourceArgsSchema>, ports: MarketAssistantPorts): Promise<MarketToolOutput> {
  const id = args.id?.trim() || args.sourceId?.trim()
  const rawUrl = args.url?.trim() || args.sourceUrl?.trim()

  if (args.subAction === 'add') {
    if (!rawUrl) return failClosed('source', 'subAction "add" requires url')
    const isLocal = args.kind === 'local' || args.local === true
    let resolvedUrl: string
    if (isLocal) {
      const check = validateLocalSourcePath(rawUrl)
      if (!check.ok) return failClosed('source', check.error)
      resolvedUrl = check.path
    } else {
      const check = validateRemoteHttpsUrl(rawUrl)
      if (!check.ok) return failClosed('source', check.error)
      resolvedUrl = check.url
    }
    const sha256 = args.sha256?.trim()
    if (sha256 !== undefined && sha256 !== '' && !SHA256_HEX.test(sha256)) {
      return failClosed('source', 'sha256 must be a 64-character hex digest')
    }
    const input: SourceInput = {
      url: resolvedUrl,
      ...(args.branch?.trim() ? { branch: args.branch.trim() } : {}),
      ...(isLocal ? { local: true } : {}),
      ...(args.kind === undefined ? {} : { kind: args.kind }),
      ...(sha256 ? { sha256: sha256.toLowerCase() } : {})
    }
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'source',
        subAction: 'add',
        dryRun: true,
        requiresConfirmation: true,
        plan: {
          url: isLocal ? redactFilePaths(resolvedUrl) : redactUrl(resolvedUrl),
          ...(input.kind === undefined ? {} : { kind: input.kind }),
          ...(input.branch === undefined ? {} : { branch: input.branch }),
          local: isLocal
        }
      }
    }
    const added = await ports.addSource(input)
    return { ok: true, action: 'source', subAction: 'add', dryRun: false, source: formatSourceRow(added) }
  }

  if (args.subAction === 'remove') {
    if (!ports.removeSource) return failClosed('source', 'source removal is unavailable in this host profile')
    if (!id) return failClosed('source', 'subAction "remove" requires id')
    const deleteCheckout = args.deleteCheckout === true
    if (args.confirm !== true) {
      return { ok: true, action: 'source', subAction: 'remove', dryRun: true, requiresConfirmation: true, id, deleteCheckout }
    }
    await ports.removeSource(id, deleteCheckout)
    return { ok: true, action: 'source', subAction: 'remove', dryRun: false, id, deleteCheckout }
  }

  // refresh
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'source',
      subAction: 'refresh',
      dryRun: true,
      requiresConfirmation: true,
      ...(id === undefined ? { all: true } : { id })
    }
  }
  await ports.refreshSource(id)
  return { ok: true, action: 'source', subAction: 'refresh', dryRun: false, ...(id === undefined ? { all: true } : { id }) }
}

async function runInstallFlow(
  opts: { sourceUrl?: string; sourceId?: string; pluginId?: string; confirm?: boolean; subAction?: string },
  ports: MarketAssistantPorts
): Promise<MarketToolOutput> {
  const actionName = 'plugin'
  const sourceUrl = opts.sourceUrl?.trim()
  const sourceId = opts.sourceId?.trim() || undefined
  const pluginId = opts.pluginId?.trim() || undefined

  let validatedUrl: string | undefined
  if (sourceUrl !== undefined && sourceUrl.length > 0) {
    const check = validateRemoteHttpsUrl(sourceUrl)
    if (!check.ok) return failClosed(actionName, check.error)
    validatedUrl = check.url
  } else if (opts.sourceUrl !== undefined && sourceUrl === '') {
    return failClosed(actionName, 'sourceUrl must be a non-empty HTTPS URL')
  }

  if (validatedUrl === undefined && sourceId === undefined && pluginId === undefined) {
    return failClosed(actionName, 'provide sourceUrl, or sourceId and pluginId')
  }

  if (opts.confirm !== true) {
    const steps: string[] = []
    if (validatedUrl !== undefined) {
      steps.push(`Add or reuse source from ${validatedUrl}`)
      steps.push('Refresh source index')
    } else if (sourceId !== undefined) {
      steps.push(`Use configured source "${sourceId}"`)
    }
    if (pluginId !== undefined) {
      steps.push(`Install plugin "${pluginId}"`)
      steps.push(`Enable plugin "${pluginId}"`)
    }
    return {
      ok: true,
      action: actionName,
      ...(opts.subAction === undefined ? {} : { subAction: opts.subAction }),
      dryRun: true,
      requiresConfirmation: true,
      plan: {
        ...(validatedUrl === undefined ? {} : { sourceUrl: validatedUrl }),
        ...(sourceId === undefined ? {} : { sourceId }),
        ...(pluginId === undefined ? {} : { pluginId }),
        steps
      }
    }
  }

  let overview = await ports.overview()
  let resolvedSourceId = sourceId

  if (validatedUrl !== undefined) {
    const existing = overview.sources.find(src => src.url === validatedUrl || src.url === sourceUrl)
    if (existing !== undefined) {
      resolvedSourceId = existing.id
      await ports.refreshSource(resolvedSourceId)
    } else {
      const added = await ports.addSource({ url: validatedUrl })
      resolvedSourceId = added.id
    }
    overview = await ports.overview()
  } else if (resolvedSourceId !== undefined) {
    if (!overview.sources.some(src => src.id === resolvedSourceId)) {
      return failClosed(actionName, `source "${resolvedSourceId}" not found`)
    }
  } else if (pluginId !== undefined) {
    const candidates = overview.suites.filter(card => card.suiteId === pluginId)
    if (candidates.length === 0) {
      return failClosed(actionName, `plugin "${pluginId}" not found; provide sourceId or sourceUrl`)
    }
    if (candidates.length > 1) {
      return failClosed(actionName, `plugin "${pluginId}" matches multiple sources (${candidates.map(c => c.sourceId).join(', ')}); provide sourceId`)
    }
    resolvedSourceId = candidates[0]!.sourceId
  }

  if (resolvedSourceId === undefined) {
    return failClosed(actionName, 'could not resolve a target sourceId')
  }

  if (pluginId !== undefined) {
    let target = overview.suites.find(card => card.sourceId === resolvedSourceId && card.suiteId === pluginId)
    if (target === undefined) {
      await ports.refreshSource(resolvedSourceId)
      overview = await ports.overview()
      target = overview.suites.find(card => card.sourceId === resolvedSourceId && card.suiteId === pluginId)
    }
    if (target === undefined) {
      return failClosed(actionName, `plugin "${pluginId}" was not discovered in source "${resolvedSourceId}"`)
    }
    await ports.install(resolvedSourceId, pluginId)
    await ports.setEnabled(resolvedSourceId, pluginId, true)
  }

  return {
    ok: true,
    action: actionName,
    ...(opts.subAction === undefined ? {} : { subAction: opts.subAction }),
    dryRun: false,
    sourceId: resolvedSourceId,
    ...(pluginId === undefined ? {} : { pluginId }),
    installed: pluginId !== undefined,
    enabled: pluginId !== undefined
  }
}

async function handlePlugin(args: z.infer<typeof PluginArgsSchema>, ports: MarketAssistantPorts): Promise<MarketToolOutput> {
  const pluginId = args.suiteId?.trim() || args.pluginId?.trim() || undefined
  const sourceId = args.sourceId?.trim() || undefined

  if (args.subAction === 'install') {
    return runInstallFlow({ sourceUrl: args.sourceUrl, sourceId, pluginId, confirm: args.confirm, subAction: 'install' }, ports)
  }

  if (!sourceId || !pluginId) {
    return failClosed('plugin', `subAction "${args.subAction}" requires sourceId and suiteId/pluginId`)
  }

  if (args.subAction === 'uninstall') {
    if (!ports.uninstall) return failClosed('plugin', 'plugin uninstall is unavailable in this host profile')
    if (args.confirm !== true) {
      return { ok: true, action: 'plugin', subAction: 'uninstall', dryRun: true, requiresConfirmation: true, sourceId, pluginId }
    }
    await ports.uninstall(sourceId, pluginId)
    return { ok: true, action: 'plugin', subAction: 'uninstall', dryRun: false, sourceId, pluginId }
  }

  const enabled = args.subAction === 'enable'
  if (args.confirm !== true) {
    return { ok: true, action: 'plugin', subAction: args.subAction, dryRun: true, requiresConfirmation: true, sourceId, pluginId, enabled }
  }
  await ports.setEnabled(sourceId, pluginId, enabled)
  return { ok: true, action: 'plugin', subAction: args.subAction, dryRun: false, sourceId, pluginId, enabled }
}

async function handlePreset(args: z.infer<typeof PresetArgsSchema>, agent: unknown, ports: MarketAssistantPorts): Promise<MarketToolOutput> {
  if (args.subAction === 'select_session') {
    const sessionId = resolveSessionId(args.sessionId, agent)
    if (!sessionId) return failClosed('preset', 'select_session requires a live sessionId or sessionId argument')
    const presetId = args.id === undefined ? null : args.id === '' ? null : args.id
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'preset',
        subAction: 'select_session',
        dryRun: true,
        requiresConfirmation: true,
        sessionId,
        presetId,
        ...(args.expectedRevision === undefined ? {} : { expectedRevision: args.expectedRevision })
      }
    }
    if (!ports.selectSessionPreset) return failClosed('preset', 'session preset selection is unavailable in this host profile')
    await ports.selectSessionPreset({ sessionId, presetId, expectedRevision: args.expectedRevision })
    return { ok: true, action: 'preset', subAction: 'select_session', dryRun: false, sessionId, presetId }
  }

  const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
  if (workspace === undefined) return failClosed('preset', 'workspace is required and must be an absolute path')
  const library = await ports.listPresets(workspace)
  const expectedRevision = args.expectedRevision ?? library.revision

  if (args.subAction === 'create') {
    let validName: string
    try {
      validName = parseExtensionName(args.name)
    } catch (error) {
      return failClosed('preset', error instanceof Error ? error.message : String(error))
    }
    const rawIds = args.enabledIds
    if (rawIds === undefined || rawIds.length === 0) {
      return failClosed('preset', 'enabledIds must be a non-empty array when creating a preset')
    }
    let enabledIds: string[]
    try {
      enabledIds = normalizePluginPresetIds(rawIds)
    } catch (error) {
      return failClosed('preset', error instanceof Error ? error.message : String(error))
    }
    if (enabledIds.length === 0) return failClosed('preset', 'enabledIds must contain at least one selectable resource id')
    if (args.confirm !== true) {
      return { ok: true, action: 'preset', subAction: 'create', dryRun: true, requiresConfirmation: true, workspace, expectedRevision, name: validName, enabledIds }
    }
    const next = await ports.savePreset(workspace, { name: validName, enabledIds })
    const created = next.presets.find(p => p.name === validName)
    return {
      ok: true,
      action: 'preset',
      subAction: 'create',
      dryRun: false,
      workspace,
      revision: next.revision,
      ...(created === undefined ? {} : { preset: { id: created.id, name: created.name, revision: created.revision, enabledIds: [...created.enabledIds] } })
    }
  }

  if (args.subAction === 'update') {
    if (!ports.updatePreset) return failClosed('preset', 'preset update is unavailable in this host profile')
    const id = typeof args.id === 'string' ? args.id.trim() : ''
    if (!id) return failClosed('preset', 'subAction "update" requires preset id')
    const existing = library.presets.find(p => p.id === id)
    if (existing === undefined) return failClosed('preset', `preset "${id}" not found`)
    let validName = existing.name
    if (args.name !== undefined) {
      try {
        validName = parseExtensionName(args.name)
      } catch (error) {
        return failClosed('preset', error instanceof Error ? error.message : String(error))
      }
    }
    const rawIds = args.enabledIds
    let enabledIds = existing.enabledIds
    if (rawIds !== undefined) {
      try {
        enabledIds = normalizePluginPresetIds(rawIds)
      } catch (error) {
        return failClosed('preset', error instanceof Error ? error.message : String(error))
      }
    }
    if (args.name === undefined && rawIds === undefined) {
      return failClosed('preset', 'subAction "update" requires name and/or enabledIds')
    }
    if (args.confirm !== true) {
      return { ok: true, action: 'preset', subAction: 'update', dryRun: true, requiresConfirmation: true, workspace, expectedRevision, id, name: validName, enabledIds }
    }
    const next = await ports.updatePreset(workspace, expectedRevision, id, { name: validName, enabledIds })
    const updated = next.presets.find(p => p.id === id)
    return {
      ok: true,
      action: 'preset',
      subAction: 'update',
      dryRun: false,
      workspace,
      revision: next.revision,
      ...(updated === undefined ? {} : { preset: { id: updated.id, name: updated.name, revision: updated.revision, enabledIds: [...updated.enabledIds] } })
    }
  }

  if (args.subAction === 'delete') {
    if (!ports.deletePreset) return failClosed('preset', 'preset delete is unavailable in this host profile')
    const id = typeof args.id === 'string' ? args.id.trim() : ''
    if (!id) return failClosed('preset', 'subAction "delete" requires preset id')
    if (!library.presets.some(p => p.id === id)) return failClosed('preset', `preset "${id}" not found`)
    if (args.confirm !== true) {
      return { ok: true, action: 'preset', subAction: 'delete', dryRun: true, requiresConfirmation: true, workspace, expectedRevision, id }
    }
    const next = await ports.deletePreset(workspace, expectedRevision, id)
    return { ok: true, action: 'preset', subAction: 'delete', dryRun: false, workspace, revision: next.revision, id }
  }

  // set_default
  if (!ports.setDefaultPreset) return failClosed('preset', 'setDefaultPreset is unavailable in this host profile')
  const targetId = args.id === undefined || args.id === null || args.id.trim() === '' ? null : args.id.trim()
  if (targetId !== null && !library.presets.some(p => p.id === targetId)) {
    return failClosed('preset', `preset "${targetId}" not found`)
  }
  if (args.confirm !== true) {
    return { ok: true, action: 'preset', subAction: 'set_default', dryRun: true, requiresConfirmation: true, workspace, expectedRevision, defaultPresetId: targetId }
  }
  const next = await ports.setDefaultPreset(workspace, expectedRevision, targetId)
  return { ok: true, action: 'preset', subAction: 'set_default', dryRun: false, workspace, revision: next.revision, defaultPresetId: next.defaultPresetId }
}

const AGENT_PLUGINS_MANAGE_DESCRIPTION = [
  'Manage Agent Plugins marketplace sources, plugin suites, and workspace presets.',
  '',
  ' - Read actions (`search`, `inspect`) are concurrency-safe.',
  ' - All mutating actions (`source`, `plugin`, `preset`) default to dry-run (`confirm` omitted or `false`) and require explicit user confirmation before setting `confirm: true`.',
  ' - For authoring or configuring Skills, Agents, Commands, Output Styles, Instructions, Hooks, MCP overrides, or LSP servers, use `agent_plugins_author`.'
].join('\n')

/** Register the cohesive `agent_plugins_manage` tool on `ctx.tools` when available. */
export function mountMarketAssistantTools(ctx: Context, ports: MarketAssistantPorts): () => void {
  const tools = toolsServiceOf(ctx) as { register?(definition: unknown): () => void } | undefined
  if (typeof tools?.register !== 'function') return () => {}

  const tool = defineTool({
    name: AGENT_PLUGINS_MANAGE_TOOL_NAME,
    description: AGENT_PLUGINS_MANAGE_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['search', 'inspect', 'source', 'plugin', 'preset'],
        description: 'Operation to run.'
      },
      confirm: {
        type: 'boolean',
        description: 'Set true only after presenting the dry-run plan/preview and receiving explicit confirmation.'
      },
      query: { type: 'string', description: 'For search: keywords or capability aliases (MCP/连接器, LSP/语言引擎, Hooks/钩子, Command/快捷指令, Agent/专家, Plugin/扩展).' },
      capability: { type: 'string', enum: [...CAPABILITY_KEYS], description: 'For search: filter plugins exposing this capability.' },
      installedOnly: { type: 'boolean', description: 'For search: restrict to installed plugins.' },
      includeUnmanagedSources: { type: 'boolean', description: 'For search: include unmanaged checkouts.' },
      target: {
        type: 'string',
        enum: ['suite', 'sources', 'presets', 'inventory'],
        description: 'For inspect: target view to inspect.'
      },
      subAction: {
        type: 'string',
        description: 'Sub-action: source (add/remove/refresh), plugin (install/uninstall/enable/disable), preset (create/update/delete/set_default/select_session).'
      },
      id: { oneOf: [{ type: 'string' }, { type: 'null' }], description: 'Source id or preset id (null clears for set_default/select_session).' },
      url: { type: 'string', description: 'For source add: source HTTPS URL or local path.' },
      sourceUrl: { type: 'string', description: 'For plugin install: remote HTTPS repository or archive URL.' },
      sourceId: { type: 'string', description: 'Source identifier.' },
      suiteId: { type: 'string', description: 'Plugin/suite identifier within a source.' },
      pluginId: { type: 'string', description: 'Alias for suiteId.' },
      kind: { type: 'string', enum: ['git', 'archive', 'local'], description: 'For source add: source kind.' },
      branch: { type: 'string', description: 'For source add: git branch.' },
      sha256: { type: 'string', description: 'For source add: expected archive SHA-256 hex digest.' },
      local: { type: 'boolean', description: 'For source add: whether url is a local directory path.' },
      deleteCheckout: { type: 'boolean', description: 'For source remove: also delete the managed checkout directory.' },
      name: { type: 'string', description: 'For preset create/update: preset name.' },
      workspace: { type: 'string', description: 'Absolute workspace path (defaults to current session workspace).' },
      enabledIds: { type: 'array', items: { type: 'string' }, description: 'For preset create/update: canonical extension resource ids.' },
      expectedRevision: { type: 'integer', description: 'For preset mutations: expected library/session revision.' },
      sessionId: { type: 'string', description: 'For preset select_session: target session id (defaults to caller session).' }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean', required: true },
          action: { type: 'string', required: true }
        }
      },
      render: (_args, value) => [{ type: 'text' as const, text: JSON.stringify(value) }]
    },
    isConcurrencySafe: args => args.action === 'search' || args.action === 'inspect',
    async execute(args, exec) {
      const parsed = AgentPluginsManageArgsSchema.safeParse(args)
      if (!parsed.success) {
        const message = parsed.error.issues.map(issue => `${issue.path.join('.') || 'args'}: ${issue.message}`).join('; ')
        const rawAction = (args as { action?: unknown }).action
        return failClosed(typeof rawAction === 'string' ? rawAction : 'unknown', message)
      }
      const data = parsed.data
      try {
        switch (data.action) {
          case 'search':
            return await handleSearch(data, ports)
          case 'inspect':
            return await handleInspect(data, exec.agent, ports)
          case 'source':
            return await handleSource(data, ports)
          case 'plugin':
            return await handlePlugin(data, ports)
          case 'preset':
            return await handlePreset(data, exec.agent, ports)
        }
      } catch (error) {
        return failClosed(data.action, error instanceof Error ? error.message : String(error))
      }
    }
  })

  return tools.register(tool)
}

const AGENT_PLUGINS_SKILL_DESCRIPTION =
  'Search and install agent plugins, manage sources/presets, or author and troubleshoot skills, agents, commands, output styles, instructions, hooks, MCP servers, and LSP servers.'

const AGENT_PLUGINS_SKILL_CONTENT = [
  'Use the built-in plugin marketplace tools to inspect, install, author, or troubleshoot extensions safely.',
  '',
  '## Tool routing',
  '- **`agent_plugins_manage`**: marketplace overview/search (`overview`, `search`), plugin detail/install/enable (`get`, `plugin`), source add/sync/update/remove (`source`), resource inventory (`inventory`), and workspace presets (`preset`).',
  '- **`agent_plugins_author`**: personal/user markdown resources (`upsert_markdown` for `skills`, `agents`, `commands`, `output_styles`), workspace instructions (`instruction` on `AGENTS.md`/`CLAUDE.md`), safe hook management (`hook`), MCP status/probe/add/edit/delete (`mcp`, personal servers in `~/.agents/mcp.json`), and LSP server management (`lsp`).',
  '',
  '## Guardrails',
  '- **Confirm before mutating**: inspect or run a dry-run preview (`confirm: false` / omitted) first and get explicit confirmation before calling a write action with `confirm: true`.',
  '- **Secrets**: never invent or inline raw secret tokens; use `${credential:REF}` references.',
  '- **Personal MCP servers**: they live in `~/.agents/mcp.json` and are maintained through `mcp` `add_direct`, `save_override`, and `delete_direct`; host-managed MCP servers stay read-only.'
].join('\n')

/** Register the user-only `/agent-plugins` routing skill on `ctx.skills` when available. */
export function mountAgentPluginsSkill(ctx: Context): () => void {
  const skills = optionalService(ctx, 'skills') as SkillRegistry | undefined
  if (skills === undefined || typeof skills.register !== 'function') return () => {}
  const skill: SkillRegistration = {
    name: AGENT_PLUGINS_SKILL_NAME,
    description: AGENT_PLUGINS_SKILL_DESCRIPTION,
    source: 'bundled',
    invocation: { modelInvocable: false, userInvocable: true },
    content: AGENT_PLUGINS_SKILL_CONTENT
  }
  return skills.register(skill)
}
