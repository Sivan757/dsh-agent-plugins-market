/** Narrow application interfaces consumed by the HTTP transport adapter. */
import type { McpStatusPayload } from '../contracts/mcp-status.js'
import type { LspLegacySeamMigration, LspStatusPayload } from '../contracts/lsp-status.js'
import type { MenuRowFaceWire, OverviewPayload, SuiteDetail, SuiteDocumentText, UserPanelKind } from '../contracts/market.js'
import type { DocumentTranslation } from '../contracts/translation.js'
import type { SourceRef, SuiteSurfaceKey } from '../model/types.js'
import type { McpServerOverride, McpSuiteOverrides } from '../contracts/mcp-overrides.js'
import type { ServerConfigPayload } from '../contracts/market.js'
import type { EnterprisePolicyBindInput, EnterprisePolicyOverview } from '../contracts/policy.js'
import type { McpAuthorizeResult } from '../contracts/market.js'
import type { LspServerTable, McpBackendInfo, SourceInput, SourcePatch } from './ports.js'

/** Read-only market operations required by HTTP routes. */
export interface MarketQueries {
  /** Creation templates carry empty identity fields and the current backend defaults. */
  serverConfig(kind: 'mcp' | 'lsp', id: string, create?: boolean): Promise<ServerConfigPayload>
  readonly sources: SourceRef[]
  overview(): Promise<OverviewPayload>
  mcpStatus(): Promise<McpStatusPayload>
  lspStatus(): Promise<LspStatusPayload>
  lspServers(): Promise<LspServerTable>
  suiteDetail(sourceId: string, suiteId: string): Promise<SuiteDetail>
  /**
   * One suite document's authored text — a skill, a command, or an agent — for
   * the market detail page's lazy row read. The suite and the document are
   * resolved here: the caller names an identity and never a path or text.
   */
  suiteDocument(sourceId: string, suiteId: string, kind: UserPanelKind, name: string): Promise<SuiteDocumentText>
  /**
   * One suite document translated for the market detail page's locale, chunk by
   * chunk. The suite and the document are re-read here: the route names an
   * identity and never carries text.
   */
  suiteDocumentTranslation(sourceId: string, suiteId: string, kind: UserPanelKind, name: string, retry?: boolean): Promise<DocumentTranslation>
  mcpOverrides(sourceId: string, suiteId: string): Promise<McpSuiteOverrides>
  /**
   * The localized face of every `/` menu row this plugin owns: the slash
   * commands and skills the menu shows, with the text the panels already
   * translated. Empty while nothing is translated.
   */
  menuRowFaces(): Promise<MenuRowFaceWire[]>
  /** Current effective enterprise policy overview. */
  policyStatus(): Promise<EnterprisePolicyOverview>
}

/** Mutating market operations required by HTTP routes. */
export interface MarketMutations {
  saveServerConfig(kind: 'mcp' | 'lsp', id: string, config: unknown, policy?: unknown): Promise<void>
  addLspServer(name: string, config: unknown): Promise<void>
  addSource(input: SourceInput): Promise<SourceRef>
  updateSource(sourceId: string, patch: SourcePatch): Promise<void>
  /**
   * Remove a source registration; `deleteCheckout` also physically deletes
   * its managed `.sources/<id>` checkout. External local paths are never deleted.
   */
  removeSource(sourceId: string, deleteCheckout?: boolean): Promise<void>
  /** Register an unmanaged `.sources/` checkout in place (manual-clone repair). */
  adoptSource(id: string): Promise<SourceRef>
  refreshSource(sourceId?: string): Promise<void>
  install(sourceId: string, suiteId: string): Promise<void>
  uninstall(sourceId: string, suiteId: string): Promise<void>
  setEnabled(sourceId: string, suiteId: string, enabled: boolean): Promise<void>
  setSurface(sourceId: string, suiteId: string, surface: SuiteSurfaceKey, enabled: boolean): Promise<void>
  setMcpOverride(sourceId: string, suiteId: string, serverKey: string, override: McpServerOverride | null): Promise<void>
  /** Enable or disable one declared MCP server by its source-qualified suite id. */
  setMcpServerEnabled(suiteKey: string, serverKey: string, enabled: boolean): Promise<void>
  /** Allow or deny one tool of a declared MCP server by its source-qualified suite id. */
  setMcpServerToolEnabled(suiteKey: string, serverKey: string, tool: string, enabled: boolean): Promise<void>
  /** Add one personal MCP server to `~/.agents/mcp.json` without replacing its siblings. */
  addMcpServer(name: string, config: unknown): Promise<void>
  /** Remove one personal MCP server from `~/.agents/mcp.json` and drop its stored policy. */
  removeMcpServer(name: string): Promise<void>
  /** Validate and persist the user's direct LSP server table. */
  setLspServers(raw: unknown): Promise<LspServerTable>
  setLspServerEnabled(id: string, enabled: boolean): Promise<void>
  /**
   * Remove the hand-written profile layer an earlier release told the user to
   * add for LSP; it now registers a seam this plugin owns.
   */
  migrateLegacyLspSeam(profile: string): Promise<LspLegacySeamMigration>
  /** Re-run the MCP reconcile pass: retries failed mounts and clears residual tools. */
  retryMounts(): Promise<void>
  /** Restart one named MCP server through host `mcpManager` or remount fallback. */
  restartMcpServer(serverName: string): Promise<void>
  /** Probe one named MCP server through host `mcpManager` without disturbing its live connection. */
  probeMcpServer(serverName: string): Promise<Record<string, unknown>>
  /**
   * Rebuild one language-server mount, or every live one when no id is given:
   * the manual LSP recovery path, and the only way to replace a provider whose
   * process died in place.
   */
  restartLspServers(id?: string): Promise<void>
  reauthorizeMcpServer(serverName: string, reset?: boolean): Promise<McpAuthorizeResult>
  mcpReauthorizeAvailable(): boolean
  /** The active MCP backend, host-client probe, and download region. */
  mcpBackendInfo(): Promise<McpBackendInfo>
  /** Drop every cached translation; translation is lazy, so the next read refills it. */
  clearTranslations(): Promise<void>
  /**
   * Panel change hook: the HTTP layer notifies after a user-panel mutation
   * (skills / commands / agent personas) so the runtime remounts commands
   * and the skill providers re-read their catalogs.
   */
  notifyPanelsChanged(): Promise<void>
  /** Bind a policy subscription (URL, local path, or inline policy) and reconcile. */
  policyBind(input: EnterprisePolicyBindInput): Promise<EnterprisePolicyOverview>
  /** Remove user-bound policy subscription (fails if OS-managed) and reconcile. */
  policyUnbind(): Promise<EnterprisePolicyOverview>
  /** Force immediate policy sync and reconciliation. */
  policySync(): Promise<EnterprisePolicyOverview>
  /** Approve a pending non-OS high-risk policy fingerprint and reconcile. */
  policyApprove(fingerprint: string): Promise<EnterprisePolicyOverview>
}

/** Complete application surface required by the HTTP routes. */
export type MarketService = MarketQueries & MarketMutations
