/**
 * Conversational authoring and configuration tool (`agent_plugins_author`) for Skills,
 * Agents, Commands, Output Styles, System Instructions, Hooks, MCP Servers,
 * and LSP Servers. Loaded lazily (`deferLoading: true`) to keep base tool-schema
 * token overhead low.
 */
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'
import type { ExtensionHookRunInput, ExtensionHookRunResult, ExtensionHooksOverview } from '../../../../market-contracts/src/contracts/extension-presets.js'
import type { InstructionDeleteResult, InstructionsPayload } from '../../../../market-contracts/src/contracts/instructions.js'
import type { LspStatusPayload } from '../../../../market-contracts/src/contracts/lsp-status.js'
import type { ServerConfigPayload, UserPanelEntryWire } from '../../../../market-contracts/src/contracts/market.js'
import type { McpServerOverride } from '../../../../market-contracts/src/contracts/mcp-overrides.js'
import type { McpStatusPayload } from '../../../../market-contracts/src/contracts/mcp-status.js'
import type { OutputStylesPayload } from '../../../../market-contracts/src/contracts/output-styles.js'
import { USER_HOOK_EVENTS, USER_HOOK_LIMITS, type UserHookEvent, type UserHookSaveRequest } from '../../../../market-contracts/src/contracts/user-hooks.js'
import type { LspServerTable } from '../../../../market-contracts/src/ports/ports.js'
import { redactMcpConfig, redactUrl } from '../../../../market-contracts/src/redaction.js'
import { parseLspServers } from '../../../../market-catalog/src/index.js'
import type { PanelResourceStore } from '../../application/panel-resources.js'
import { entryDocumentPath, serializeFrontmatter, userEntryDir } from '../../application/panels/user-store.js'
import {
  buildMarkdownResource,
  failClosed,
  maskToolText,
  resolveSessionId,
  resolveWorkspace,
  validateMarkdownResource,
  validateMarkdownResourceName,
  type MarketJson,
  type MarketToolOutput
} from './market-assistant-tools.js'
import { toolsServiceOf } from './tool-registry-observer.js'

export const AGENT_PLUGINS_AUTHOR_TOOL_NAME = 'agent_plugins_author'

const DIRECT_LSP_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/
const DIRECT_MCP_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/
const INSTRUCTION_SCOPES = ['user-global', 'agents-global', 'project'] as const
const INSTRUCTION_CANDIDATES = ['AGENTS.md', 'AGENTS.override.md', 'CLAUDE.md'] as const

/** Host ports required by the conversational `agent_plugins_author` tool. */
export interface MarketAuthorPorts {
  agentsRoot?: string
  defaultWorkspace?: string
  panels: Record<'skills' | 'commands' | 'agents', Pick<PanelResourceStore, 'list' | 'get' | 'create' | 'update' | 'remove'>>
  notifyPanelsChanged(): Promise<void>
  outputStyles(workspace: string): Promise<OutputStylesPayload>
  selectOutputStyle(workspace: string, styleId: string): Promise<unknown>
  saveUserOutputStyle(workspace: string, name: string, description: string, body: string): Promise<void>
  removeUserOutputStyle(workspace: string, name: string): Promise<void>
  readInstructions(workspace: string, scope: 'all' | 'user'): Promise<InstructionsPayload>
  saveInstruction(workspace: string, input: Record<string, unknown>): Promise<void>
  deleteInstruction(workspace: string, input: Record<string, unknown>): Promise<InstructionDeleteResult>
  readHooksOverview(): Promise<ExtensionHooksOverview>
  appendUserHook(entry: UserHookSaveRequest & { event: UserHookEvent }): Promise<string>
  runHookDryRun(input: ExtensionHookRunInput): Promise<ExtensionHookRunResult>
  mcpStatus(installedOnly?: boolean): Promise<McpStatusPayload>
  serverConfig(kind: 'mcp' | 'lsp', id: string): Promise<ServerConfigPayload>
  saveServerConfig(kind: 'mcp' | 'lsp', id: string, config: unknown, policy?: unknown): Promise<void>
  validateMcpServer(name: string, config: unknown): Promise<void>
  addMcpServer(name: string, config: unknown): Promise<void>
  removeMcpServer(name: string): Promise<void>
  setMcpOverride(sourceId: string, suiteId: string, serverKey: string, override: McpServerOverride | null): Promise<void>
  setMcpServerEnabled(suiteKey: string, serverKey: string, enabled: boolean): Promise<void>
  setMcpServerToolEnabled(suiteKey: string, serverKey: string, tool: string, enabled: boolean): Promise<void>
  restartMcpServer(serverName: string): Promise<void>
  probeMcpServer(serverName: string): Promise<Record<string, unknown>>
  lspStatus(installedOnly?: boolean): Promise<LspStatusPayload>
  lspServers(): Promise<LspServerTable>
  addLspServer(name: string, config: unknown): Promise<void>
  setLspServerEnabled(id: string, enabled: boolean): Promise<void>
  restartLspServers(id?: string): Promise<void>
  removeDirectLspServer(name: string): Promise<void>
}

const ListArgsSchema = z.object({
  action: z.literal('list'),
  kind: z.enum(['skills', 'agents', 'commands', 'output_styles', 'instructions', 'hooks', 'mcp', 'lsp']),
  workspace: z.string().optional(),
  installedOnly: z.boolean().optional()
})

const GetArgsSchema = z.object({
  action: z.literal('get'),
  kind: z.enum(['skills', 'agents', 'commands', 'output_styles', 'mcp', 'lsp']),
  idOrName: z.string().min(1),
  workspace: z.string().optional()
})

const UpsertMarkdownArgsSchema = z.object({
  action: z.literal('upsert_markdown'),
  kind: z.enum(['skills', 'agents', 'commands', 'output_styles']),
  mode: z.enum(['create', 'update']),
  name: z.string().min(1),
  description: z.string().optional(),
  body: z.string().optional(),
  argumentHint: z.string().optional(),
  model: z.string().optional(),
  provider: z.string().optional(),
  tools: z.union([z.string(), z.array(z.string())]).optional(),
  disabled: z.boolean().optional(),
  rawMarkdown: z.string().optional(),
  workspace: z.string().optional(),
  confirm: z.boolean().optional()
})

const DeleteMarkdownArgsSchema = z.object({
  action: z.literal('delete_markdown'),
  kind: z.enum(['skills', 'agents', 'commands', 'output_styles']),
  name: z.string().min(1),
  workspace: z.string().optional(),
  confirm: z.boolean().optional()
})

const SelectOutputStyleArgsSchema = z.object({
  action: z.literal('select_output_style'),
  styleId: z.string(),
  workspace: z.string().optional(),
  confirm: z.boolean().optional()
})

const InstructionArgsSchema = z.object({
  action: z.literal('instruction'),
  subAction: z.enum(['save', 'delete']),
  scope: z.enum(INSTRUCTION_SCOPES),
  directory: z.string().min(1),
  candidate: z.enum(INSTRUCTION_CANDIDATES),
  content: z.string().optional(),
  workspace: z.string().optional(),
  confirm: z.boolean().optional()
})

const HookArgsSchema = z.object({
  action: z.literal('hook'),
  subAction: z.enum(['append', 'dry_run']),
  event: z.enum(USER_HOOK_EVENTS),
  matcher: z.string().optional(),
  command: z.string().optional(),
  sourceId: z.string().optional(),
  suiteId: z.string().optional(),
  hookIndex: z.number().int().nonnegative().optional(),
  confirm: z.boolean().optional()
})

const McpArgsSchema = z.object({
  action: z.literal('mcp'),
  subAction: z.enum(['probe', 'add_direct', 'delete_direct', 'save_override', 'set_enabled', 'set_tool', 'restart']),
  id: z.string().optional(),
  name: z.string().optional(),
  suiteKey: z.string().optional(),
  serverKey: z.string().optional(),
  serverName: z.string().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  policy: z.record(z.string(), z.unknown()).optional(),
  tool: z.string().optional(),
  enabled: z.boolean().optional(),
  confirm: z.boolean().optional()
})

const LspArgsSchema = z.object({
  action: z.literal('lsp'),
  subAction: z.enum(['add_direct', 'save_config', 'set_enabled', 'restart', 'delete_direct']),
  id: z.string().optional(),
  name: z.string().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
  confirm: z.boolean().optional()
})

const AgentPluginsAuthorArgsSchema = z.discriminatedUnion('action', [
  ListArgsSchema,
  GetArgsSchema,
  UpsertMarkdownArgsSchema,
  DeleteMarkdownArgsSchema,
  SelectOutputStyleArgsSchema,
  InstructionArgsSchema,
  HookArgsSchema,
  McpArgsSchema,
  LspArgsSchema
])

function hasControlChars(text: string): boolean {
  return Array.from(text).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
}

function splitSuiteKey(suiteKey: string): { sourceId: string; suiteId: string } | undefined {
  const index = suiteKey.indexOf('/')
  if (index <= 0 || index === suiteKey.length - 1) return undefined
  return { sourceId: suiteKey.slice(0, index), suiteId: suiteKey.slice(index + 1) }
}

function parsePluginMcpId(id: string): { suiteKey: string; sourceId: string; suiteId: string; serverKey: string } | undefined {
  if (!id.startsWith('plugin:')) return undefined
  const rest = id.slice('plugin:'.length)
  const lastSlash = rest.lastIndexOf('/')
  if (lastSlash <= 0 || lastSlash === rest.length - 1) return undefined
  const suiteKey = rest.slice(0, lastSlash)
  const serverKey = rest.slice(lastSlash + 1)
  const split = splitSuiteKey(suiteKey)
  if (split === undefined) return undefined
  return { suiteKey, ...split, serverKey }
}

function hostManagedMcpError(action: string, subAction: string): MarketToolOutput {
  return failClosed(
    action,
    'Host-managed MCP servers are owned by the host and are read-only here; manage personal MCP servers in the plugin with mcp add_direct/delete_direct or save_override (stored in ~/.agents/mcp.json).',
    {
      subAction,
      code: 'host-managed-mcp',
      guidance: {
        owner: 'host-mcp-manager',
        personalMcpFile: '~/.agents/mcp.json',
        personalMcpFormat: 'plugin:@user-mcp/user-mcp/<serverName>'
      }
    }
  )
}

function sanitizePanelEntrySummary(entry: UserPanelEntryWire): { [key: string]: MarketJson } {
  const validationError = entry.metadata['validationError']
  return {
    ...(entry.id === undefined ? {} : { id: entry.id }),
    name: entry.name,
    origin: entry.origin,
    description: entry.translatedDescription ?? entry.description,
    disabled: entry.disabled,
    ...(entry.suiteName === undefined ? {} : { suiteName: entry.suiteName }),
    ...(typeof validationError === 'string' ? { validationError: maskToolText(validationError) } : {})
  }
}

async function handleList(args: z.infer<typeof ListArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  if (args.kind === 'skills' || args.kind === 'agents' || args.kind === 'commands') {
    const entries = await ports.panels[args.kind].list()
    return {
      ok: true,
      action: 'list',
      kind: args.kind,
      count: entries.length,
      entries: entries.map(sanitizePanelEntrySummary)
    }
  }

  if (args.kind === 'output_styles') {
    const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
    if (workspace === undefined) return failClosed('list', 'workspace is required and must be an absolute path')
    const payload = await ports.outputStyles(workspace)
    return {
      ok: true,
      action: 'list',
      kind: 'output_styles',
      workspace: maskToolText(payload.workspace),
      selected: payload.selected,
      styles: payload.styles.map(s => ({
        id: s.id,
        label: s.label,
        description: s.description,
        source: s.source,
        ...(s.suiteKey === undefined ? {} : { suiteKey: s.suiteKey }),
        ...(s.suiteName === undefined ? {} : { suiteName: s.suiteName })
      }))
    }
  }

  if (args.kind === 'instructions') {
    const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
    if (workspace === undefined) return failClosed('list', 'workspace is required and must be an absolute path')
    const payload = await ports.readInstructions(workspace, 'all')
    return {
      ok: true,
      action: 'list',
      kind: 'instructions',
      available: payload.available,
      ...(payload.reason === undefined ? {} : { reason: maskToolText(payload.reason) }),
      ...(payload.error === undefined ? {} : { error: maskToolText(payload.error) }),
      budget: payload.budget,
      maxSourceBytes: payload.maxSourceBytes,
      total: payload.total,
      rows: payload.rows.map(row => ({
        scope: row.scope,
        directory: row.directory,
        candidate: row.candidate,
        displayPath: row.displayPath,
        exists: row.exists,
        status: row.status,
        ...(row.size === undefined ? {} : { size: row.size }),
        ...(row.duplicateOf === undefined ? {} : { duplicateOf: row.duplicateOf }),
        ...(row.originalBytes === undefined ? {} : { originalBytes: row.originalBytes }),
        ...(row.includedBytes === undefined ? {} : { includedBytes: row.includedBytes })
      }))
    }
  }

  if (args.kind === 'hooks') {
    const overview = await ports.readHooksOverview()
    return {
      ok: true,
      action: 'list',
      kind: 'hooks',
      count: overview.rows.length,
      rows: overview.rows.map(row => ({
        id: row.id,
        name: row.name,
        source: row.source,
        available: row.available,
        ...(row.description === undefined ? {} : { description: row.description }),
        detail: redactMcpConfig(row.detail) as MarketJson
      }))
    }
  }

  if (args.kind === 'mcp') {
    const status = await ports.mcpStatus(args.installedOnly === true)
    return {
      ok: true,
      action: 'list',
      kind: 'mcp',
      backend: status.backend ?? 'host',
      totals: status.totals,
      entries: status.entries.map(entry => ({
        id: entry.id,
        name: entry.name,
        kind: entry.kind,
        hostManaged: entry.hostManaged === true,
        state: entry.state,
        transport: entry.transport,
        toolCount: entry.tools.length,
        tools: entry.tools.map(t => t.name),
        ...(entry.toolLoading === undefined ? {} : { toolLoading: entry.toolLoading }),
        ...(entry.userDisabledTools === undefined ? {} : { userDisabledTools: entry.userDisabledTools }),
        ...(entry.endpoint === undefined ? {} : { endpoint: redactUrl(entry.endpoint) }),
        ...(entry.reason === undefined ? {} : { reason: maskToolText(entry.reason) }),
        ...(entry.config === undefined ? {} : { config: redactMcpConfig(entry.config) as MarketJson })
      }))
    }
  }

  // lsp
  const status = await ports.lspStatus(args.installedOnly === true)
  return {
    ok: true,
    action: 'list',
    kind: 'lsp',
    totals: status.totals,
    entries: status.entries.map(entry => ({
      id: entry.id,
      serverKey: entry.serverKey,
      suiteId: entry.suiteId,
      suiteName: entry.suiteName,
      kind: entry.kind,
      state: entry.state,
      command: entry.command,
      args: entry.args,
      extensions: entry.extensions,
      ...(entry.reason === undefined ? {} : { reason: maskToolText(entry.reason) })
    })),
    ...(status.legacySeam === undefined
      ? {}
      : {
          legacySeam: {
            profile: status.legacySeam.profile,
            restartRequired: status.legacySeam.restartRequired,
            summary: maskToolText(status.legacySeam.summary)
          }
        })
  }
}

async function resolvePanelEntry(store: Pick<PanelResourceStore, 'list' | 'get'>, idOrName: string): Promise<UserPanelEntryWire | undefined> {
  const direct = await store.get(idOrName)
  if (direct !== undefined) return direct
  if (idOrName.startsWith('[')) return undefined
  const matches = (await store.list()).filter(entry => entry.name === idOrName)
  if (matches.length === 1) return store.get(matches[0]!.id ?? matches[0]!.name)
  if (matches.length > 1) {
    throw new Error(`multiple entries named "${idOrName}" found; pass exact id`)
  }
  return undefined
}

async function handleGet(args: z.infer<typeof GetArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  const target = args.idOrName.trim()
  if (args.kind === 'skills' || args.kind === 'agents' || args.kind === 'commands') {
    const entry = await resolvePanelEntry(ports.panels[args.kind], target)
    if (entry === undefined) return failClosed('get', `${args.kind} entry "${target}" not found`)
    return {
      ok: true,
      action: 'get',
      kind: args.kind,
      entry: {
        ...sanitizePanelEntrySummary(entry),
        metadata: redactMcpConfig(entry.metadata) as MarketJson,
        content: entry.content ?? ''
      }
    }
  }

  if (args.kind === 'output_styles') {
    const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
    if (workspace === undefined) return failClosed('get', 'workspace is required and must be an absolute path')
    const payload = await ports.outputStyles(workspace)
    const matched = payload.styles.find(s => s.id === target) ?? payload.styles.find(s => s.label === target)
    if (matched === undefined) return failClosed('get', `output style "${target}" not found`)
    return {
      ok: true,
      action: 'get',
      kind: 'output_styles',
      selected: payload.selected === matched.id,
      style: {
        id: matched.id,
        label: matched.label,
        description: matched.description,
        body: matched.body,
        source: matched.source,
        ...(matched.suiteKey === undefined ? {} : { suiteKey: matched.suiteKey }),
        ...(matched.suiteName === undefined ? {} : { suiteName: matched.suiteName })
      }
    }
  }

  if (args.kind === 'mcp') {
    if (target.startsWith('host:')) {
      return hostManagedMcpError('get', 'mcp')
    }
    const payload = await ports.serverConfig('mcp', target)
    return {
      ok: true,
      action: 'get',
      kind: 'mcp',
      id: payload.id,
      key: payload.key,
      editable: payload.editable,
      config: redactMcpConfig(payload.config) as MarketJson,
      ...(payload.policy === undefined ? {} : { policy: redactMcpConfig(payload.policy) as MarketJson })
    }
  }

  // lsp
  const payload = await ports.serverConfig('lsp', target)
  return {
    ok: true,
    action: 'get',
    kind: 'lsp',
    id: payload.id,
    key: payload.key,
    editable: payload.editable,
    config: redactMcpConfig(payload.config) as MarketJson
  }
}

async function handleUpsertMarkdown(args: z.infer<typeof UpsertMarkdownArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  const nameError = validateMarkdownResourceName(args.kind, args.name)
  if (nameError !== undefined) return failClosed('upsert_markdown', nameError)

  if (args.kind === 'output_styles') {
    const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
    if (workspace === undefined) return failClosed('upsert_markdown', 'workspace is required and must be an absolute path')
    const payload = await ports.outputStyles(workspace)
    const existing = payload.styles.find(s => s.id === `user:${args.name}`)
    if (args.mode === 'create' && existing !== undefined) {
      return failClosed('upsert_markdown', `output style "${args.name}" already exists`)
    }
    if (args.mode === 'update' && existing === undefined) {
      return failClosed('upsert_markdown', `user output style "${args.name}" not found`)
    }
    const body = args.body?.trim()
    if (!body) return failClosed('upsert_markdown', 'output style requires a non-empty body')
    const description = (args.description ?? existing?.description ?? '').trim()
    if (!description) return failClosed('upsert_markdown', 'output style requires a non-empty description')

    const previewMarkdown = `${serializeFrontmatter({ description })}\n${body}\n`
    const targetPath = join(ports.agentsRoot ?? join('~', '.agents'), 'output-styles', `${args.name}.md`)
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'upsert_markdown',
        kind: 'output_styles',
        mode: args.mode,
        dryRun: true,
        requiresConfirmation: true,
        name: args.name,
        targetPath,
        previewMarkdown
      }
    }
    await ports.saveUserOutputStyle(workspace, args.name, description, body)
    return { ok: true, action: 'upsert_markdown', kind: 'output_styles', mode: args.mode, dryRun: false, name: args.name, targetPath }
  }

  // skills / agents / commands
  const store = ports.panels[args.kind]
  const existing = await store.get(args.name)
  const existingUser = existing !== undefined && existing.origin === 'user' ? existing : undefined
  if (args.mode === 'create' && existingUser !== undefined) {
    return failClosed('upsert_markdown', `${args.kind} "${args.name}" already exists`)
  }
  if (args.mode === 'update' && existingUser === undefined) {
    return failClosed('upsert_markdown', `user ${args.kind} "${args.name}" not found`)
  }

  let markdown: string
  if (args.rawMarkdown !== undefined && args.rawMarkdown.trim() !== '') {
    markdown = args.rawMarkdown.endsWith('\n') ? args.rawMarkdown : `${args.rawMarkdown}\n`
  } else {
    const description = (args.description ?? existingUser?.description ?? '').trim()
    const body = (args.body ?? existingUser?.content ?? '').trim()
    if (!description) return failClosed('upsert_markdown', `${args.kind} requires a non-empty description`)
    if (!body) return failClosed('upsert_markdown', `${args.kind} requires a non-empty body`)
    markdown = buildMarkdownResource({
      kind: args.kind,
      name: args.name,
      description,
      body,
      ...(args.argumentHint === undefined ? {} : { argumentHint: args.argumentHint }),
      ...(args.model === undefined ? {} : { model: args.model }),
      ...(args.provider === undefined ? {} : { provider: args.provider }),
      ...(args.tools === undefined ? {} : { tools: args.tools }),
      ...(args.disabled === undefined ? {} : { disabled: args.disabled })
    })
  }

  const validationError = validateMarkdownResource(args.kind, markdown)
  if (validationError !== undefined) return failClosed('upsert_markdown', validationError)

  const root = ports.agentsRoot ?? join('~', '.agents')
  const targetPath = existingUser?.path ?? entryDocumentPath(userEntryDir(root, args.kind), args.name, 'file')
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'upsert_markdown',
      kind: args.kind,
      mode: args.mode,
      dryRun: true,
      requiresConfirmation: true,
      name: args.name,
      targetPath,
      previewMarkdown: markdown
    }
  }

  if (args.mode === 'create') {
    const created = await store.create(args.name, markdown)
    await ports.notifyPanelsChanged()
    return { ok: true, action: 'upsert_markdown', kind: args.kind, mode: 'create', dryRun: false, name: created.name, targetPath: created.path }
  }
  await store.update(args.name, markdown)
  await ports.notifyPanelsChanged()
  return { ok: true, action: 'upsert_markdown', kind: args.kind, mode: 'update', dryRun: false, name: args.name, targetPath }
}

async function handleDeleteMarkdown(args: z.infer<typeof DeleteMarkdownArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  const nameError = validateMarkdownResourceName(args.kind, args.name)
  if (nameError !== undefined) return failClosed('delete_markdown', nameError)

  if (args.kind === 'output_styles') {
    const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
    if (workspace === undefined) return failClosed('delete_markdown', 'workspace is required and must be an absolute path')
    const payload = await ports.outputStyles(workspace)
    if (!payload.styles.some(s => s.id === `user:${args.name}`)) {
      return failClosed('delete_markdown', `user output style "${args.name}" not found`)
    }
    const targetPath = join(ports.agentsRoot ?? join('~', '.agents'), 'output-styles', `${args.name}.md`)
    if (args.confirm !== true) {
      return { ok: true, action: 'delete_markdown', kind: 'output_styles', dryRun: true, requiresConfirmation: true, name: args.name, targetPath }
    }
    await ports.removeUserOutputStyle(workspace, args.name)
    return { ok: true, action: 'delete_markdown', kind: 'output_styles', dryRun: false, name: args.name, targetPath }
  }

  const existing = await ports.panels[args.kind].get(args.name)
  if (existing === undefined || existing.origin !== 'user') {
    return failClosed('delete_markdown', `user ${args.kind} "${args.name}" not found`)
  }
  if (args.confirm !== true) {
    return { ok: true, action: 'delete_markdown', kind: args.kind, dryRun: true, requiresConfirmation: true, name: args.name, targetPath: existing.path }
  }
  await ports.panels[args.kind].remove(args.name)
  await ports.notifyPanelsChanged()
  return { ok: true, action: 'delete_markdown', kind: args.kind, dryRun: false, name: args.name, targetPath: existing.path }
}

async function handleSelectOutputStyle(args: z.infer<typeof SelectOutputStyleArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
  if (workspace === undefined) return failClosed('select_output_style', 'workspace is required and must be an absolute path')
  const payload = await ports.outputStyles(workspace)
  if (args.styleId !== '' && !payload.styles.some(s => s.id === args.styleId)) {
    return failClosed('select_output_style', `unknown output style "${args.styleId}"`)
  }
  if (args.confirm !== true) {
    return { ok: true, action: 'select_output_style', dryRun: true, requiresConfirmation: true, workspace, styleId: args.styleId }
  }
  await ports.selectOutputStyle(workspace, args.styleId)
  return { ok: true, action: 'select_output_style', dryRun: false, workspace, styleId: args.styleId }
}

async function handleInstruction(args: z.infer<typeof InstructionArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  const workspace = resolveWorkspace(args.workspace, agent, ports.defaultWorkspace)
  if (workspace === undefined) return failClosed('instruction', 'workspace is required and must be an absolute path')
  if (args.directory.includes('..')) return failClosed('instruction', 'directory must not contain ".."')

  const chain = await ports.readInstructions(workspace, 'all')
  if (!chain.available) return failClosed('instruction', chain.reason ?? 'instruction chain is unavailable')
  const normalizedDir = args.directory.replace(/\\/g, '/')
  const row = chain.rows.find(candidate => candidate.scope === args.scope && candidate.candidate === args.candidate && candidate.directory.replace(/\\/g, '/') === normalizedDir)
  if (row === undefined) {
    return failClosed('instruction', `${args.scope} ${args.directory} ${args.candidate} is not a candidate in this workspace's instruction chain`)
  }

  if (args.subAction === 'save') {
    if (typeof args.content !== 'string') return failClosed('instruction', 'subAction "save" requires string content')
    const bytes = Buffer.byteLength(args.content, 'utf8')
    if (bytes > chain.maxSourceBytes) {
      return failClosed('instruction', `${args.candidate} is ${bytes} bytes, over the ${chain.maxSourceBytes} byte per-file limit`)
    }
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'instruction',
        subAction: 'save',
        dryRun: true,
        requiresConfirmation: true,
        scope: row.scope,
        directory: row.directory,
        candidate: row.candidate,
        displayPath: row.displayPath,
        overwritesExisting: row.exists,
        bytes
      }
    }
    await ports.saveInstruction(workspace, { scope: row.scope, directory: row.directory, candidate: row.candidate, text: args.content })
    return {
      ok: true,
      action: 'instruction',
      subAction: 'save',
      dryRun: false,
      scope: row.scope,
      directory: row.directory,
      candidate: row.candidate,
      displayPath: row.displayPath,
      bytes
    }
  }

  // delete
  if (!row.exists) return failClosed('instruction', `${row.displayPath} does not exist`)
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'instruction',
      subAction: 'delete',
      dryRun: true,
      requiresConfirmation: true,
      scope: row.scope,
      directory: row.directory,
      candidate: row.candidate,
      displayPath: row.displayPath
    }
  }
  const result = await ports.deleteInstruction(workspace, { scope: row.scope, directory: row.directory, candidate: row.candidate })
  return {
    ok: true,
    action: 'instruction',
    subAction: 'delete',
    dryRun: false,
    scope: row.scope,
    directory: row.directory,
    candidate: row.candidate,
    displayPath: row.displayPath,
    aliases: result.aliases,
    targetIsLink: result.targetIsLink
  }
}

async function handleHook(args: z.infer<typeof HookArgsSchema>, agent: unknown, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  if (args.subAction === 'append') {
    const command = args.command?.trim() ?? ''
    if (!command || command.length > USER_HOOK_LIMITS.commandChars || hasControlChars(command)) {
      return failClosed('hook', `command must be 1-${USER_HOOK_LIMITS.commandChars} chars without control characters`)
    }
    const matcher = args.matcher?.trim()
    if (matcher !== undefined && (matcher.length > USER_HOOK_LIMITS.matcherChars || hasControlChars(matcher))) {
      return failClosed('hook', `matcher must be <= ${USER_HOOK_LIMITS.matcherChars} chars without control characters`)
    }
    const entry: UserHookSaveRequest & { event: UserHookEvent } = {
      event: args.event,
      command,
      ...(matcher ? { matcher } : {})
    }
    const targetPath = join(ports.agentsRoot ?? join('~', '.agents'), 'hooks', 'hooks.json')
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'hook',
        subAction: 'append',
        dryRun: true,
        requiresConfirmation: true,
        targetPath,
        entry: { event: entry.event, command: entry.command, ...(entry.matcher === undefined ? {} : { matcher: entry.matcher }) }
      }
    }
    const writtenPath = await ports.appendUserHook(entry)
    return { ok: true, action: 'hook', subAction: 'append', dryRun: false, targetPath: writtenPath, event: entry.event }
  }

  // dry_run
  const sourceId = args.sourceId?.trim()
  const suiteId = args.suiteId?.trim()
  if (!sourceId || !suiteId || args.hookIndex === undefined) {
    return failClosed('hook', 'subAction "dry_run" requires sourceId, suiteId, event, and hookIndex')
  }
  const sessionId = resolveSessionId(undefined, agent)
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'hook',
      subAction: 'dry_run',
      dryRun: true,
      requiresConfirmation: true,
      declaration: { sourceId, suiteId, event: args.event, hookIndex: args.hookIndex, ...(sessionId === undefined ? {} : { sessionId }) }
    }
  }
  const result = await ports.runHookDryRun({
    sourceId,
    suiteId,
    event: args.event,
    hookIndex: args.hookIndex,
    ...(sessionId === undefined ? {} : { sessionId })
  })
  return {
    ok: true,
    action: 'hook',
    subAction: 'dry_run',
    dryRun: false,
    result: {
      cwd: maskToolText(result.cwd),
      ...(result.exitCode === undefined ? {} : { exitCode: result.exitCode }),
      stdout: maskToolText(result.stdout),
      stderr: maskToolText(result.stderr),
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      truncated: result.truncated,
      ...(result.error === undefined ? {} : { error: maskToolText(result.error) })
    }
  }
}

async function resolveMcpServerName(args: z.infer<typeof McpArgsSchema>, ports: MarketAuthorPorts): Promise<string | undefined> {
  if (args.serverName?.trim()) return args.serverName.trim()
  const target = args.id?.trim() || args.name?.trim()
  if (!target) return undefined
  if (target.startsWith('host:')) return target.slice('host:'.length)
  const status = await ports.mcpStatus()
  return status.entries.find(e => e.id === target || e.name === target || e.serverKey === target)?.name
}

async function handleMcp(args: z.infer<typeof McpArgsSchema>, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  if (args.subAction === 'probe') {
    const serverName = await resolveMcpServerName(args, ports)
    if (!serverName) return failClosed('mcp', 'subAction "probe" requires serverName or valid server id')
    const result = await ports.probeMcpServer(serverName)
    return {
      ok: true,
      action: 'mcp',
      subAction: 'probe',
      serverName,
      result: redactMcpConfig(result) as MarketJson
    }
  }

  if (args.subAction === 'restart') {
    const serverName = await resolveMcpServerName(args, ports)
    if (!serverName) return failClosed('mcp', 'subAction "restart" requires serverName or valid server id')
    if (args.confirm !== true) {
      return { ok: true, action: 'mcp', subAction: 'restart', dryRun: true, requiresConfirmation: true, serverName }
    }
    await ports.restartMcpServer(serverName)
    return { ok: true, action: 'mcp', subAction: 'restart', dryRun: false, serverName }
  }

  if (args.subAction === 'add_direct') {
    const name = args.name?.trim() ?? ''
    if (!DIRECT_MCP_NAME.test(name)) return failClosed('mcp', 'invalid MCP server name')
    if (args.config === undefined) return failClosed('mcp', 'subAction "add_direct" requires config')
    const invalid = await validateMcpConfigFailClosed(name, args.config, ports)
    if (invalid !== undefined) return failClosed('mcp', invalid)
    const status = await ports.mcpStatus()
    if (status.entries.some(entry => entry.managed === true && entry.serverKey === name)) {
      return failClosed('mcp', `MCP server "${name}" already exists in ~/.agents/mcp.json`)
    }
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'mcp',
        subAction: 'add_direct',
        dryRun: true,
        requiresConfirmation: true,
        name,
        config: redactMcpConfig(args.config) as MarketJson
      }
    }
    await ports.addMcpServer(name, args.config)
    return { ok: true, action: 'mcp', subAction: 'add_direct', dryRun: false, id: `plugin:@user-mcp/user-mcp/${name}`, name }
  }

  if (args.subAction === 'delete_direct') {
    const raw = (args.name ?? args.serverKey ?? args.id ?? '').trim()
    const prefix = 'plugin:@user-mcp/user-mcp/'
    const name = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw
    if (name === '') return failClosed('mcp', 'subAction "delete_direct" requires name or id')
    const status = await ports.mcpStatus()
    if (!status.entries.some(entry => entry.managed === true && entry.serverKey === name)) {
      return failClosed('mcp', `personal MCP server "${name}" not found`)
    }
    if (args.confirm !== true) {
      return { ok: true, action: 'mcp', subAction: 'delete_direct', dryRun: true, requiresConfirmation: true, name, id: `plugin:@user-mcp/user-mcp/${name}` }
    }
    await ports.removeMcpServer(name)
    return { ok: true, action: 'mcp', subAction: 'delete_direct', dryRun: false, name, id: `plugin:@user-mcp/user-mcp/${name}` }
  }

  const id = args.id?.trim()
  if (id?.startsWith('host:')) return hostManagedMcpError('mcp', args.subAction)

  const directName = args.name?.trim()
  const parsedId = id ? parsePluginMcpId(id) : undefined
  const suiteKey = args.suiteKey?.trim() || parsedId?.suiteKey || (directName !== undefined && id === undefined ? '@user-mcp/user-mcp' : undefined)
  const serverKey = args.serverKey?.trim() || parsedId?.serverKey || (directName !== undefined && id === undefined ? directName : undefined)
  const split = suiteKey ? splitSuiteKey(suiteKey) : undefined
  const resolvedId = id || (suiteKey && serverKey ? `plugin:${suiteKey}/${serverKey}` : undefined)

  if (args.subAction === 'save_override') {
    if (!resolvedId) return failClosed('mcp', 'subAction "save_override" requires id or suiteKey/serverKey; use "add_direct" for a new personal MCP server')
    if (args.config === undefined && args.policy === undefined) {
      return failClosed('mcp', 'subAction "save_override" requires config and/or policy')
    }
    // Verify the target server is a managed plugin MCP server before preview/write.
    const current = await ports.serverConfig('mcp', resolvedId)
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'mcp',
        subAction: 'save_override',
        dryRun: true,
        requiresConfirmation: true,
        id: current.id,
        key: current.key,
        ...(args.config === undefined ? {} : { config: redactMcpConfig(args.config) as MarketJson }),
        ...(args.policy === undefined ? {} : { policy: redactMcpConfig(args.policy) as MarketJson }),
        note: 'Use ${credential:REF} placeholders for sensitive tokens/headers rather than raw secrets.'
      }
    }
    if (args.config !== undefined) {
      await ports.saveServerConfig('mcp', current.id, args.config, args.policy)
    } else if (split !== undefined && serverKey !== undefined && args.policy !== undefined) {
      await ports.setMcpOverride(split.sourceId, split.suiteId, serverKey, args.policy)
    } else {
      return failClosed('mcp', 'unable to resolve suiteKey/serverKey for policy-only override')
    }
    return { ok: true, action: 'mcp', subAction: 'save_override', dryRun: false, id: current.id }
  }

  if (!suiteKey || !serverKey) {
    return failClosed('mcp', `subAction "${args.subAction}" requires suiteKey and serverKey (or plugin:<source>/<suite>/<server> id)`)
  }

  if (args.subAction === 'set_enabled') {
    if (typeof args.enabled !== 'boolean') return failClosed('mcp', 'subAction "set_enabled" requires boolean enabled')
    if (args.confirm !== true) {
      return { ok: true, action: 'mcp', subAction: 'set_enabled', dryRun: true, requiresConfirmation: true, suiteKey, serverKey, enabled: args.enabled }
    }
    await ports.setMcpServerEnabled(suiteKey, serverKey, args.enabled)
    return { ok: true, action: 'mcp', subAction: 'set_enabled', dryRun: false, suiteKey, serverKey, enabled: args.enabled }
  }

  // set_tool
  const toolName = args.tool?.trim()
  if (!toolName || typeof args.enabled !== 'boolean') {
    return failClosed('mcp', 'subAction "set_tool" requires tool and boolean enabled')
  }
  if (args.confirm !== true) {
    return { ok: true, action: 'mcp', subAction: 'set_tool', dryRun: true, requiresConfirmation: true, suiteKey, serverKey, tool: toolName, enabled: args.enabled }
  }
  await ports.setMcpServerToolEnabled(suiteKey, serverKey, toolName, args.enabled)
  return { ok: true, action: 'mcp', subAction: 'set_tool', dryRun: false, suiteKey, serverKey, tool: toolName, enabled: args.enabled }
}

async function validateMcpConfigFailClosed(name: string, config: unknown, ports: MarketAuthorPorts): Promise<string | undefined> {
  try {
    await ports.validateMcpServer(name, config)
    return undefined
  } catch (error) {
    return `invalid MCP configuration: ${error instanceof Error ? error.message : String(error)}`
  }
}

function validateLspConfigFailClosed(key: string, config: unknown): string | undefined {
  const errors: string[] = []
  const specs = parseLspServers({ [key]: config }, errors)
  if (errors.length > 0 || specs[key] === undefined) {
    return `invalid LSP configuration: ${errors.join('; ') || 'rejected'}`
  }
  return undefined
}

async function handleLsp(args: z.infer<typeof LspArgsSchema>, ports: MarketAuthorPorts): Promise<MarketToolOutput> {
  if (args.subAction === 'restart') {
    const id = args.id?.trim() || undefined
    if (args.confirm !== true) {
      return { ok: true, action: 'lsp', subAction: 'restart', dryRun: true, requiresConfirmation: true, ...(id === undefined ? { all: true } : { id }) }
    }
    await ports.restartLspServers(id)
    return { ok: true, action: 'lsp', subAction: 'restart', dryRun: false, ...(id === undefined ? { all: true } : { id }) }
  }

  if (args.subAction === 'add_direct') {
    const name = args.name?.trim() ?? ''
    if (!DIRECT_LSP_NAME.test(name)) return failClosed('lsp', 'invalid LSP server name')
    if (args.config === undefined) return failClosed('lsp', 'subAction "add_direct" requires config')
    const invalid = validateLspConfigFailClosed(name, args.config)
    if (invalid !== undefined) return failClosed('lsp', invalid)
    const existing = await ports.lspServers()
    if (Object.hasOwn(existing, name)) return failClosed('lsp', `LSP server "${name}" already exists`)
    if (args.confirm !== true) {
      return {
        ok: true,
        action: 'lsp',
        subAction: 'add_direct',
        dryRun: true,
        requiresConfirmation: true,
        name,
        config: redactMcpConfig(args.config) as MarketJson
      }
    }
    await ports.addLspServer(name, args.config)
    return { ok: true, action: 'lsp', subAction: 'add_direct', dryRun: false, id: `direct/${name}`, name }
  }

  if (args.subAction === 'delete_direct') {
    const raw = args.name?.trim() || args.id?.trim() || ''
    const name = raw.startsWith('direct/') ? raw.slice('direct/'.length) : raw
    if (!DIRECT_LSP_NAME.test(name)) return failClosed('lsp', 'invalid LSP server name')
    const existing = await ports.lspServers()
    if (!Object.hasOwn(existing, name)) return failClosed('lsp', `direct LSP server "${name}" not found`)
    if (args.confirm !== true) {
      return { ok: true, action: 'lsp', subAction: 'delete_direct', dryRun: true, requiresConfirmation: true, name, id: `direct/${name}` }
    }
    await ports.removeDirectLspServer(name)
    return { ok: true, action: 'lsp', subAction: 'delete_direct', dryRun: false, name, id: `direct/${name}` }
  }

  const rawId = args.id?.trim() || (args.name?.trim() ? `direct/${args.name.trim()}` : '')
  if (!rawId) return failClosed('lsp', `subAction "${args.subAction}" requires id or direct server name`)

  if (args.subAction === 'set_enabled') {
    if (typeof args.enabled !== 'boolean') return failClosed('lsp', 'subAction "set_enabled" requires boolean enabled')
    if (args.confirm !== true) {
      return { ok: true, action: 'lsp', subAction: 'set_enabled', dryRun: true, requiresConfirmation: true, id: rawId, enabled: args.enabled }
    }
    await ports.setLspServerEnabled(rawId, args.enabled)
    return { ok: true, action: 'lsp', subAction: 'set_enabled', dryRun: false, id: rawId, enabled: args.enabled }
  }

  // save_config
  if (args.config === undefined) return failClosed('lsp', 'subAction "save_config" requires config')
  const current = await ports.serverConfig('lsp', rawId)
  const invalid = validateLspConfigFailClosed(current.key, args.config)
  if (invalid !== undefined) return failClosed('lsp', invalid)
  if (args.confirm !== true) {
    return {
      ok: true,
      action: 'lsp',
      subAction: 'save_config',
      dryRun: true,
      requiresConfirmation: true,
      id: current.id,
      key: current.key,
      config: redactMcpConfig(args.config) as MarketJson
    }
  }
  await ports.saveServerConfig('lsp', current.id, args.config)
  return { ok: true, action: 'lsp', subAction: 'save_config', dryRun: false, id: current.id, key: current.key }
}

const AGENT_PLUGINS_AUTHOR_DESCRIPTION = [
  'Author and configure Agent Plugins components: Skills, Agents, Commands, Output Styles, System Instructions (AGENTS.md / CLAUDE.md), Hooks, MCP servers (personal ~/.agents/mcp.json and plugin overrides), and LSP servers.',
  '',
  ' - Read actions (`list`, `get`, `mcp` `probe`) are concurrency-safe and automatically redact secrets/paths.',
  ' - All mutating actions (and `hook` `dry_run`) default to dry-run preview when `confirm !== true`. Present the preview and obtain explicit confirmation before calling with `confirm: true`.',
  ' - Never pass raw API keys/tokens in MCP/LSP `env` or `headers`; use `${credential:REF}` placeholders instead.',
  ' - Personal MCP servers are owned by this plugin in `~/.agents/mcp.json` (`mcp` `add_direct` / `delete_direct` / `save_override`); host-managed MCP servers stay read-only.'
].join('\n')

/** Register the deferred `agent_plugins_author` tool on `ctx.tools` when available. */
export function mountMarketAuthorTool(ctx: Context, ports: MarketAuthorPorts): () => void {
  const tools = toolsServiceOf(ctx) as { register?(definition: unknown): () => void } | undefined
  if (typeof tools?.register !== 'function') return () => {}

  const tool = defineTool({
    name: AGENT_PLUGINS_AUTHOR_TOOL_NAME,
    description: AGENT_PLUGINS_AUTHOR_DESCRIPTION,
    deferLoading: true,
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['list', 'get', 'upsert_markdown', 'delete_markdown', 'select_output_style', 'instruction', 'hook', 'mcp', 'lsp'],
        description: 'Operation to perform.'
      },
      confirm: {
        type: 'boolean',
        description: 'Set true only after presenting the dry-run preview and receiving explicit user confirmation.'
      },
      kind: {
        type: 'string',
        description: 'Resource kind for list/get/upsert_markdown/delete_markdown (skills, agents, commands, output_styles, instructions, hooks, mcp, lsp).'
      },
      subAction: {
        type: 'string',
        description:
          'Sub-action: instruction (save/delete), hook (append/dry_run), mcp (probe/add_direct/delete_direct/save_override/set_enabled/set_tool/restart), lsp (add_direct/save_config/set_enabled/restart/delete_direct).'
      },
      mode: { type: 'string', enum: ['create', 'update'], description: 'For upsert_markdown: create or update.' },
      idOrName: { type: 'string', description: 'For get: entry id or name.' },
      id: { type: 'string', description: 'Target server/entry identifier (e.g. plugin:<source>/<suite>/<server> or direct/<name>).' },
      name: {
        type: 'string',
        description:
          'Entry name (skills: flat kebab-case; commands: nested path + underscores; agents: nested kebab-case; output_styles: file stem; mcp: personal server key in ~/.agents/mcp.json; lsp: server key).'
      },
      description: { type: 'string', description: 'For upsert_markdown: concise summary.' },
      body: { type: 'string', description: 'For upsert_markdown: Markdown body.' },
      rawMarkdown: { type: 'string', description: 'For upsert_markdown: complete frontmatter + Markdown document.' },
      argumentHint: { type: 'string', description: 'For upsert_markdown (commands): optional argument-hint.' },
      model: { type: 'string', description: 'For upsert_markdown (agents): optional model name.' },
      provider: { type: 'string', description: 'For upsert_markdown (agents): optional provider id.' },
      tools: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], description: 'For upsert_markdown (agents): optional tool filter.' },
      disabled: { type: 'boolean', description: 'For upsert_markdown: optional disabled frontmatter flag.' },
      styleId: { type: 'string', description: 'For select_output_style: style id (empty string clears selection).' },
      scope: { type: 'string', enum: [...INSTRUCTION_SCOPES], description: 'For instruction: chain scope.' },
      directory: { type: 'string', description: 'For instruction: relative directory from chain row (e.g. ".").' },
      candidate: { type: 'string', enum: [...INSTRUCTION_CANDIDATES], description: 'For instruction: candidate file name.' },
      content: { type: 'string', description: 'For instruction save: Markdown file content.' },
      event: { type: 'string', enum: [...USER_HOOK_EVENTS], description: 'For hook: lifecycle event.' },
      matcher: { type: 'string', description: 'For hook append: optional tool-name matcher.' },
      command: { type: 'string', description: 'For hook append: shell command to execute.' },
      sourceId: { type: 'string', description: 'For hook dry_run: owning source id.' },
      suiteId: { type: 'string', description: 'For hook dry_run: owning suite id.' },
      hookIndex: { type: 'integer', description: 'For hook dry_run: zero-based hook index.' },
      suiteKey: { type: 'string', description: 'For mcp: qualified suite key (<sourceId>/<suiteId>).' },
      serverKey: { type: 'string', description: 'For mcp: server key within suite.' },
      serverName: { type: 'string', description: 'For mcp probe/restart: live server name.' },
      config: {
        type: 'object',
        additionalProperties: true,
        description: 'For mcp add_direct/save_override or lsp add_direct/save_config: server configuration object (use ${credential:REF} for secrets).'
      },
      policy: { type: 'object', additionalProperties: true, description: 'For mcp save_override: optional policy overrides (toolLoading, timeouts, disabledTools, auth).' },
      tool: { type: 'string', description: 'For mcp set_tool: tool name.' },
      enabled: { type: 'boolean', description: 'Target boolean enabled flag.' },
      installedOnly: { type: 'boolean', description: 'For list (mcp/lsp): restrict to installed suites.' },
      workspace: { type: 'string', description: 'Absolute workspace path (defaults to current session workspace).' }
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
    isConcurrencySafe: args => args.action === 'list' || args.action === 'get' || (args.action === 'mcp' && args.subAction === 'probe'),
    async execute(args, exec) {
      const parsed = AgentPluginsAuthorArgsSchema.safeParse(args)
      if (!parsed.success) {
        const message = parsed.error.issues.map(issue => `${issue.path.join('.') || 'args'}: ${issue.message}`).join('; ')
        const rawAction = (args as { action?: unknown }).action
        return failClosed(typeof rawAction === 'string' ? rawAction : 'unknown', message)
      }
      const data = parsed.data
      try {
        switch (data.action) {
          case 'list':
            return await handleList(data, exec.agent, ports)
          case 'get':
            return await handleGet(data, exec.agent, ports)
          case 'upsert_markdown':
            return await handleUpsertMarkdown(data, exec.agent, ports)
          case 'delete_markdown':
            return await handleDeleteMarkdown(data, exec.agent, ports)
          case 'select_output_style':
            return await handleSelectOutputStyle(data, exec.agent, ports)
          case 'instruction':
            return await handleInstruction(data, exec.agent, ports)
          case 'hook':
            return await handleHook(data, exec.agent, ports)
          case 'mcp':
            return await handleMcp(data, ports)
          case 'lsp':
            return await handleLsp(data, ports)
        }
      } catch (error) {
        return failClosed(data.action, error instanceof Error ? error.message : String(error))
      }
    }
  })

  return tools.register(tool)
}
