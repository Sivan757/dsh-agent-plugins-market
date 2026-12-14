/**
 * Conversational AI management tool (`market_manage`) for searching plugins,
 * planning/installing plugins, drafting/creating personal resources, configuring
 * MCP connectors with credential gates, and managing workspace presets.
 */
import { isAbsolute, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'
import type { ExtensionPresetInput, ExtensionPresetLibrary } from '../../../../market-contracts/src/contracts/extension-presets.js'
import { parseExtensionIds, parseExtensionName, stripConfigurationParentIds } from '../../../../market-contracts/src/contracts/extension-presets.js'
import type { OverviewPayload, SuiteOverviewCard } from '../../../../market-contracts/src/contracts/market.js'
import type { McpStatusPayload } from '../../../../market-contracts/src/contracts/mcp-status.js'
import type { SourceRef } from '../../../../market-contracts/src/model/types.js'
import type { SourceInput } from '../../../../market-contracts/src/ports/ports.js'
import { isSensitiveKey, redactErrorMessage, redactMcpConfig, redactUrl } from '../../../../market-contracts/src/redaction.js'
import { skillEntryRejection } from '../../../../market-catalog/src/index.js'
import { parseAgentRole } from '../../application/agent-roles.js'
import { entryDocumentPath, parseFrontmatterRecord, serializeFrontmatter, USER_ENTRY_NAME, userEntryDir } from '../../application/panels/user-store.js'
import { isUserSkillEntryName } from '../panels/user-panels.js'
import { toolsServiceOf } from './tool-registry-observer.js'

export const MARKET_MANAGE_TOOL_NAME = 'market_manage'

const MAX_SEARCH_RESULTS = 25
const STRICT_RESOURCE_NAME = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/
const MCP_SERVER_KEY = /^[a-zA-Z0-9._-]+$/
const ENV_VAR_PLACEHOLDER = /^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/
const CAPABILITY_KEYS = ['skills', 'commands', 'agents', 'mcp', 'lsp', 'hooks'] as const

type CapabilityKey = (typeof CAPABILITY_KEYS)[number]

/** Host ports required by the conversational `market_manage` tool. */
export interface MarketAssistantPorts {
  /** Shared Agent layout root (`~/.agents`), used for dry-run target path previews. */
  agentsRoot?: string
  /** Fallback workspace path when neither `args.workspace` nor `exec.agent` supplies one. */
  defaultWorkspace?: string
  overview(): Promise<OverviewPayload>
  addSource(input: SourceInput): Promise<SourceRef>
  refreshSource(sourceId?: string): Promise<void>
  install(sourceId: string, pluginId: string): Promise<void>
  setEnabled(sourceId: string, pluginId: string, enabled: boolean): Promise<void>
  createPersonalResource(input: { kind: 'skill' | 'command' | 'agent'; name: string; markdown: string }): Promise<{ path: string; name: string }>
  addMcpServer(name: string, server: unknown, policy?: unknown): Promise<void>
  mcpStatus(installedOnly?: boolean): Promise<McpStatusPayload>
  listPresets(workspace: string): Promise<ExtensionPresetLibrary>
  savePreset(workspace: string, input: ExtensionPresetInput): Promise<ExtensionPresetLibrary>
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
  installedOnly: z.boolean().optional()
})

const InstallPluginArgsSchema = z.object({
  action: z.literal('install_plugin'),
  sourceUrl: z.string().optional(),
  sourceId: z.string().optional(),
  pluginId: z.string().optional(),
  confirm: z.boolean().optional()
})

const CreatePersonalResourceArgsSchema = z.object({
  action: z.literal('create_personal_resource'),
  kind: z.enum(['skill', 'command', 'agent']),
  name: z.string().min(1),
  description: z.string().trim().min(1),
  body: z.string().trim().min(1),
  argumentHint: z.string().optional(),
  model: z.string().optional(),
  provider: z.string().optional(),
  confirm: z.boolean().optional()
})

const ConfigureMcpArgsSchema = z.object({
  action: z.literal('configure_mcp'),
  serverKey: z.string().min(1),
  transport: z.enum(['stdio', 'http', 'sse']),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  url: z.string().optional(),
  env: z.record(z.string(), z.unknown()).optional(),
  headers: z.record(z.string(), z.unknown()).optional(),
  confirm: z.boolean().optional()
})

const ManagePresetArgsSchema = z.object({
  action: z.literal('manage_preset'),
  subAction: z.enum(['list', 'save']),
  workspace: z.string().optional(),
  name: z.string().optional(),
  pluginIds: z.array(z.string()).optional(),
  confirm: z.boolean().optional()
})

const MarketManageArgsSchema = z.discriminatedUnion('action', [
  SearchArgsSchema,
  InstallPluginArgsSchema,
  CreatePersonalResourceArgsSchema,
  ConfigureMcpArgsSchema,
  ManagePresetArgsSchema
])

type MarketJson = null | boolean | number | string | MarketJson[] | { [key: string]: MarketJson }
type MarketManageOutput = { ok: boolean; action: string } & { [key: string]: MarketJson }

function failClosed(action: string, error: string, extra?: Record<string, MarketJson>): MarketManageOutput {
  return { ok: false, action, error, ...(extra ?? {}) }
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

async function handleSearch(args: z.infer<typeof SearchArgsSchema>, ports: MarketAssistantPorts): Promise<MarketManageOutput> {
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
    }))
  }
}

function validateRemoteHttpsUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: false, error: 'sourceUrl must be a non-empty HTTPS URL' }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: 'sourceUrl is not a valid URL' }
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: `unsupported sourceUrl protocol "${parsed.protocol}"; only https: is allowed` }
  }
  return { ok: true, url: parsed.toString() }
}

async function handleInstallPlugin(args: z.infer<typeof InstallPluginArgsSchema>, ports: MarketAssistantPorts): Promise<MarketManageOutput> {
  const sourceUrl = args.sourceUrl?.trim()
  const sourceId = args.sourceId?.trim() || undefined
  const pluginId = args.pluginId?.trim() || undefined

  let validatedUrl: string | undefined
  if (sourceUrl !== undefined && sourceUrl.length > 0) {
    const check = validateRemoteHttpsUrl(sourceUrl)
    if (!check.ok) return failClosed('install_plugin', check.error)
    validatedUrl = check.url
  } else if (args.sourceUrl !== undefined && sourceUrl === '') {
    return failClosed('install_plugin', 'sourceUrl must be a non-empty HTTPS URL')
  }

  if (validatedUrl === undefined && sourceId === undefined && pluginId === undefined) {
    return failClosed('install_plugin', 'provide sourceUrl, or sourceId and pluginId')
  }

  if (args.confirm !== true) {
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
      action: 'install_plugin',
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
      return failClosed('install_plugin', `source "${resolvedSourceId}" not found`)
    }
  } else if (pluginId !== undefined) {
    const candidates = overview.suites.filter(card => card.suiteId === pluginId)
    if (candidates.length === 0) {
      return failClosed('install_plugin', `plugin "${pluginId}" not found; provide sourceId or sourceUrl`)
    }
    if (candidates.length > 1) {
      return failClosed('install_plugin', `plugin "${pluginId}" matches multiple sources (${candidates.map(c => c.sourceId).join(', ')}); provide sourceId`)
    }
    resolvedSourceId = candidates[0]!.sourceId
  }

  if (resolvedSourceId === undefined) {
    return failClosed('install_plugin', 'could not resolve a target sourceId')
  }

  if (pluginId !== undefined) {
    let target = overview.suites.find(card => card.sourceId === resolvedSourceId && card.suiteId === pluginId)
    if (target === undefined) {
      await ports.refreshSource(resolvedSourceId)
      overview = await ports.overview()
      target = overview.suites.find(card => card.sourceId === resolvedSourceId && card.suiteId === pluginId)
    }
    if (target === undefined) {
      return failClosed('install_plugin', `plugin "${pluginId}" was not discovered in source "${resolvedSourceId}"`)
    }
    await ports.install(resolvedSourceId, pluginId)
    await ports.setEnabled(resolvedSourceId, pluginId, true)
  }

  return {
    ok: true,
    action: 'install_plugin',
    dryRun: false,
    sourceId: resolvedSourceId,
    ...(pluginId === undefined ? {} : { pluginId }),
    installed: pluginId !== undefined,
    enabled: pluginId !== undefined
  }
}

function validateResourceName(name: string): string | undefined {
  if (name.includes('/') || name.includes('\\') || name.includes('..')) {
    return 'resource name must not contain path separators or ".."'
  }
  if (!STRICT_RESOURCE_NAME.test(name) || !USER_ENTRY_NAME.test(name) || !isUserSkillEntryName(name)) {
    return 'resource name must be 3-50 char lowercase kebab-case starting with a letter (^[a-z][a-z0-9-]{1,48}[a-z0-9]$)'
  }
  return undefined
}

function buildPersonalMarkdown(args: z.infer<typeof CreatePersonalResourceArgsSchema>): string {
  const description = args.description.trim()
  const body = args.body.trim()
  const meta: Record<string, unknown> = { description }
  if (args.kind === 'skill') {
    meta.name = args.name
  } else if (args.kind === 'command') {
    if (args.argumentHint !== undefined && args.argumentHint.trim() !== '') {
      meta['argument-hint'] = args.argumentHint.trim()
    }
  } else {
    meta.name = args.name
    if (args.model !== undefined && args.model.trim() !== '') meta.model = args.model.trim()
    if (args.provider !== undefined && args.provider.trim() !== '') meta.provider = args.provider.trim()
  }
  return `${serializeFrontmatter(meta)}\n${body}\n`
}

function validateGeneratedMarkdown(kind: 'skill' | 'command' | 'agent', markdown: string): string | undefined {
  if (kind === 'skill') {
    return skillEntryRejection(markdown)
  }
  if (kind === 'command') {
    try {
      const record = parseFrontmatterRecord(markdown)
      if (typeof record['description'] !== 'string' || record['description'].trim() === '') {
        return 'command frontmatter requires a non-empty description'
      }
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }
  try {
    const policy = parseAgentRole(markdown)
    if (policy.provider !== undefined && policy.model === undefined) {
      return 'agent provider requires a model'
    }
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

async function handleCreatePersonalResource(args: z.infer<typeof CreatePersonalResourceArgsSchema>, ports: MarketAssistantPorts): Promise<MarketManageOutput> {
  const nameError = validateResourceName(args.name)
  if (nameError !== undefined) return failClosed('create_personal_resource', nameError)

  const markdown = buildPersonalMarkdown(args)
  const validationError = validateGeneratedMarkdown(args.kind, markdown)
  if (validationError !== undefined) return failClosed('create_personal_resource', validationError)

  const panelKind = args.kind === 'skill' ? 'skills' : args.kind === 'command' ? 'commands' : 'agents'
  const root = ports.agentsRoot ?? join('~', '.agents')
  const targetPath = entryDocumentPath(userEntryDir(root, panelKind), args.name, 'file')

  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'create_personal_resource',
      dryRun: true,
      requiresConfirmation: true,
      kind: args.kind,
      name: args.name,
      targetPath,
      previewMarkdown: markdown
    }
  }

  const created = await ports.createPersonalResource({
    kind: args.kind,
    name: args.name,
    markdown
  })
  return {
    ok: true,
    action: 'create_personal_resource',
    dryRun: false,
    kind: args.kind,
    name: created.name,
    targetPath: created.path
  }
}

function isAllowedPlaceholderValue(value: string): boolean {
  const trimmed = value.trim()
  if (ENV_VAR_PLACEHOLDER.test(trimmed)) return true
  const withoutScheme = trimmed.replace(/^(?:Bearer|Basic|Token)\s+/i, '')
  return withoutScheme !== trimmed && ENV_VAR_PLACEHOLDER.test(withoutScheme)
}

function findPlaintextSecretFields(input: { url?: string; args?: readonly string[]; env?: Record<string, unknown>; headers?: Record<string, unknown> }): string[] {
  const violations: string[] = []
  if (input.env !== undefined) {
    for (const [key, value] of Object.entries(input.env)) {
      if (isSensitiveKey(key) && (typeof value !== 'string' || !isAllowedPlaceholderValue(value))) {
        violations.push(`env.${key}`)
      }
    }
  }
  if (input.headers !== undefined) {
    for (const [key, value] of Object.entries(input.headers)) {
      if (isSensitiveKey(key) && (typeof value !== 'string' || !isAllowedPlaceholderValue(value))) {
        violations.push(`headers.${key}`)
      }
    }
  }
  if (input.url !== undefined) {
    const trimmed = input.url.trim()
    if (redactUrl(trimmed) !== trimmed) {
      violations.push('url.query')
    } else {
      try {
        const parsed = new URL(trimmed)
        if ((parsed.username !== '' && !isAllowedPlaceholderValue(parsed.username)) || (parsed.password !== '' && !isAllowedPlaceholderValue(parsed.password))) {
          violations.push('url.credentials')
        }
        for (const [paramKey, paramValue] of parsed.searchParams.entries()) {
          if (isSensitiveKey(paramKey) && !isAllowedPlaceholderValue(paramValue)) {
            if (!violations.includes('url.query')) violations.push('url.query')
          }
        }
      } catch {
        // Invalid URL is reported separately by transport validation.
      }
    }
  }
  if (input.args !== undefined) {
    let expectFlagValue = false
    for (let index = 0; index < input.args.length; index++) {
      const token = input.args[index]!
      if (expectFlagValue) {
        expectFlagValue = false
        if (!isAllowedPlaceholderValue(token)) violations.push(`args[${index}]`)
        continue
      }
      const eq = token.indexOf('=')
      if (eq !== -1) {
        const flag = token.slice(0, eq).replace(/^-+/, '')
        const flagValue = token.slice(eq + 1)
        if (isSensitiveKey(flag) && !isAllowedPlaceholderValue(flagValue)) {
          violations.push(`args[${index}]`)
        }
      } else if (token.startsWith('-')) {
        const flag = token.replace(/^-+/, '')
        if (isSensitiveKey(flag)) expectFlagValue = true
      }
    }
  }
  return violations
}

function validateStringMap(map: Record<string, unknown> | undefined, label: string): string | undefined {
  if (map === undefined) return undefined
  for (const [key, value] of Object.entries(map)) {
    if (typeof value !== 'string') return `${label}.${key} must be a string`
  }
  return undefined
}

async function handleConfigureMcp(args: z.infer<typeof ConfigureMcpArgsSchema>, ports: MarketAssistantPorts): Promise<MarketManageOutput> {
  if (!MCP_SERVER_KEY.test(args.serverKey) || args.serverKey.includes('..')) {
    return failClosed('configure_mcp', 'serverKey must match ^[a-zA-Z0-9._-]+$ without ".."')
  }

  if (args.transport === 'stdio') {
    const command = args.command?.trim() ?? ''
    if (command === '') return failClosed('configure_mcp', 'stdio transport requires a non-empty command')
    if (command.includes('..') || /[;&|`$<>()\n\r\0]/.test(command)) {
      return failClosed('configure_mcp', 'command contains disallowed path traversal or shell metacharacters')
    }
  } else {
    const rawUrl = args.url?.trim() ?? ''
    if (rawUrl === '') return failClosed('configure_mcp', `${args.transport} transport requires a non-empty url`)
    let parsed: URL
    try {
      parsed = new URL(rawUrl)
    } catch {
      return failClosed('configure_mcp', 'url is not a valid HTTP/HTTPS URL')
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return failClosed('configure_mcp', `unsupported url protocol "${parsed.protocol}"; expected https: or http:`)
    }
  }

  const secretFields = findPlaintextSecretFields({
    ...(args.url === undefined ? {} : { url: args.url }),
    ...(args.args === undefined ? {} : { args: args.args }),
    ...(args.env === undefined ? {} : { env: args.env }),
    ...(args.headers === undefined ? {} : { headers: args.headers })
  })
  if (secretFields.length > 0) {
    return failClosed('configure_mcp', `Refused plaintext secret in ${secretFields.join(', ')}. Replace raw secrets with \${ENV_VAR} placeholders (for example, \${MY_API_KEY}).`, {
      blocked: 'plaintext-secret',
      fields: secretFields
    })
  }

  const envMapError = validateStringMap(args.env, 'env')
  if (envMapError !== undefined) return failClosed('configure_mcp', envMapError)
  const headerMapError = validateStringMap(args.headers, 'headers')
  if (headerMapError !== undefined) return failClosed('configure_mcp', headerMapError)

  const serverConfig: Record<string, unknown> =
    args.transport === 'stdio'
      ? {
          command: args.command!.trim(),
          ...(args.args !== undefined && args.args.length > 0 ? { args: args.args } : {}),
          ...(args.env !== undefined && Object.keys(args.env).length > 0 ? { env: args.env } : {})
        }
      : {
          type: args.transport === 'http' ? 'streamable-http' : 'sse',
          url: args.url!.trim(),
          ...(args.headers !== undefined && Object.keys(args.headers).length > 0 ? { headers: args.headers } : {}),
          ...(args.env !== undefined && Object.keys(args.env).length > 0 ? { env: args.env } : {})
        }

  const previewConfig = redactMcpConfig(serverConfig) as { [key: string]: MarketJson }
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'configure_mcp',
      dryRun: true,
      requiresConfirmation: true,
      serverKey: args.serverKey,
      previewConfig
    }
  }

  await ports.addMcpServer(args.serverKey, serverConfig)
  const status = await ports.mcpStatus(false)
  const entry = status.entries.find(row => row.serverKey === args.serverKey || row.name === args.serverKey)
  return {
    ok: true,
    action: 'configure_mcp',
    dryRun: false,
    serverKey: args.serverKey,
    config: previewConfig,
    ...(entry === undefined ? {} : { status: { state: entry.state, transport: entry.transport, ...(entry.reason === undefined ? {} : { reason: entry.reason }) } })
  }
}

function resolveWorkspace(explicit: string | undefined, agent: unknown, fallback: string | undefined): string | undefined {
  if (explicit !== undefined && explicit.trim() !== '') {
    const trimmed = explicit.trim()
    return isAbsolute(trimmed) ? trimmed : undefined
  }
  const cwd = (agent as { session?: { header?: { cwd?: unknown } } } | undefined)?.session?.header?.cwd
  if (typeof cwd === 'string' && isAbsolute(cwd)) return cwd
  if (fallback !== undefined && isAbsolute(fallback)) return fallback
  return undefined
}

function normalizePluginPresetIds(rawIds: readonly string[]): string[] {
  const mapped = rawIds.map(raw => {
    const trimmed = raw.trim()
    if (!trimmed.includes(':') && /^[a-z0-9@._-]+\/[a-z0-9._-]+$/i.test(trimmed)) {
      return `market:${trimmed}`
    }
    return trimmed
  })
  return stripConfigurationParentIds(parseExtensionIds(mapped))
}

async function handleManagePreset(args: z.infer<typeof ManagePresetArgsSchema>, agent: unknown, ports: MarketAssistantPorts): Promise<MarketManageOutput> {
  const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
  if (workspace === undefined) {
    return failClosed('manage_preset', 'workspace is required and must be an absolute path')
  }

  if (args.subAction === 'list') {
    const library = await ports.listPresets(workspace)
    return {
      ok: true,
      action: 'manage_preset',
      subAction: 'list',
      workspace,
      revision: library.revision,
      defaultPresetId: library.defaultPresetId,
      presets: library.presets.map(preset => ({
        id: preset.id,
        name: preset.name,
        revision: preset.revision,
        enabledCount: preset.enabledIds.length,
        enabledIds: preset.enabledIds
      }))
    }
  }

  let validName: string
  try {
    validName = parseExtensionName(args.name)
  } catch (error) {
    return failClosed('manage_preset', error instanceof Error ? error.message : String(error))
  }

  if (args.pluginIds === undefined || args.pluginIds.length === 0) {
    return failClosed('manage_preset', 'pluginIds must be a non-empty array when saving a preset')
  }

  let enabledIds: string[]
  try {
    enabledIds = normalizePluginPresetIds(args.pluginIds)
  } catch (error) {
    return failClosed('manage_preset', error instanceof Error ? error.message : String(error))
  }
  if (enabledIds.length === 0) {
    return failClosed('manage_preset', 'pluginIds must contain at least one selectable plugin or resource id')
  }

  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'manage_preset',
      subAction: 'save',
      dryRun: true,
      requiresConfirmation: true,
      workspace,
      name: validName,
      enabledIds
    }
  }

  const library = await ports.savePreset(workspace, { name: validName, enabledIds })
  const saved = library.presets.find(preset => preset.name === validName)
  return {
    ok: true,
    action: 'manage_preset',
    subAction: 'save',
    dryRun: false,
    workspace,
    revision: library.revision,
    ...(saved === undefined
      ? {}
      : {
          preset: {
            id: saved.id,
            name: saved.name,
            revision: saved.revision,
            enabledIds: [...saved.enabledIds]
          }
        })
  }
}

const MARKET_MANAGE_DESCRIPTION = [
  'Manage Agent Plugins marketplace items conversationally: search plugins (扩展), install from HTTPS sources (来源), draft/create personal Skills (技能), Commands (快捷指令), or Agents (专家), configure MCP connectors (连接器), and manage workspace presets (预设).',
  '',
  ' - All mutating actions (`install_plugin`, `create_personal_resource`, `configure_mcp`, `manage_preset` save) default to dry-run (`confirm` omitted or `false`) and return a preview requiring explicit user confirmation before setting `confirm: true`.',
  ' - `configure_mcp` never accepts literal raw secrets: use `${ENV_VAR}` placeholders in `env`, `headers`, URL query params, and CLI flags.'
].join('\n')

/** Register the cohesive `market_manage` tool on `ctx.tools` when available. */
export function mountMarketAssistantTools(ctx: Context, ports: MarketAssistantPorts): () => void {
  const tools = toolsServiceOf(ctx) as { register?(definition: unknown): () => void } | undefined
  if (typeof tools?.register !== 'function') return () => {}

  const tool = defineTool({
    name: MARKET_MANAGE_TOOL_NAME,
    description: MARKET_MANAGE_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['search', 'install_plugin', 'create_personal_resource', 'configure_mcp', 'manage_preset'],
        description: 'Operation to run.'
      },
      confirm: {
        type: 'boolean',
        description: 'Set true only after presenting the dry-run plan/preview and receiving explicit confirmation.'
      },
      query: {
        type: 'string',
        description: 'For search: keywords or capability aliases (e.g. MCP/连接器, LSP/语言引擎, Hooks/钩子, Command/快捷指令, Agent/专家, Plugin/扩展).'
      },
      capability: {
        type: 'string',
        enum: ['skills', 'commands', 'agents', 'mcp', 'lsp', 'hooks'],
        description: 'For search: filter plugins exposing this capability.'
      },
      installedOnly: {
        type: 'boolean',
        description: 'For search: restrict to installed plugins.'
      },
      sourceUrl: {
        type: 'string',
        description: 'For install_plugin: remote HTTPS repository or archive URL.'
      },
      sourceId: {
        type: 'string',
        description: 'For install_plugin: existing source identifier.'
      },
      pluginId: {
        type: 'string',
        description: 'For install_plugin: plugin identifier within the source.'
      },
      kind: {
        type: 'string',
        enum: ['skill', 'command', 'agent'],
        description: 'For create_personal_resource: personal resource kind.'
      },
      name: {
        type: 'string',
        description: 'For create_personal_resource (strict kebab-case) or manage_preset save.'
      },
      description: {
        type: 'string',
        description: 'For create_personal_resource: short summary of purpose.'
      },
      body: {
        type: 'string',
        description: 'For create_personal_resource: Markdown instruction body.'
      },
      argumentHint: {
        type: 'string',
        description: 'For create_personal_resource (command): optional argument-hint.'
      },
      model: {
        type: 'string',
        description: 'For create_personal_resource (agent): optional model name.'
      },
      provider: {
        type: 'string',
        description: 'For create_personal_resource (agent): optional provider id.'
      },
      serverKey: {
        type: 'string',
        description: 'For configure_mcp: server identifier matching ^[a-zA-Z0-9._-]+$.'
      },
      transport: {
        type: 'string',
        enum: ['stdio', 'http', 'sse'],
        description: 'For configure_mcp: server transport.'
      },
      command: {
        type: 'string',
        description: 'For configure_mcp (stdio): executable command.'
      },
      args: {
        type: 'array',
        items: { type: 'string' },
        description: 'For configure_mcp (stdio): argument array.'
      },
      url: {
        type: 'string',
        description: 'For configure_mcp (http/sse): HTTP or HTTPS endpoint URL.'
      },
      env: {
        type: 'object',
        additionalProperties: true,
        description: 'For configure_mcp: environment variables (credentials must use ${ENV_VAR}).'
      },
      headers: {
        type: 'object',
        additionalProperties: true,
        description: 'For configure_mcp (http/sse): HTTP headers (credentials must use ${ENV_VAR}).'
      },
      subAction: {
        type: 'string',
        enum: ['list', 'save'],
        description: 'For manage_preset: list or save workspace presets.'
      },
      workspace: {
        type: 'string',
        description: 'For manage_preset: absolute workspace path (defaults to current session workspace).'
      },
      pluginIds: {
        type: 'array',
        items: { type: 'string' },
        description: 'For manage_preset save: plugin or resource ids to include.'
      }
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
    isConcurrencySafe: args => args.action === 'search' || (args.action === 'manage_preset' && args.subAction === 'list'),
    async execute(args, exec) {
      const parsed = MarketManageArgsSchema.safeParse(args)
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
          case 'install_plugin':
            return await handleInstallPlugin(data, ports)
          case 'create_personal_resource':
            return await handleCreatePersonalResource(data, ports)
          case 'configure_mcp':
            return await handleConfigureMcp(data, ports)
          case 'manage_preset':
            return await handleManagePreset(data, exec.agent, ports)
        }
      } catch (error) {
        return failClosed(data.action, redactErrorMessage(error instanceof Error ? error.message : String(error)))
      }
    }
  })

  return tools.register(tool)
}
