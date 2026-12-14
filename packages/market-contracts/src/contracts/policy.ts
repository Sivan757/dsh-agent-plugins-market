/**
 * Enterprise GPO-style policy contract, 3-layer merger, evaluator, and deep-link parser.
 *
 * Portable across host, runtime, and browser UI (`market-contracts` imports nothing
 * outside this package). Every parser fails closed on malformed or unsafe inputs.
 */
import { isArchiveUrl, SUITE_SURFACE_KEYS, type SuiteSurfaceKey } from '../model/types.js'

/** A managed plugin source declared by an enterprise policy. */
export interface EnterprisePolicySource {
  id: string
  label?: string
  kind: 'git' | 'archive' | 'local'
  url: string
  branch?: string
  pinCommit?: string
  /** 64 hex chars for archive integrity verification. */
  sha256?: string
  /** Whether users are prevented from editing or removing this source (default true). */
  locked?: boolean
}

/** A required or recommended plugin reference declared by an enterprise policy. */
export interface EnterprisePolicyExtensionRef {
  sourceId: string
  pluginId: string
  /** For required extensions: prevents disabling or uninstalling (default true). */
  enforced?: boolean
  /** Surfaces that cannot be turned off while enforced. */
  enforcedSurfaces?: SuiteSurfaceKey[]
  note?: string
}

/** A blocklist rule matching exact `sourceId/pluginId`, `sourceId/<glob>`, wildcard, or substring. */
export interface EnterprisePolicyBlockRule {
  pattern: string
  reason?: string
}

/** Governance posture controlling user-added sources and untrusted code execution. */
export interface EnterprisePolicyGovernance {
  /** Default true ("保底不封顶"). */
  allowUserSources: boolean
  allowedSourceUrlPrefixes?: string[]
  /** Default false: blocks hooks from non-managed, non-user-direct plugins. */
  allowExternalHooks: boolean
  /** Default false: blocks stdio MCP servers from non-managed, non-user-direct plugins. */
  allowExternalStdioMcp: boolean
  /** Default false: true enables intranet `http://` archive mirrors. */
  allowHttpArchives: boolean
}

/** A team-curated extension preset projected into the user's preset selector. */
export interface EnterprisePolicyPreset {
  id: string
  name: string
  /** Qualified `'sourceId/pluginId'` entries. */
  plugins: string[]
}

/** Frozen enterprise policy document v1.0.0. */
export interface EnterprisePolicyDocument {
  schemaVersion: '1.0.0'
  orgId: string
  orgName: string
  revision: string
  channel?: 'canary' | 'stable'
  /** Periodic sync interval in minutes (5..1440, default 60). */
  syncIntervalMinutes?: number
  managedSources: EnterprisePolicySource[]
  extensions: {
    required: EnterprisePolicyExtensionRef[]
    recommended: EnterprisePolicyExtensionRef[]
    blocked: EnterprisePolicyBlockRule[]
  }
  governance: EnterprisePolicyGovernance
  managedPresets?: EnterprisePolicyPreset[]
}

/** Policy layer origin in descending GPO precedence order. */
export type PolicyLayerOrigin = 'os-managed' | 'user-subscription' | 'workspace'

/** One parsed policy document paired with the layer that supplied it. */
export interface PolicyLayerEntry {
  origin: PolicyLayerOrigin
  document: EnterprisePolicyDocument
}

/** Persisted user subscription binding for enterprise policy sync. */
export interface EnterprisePolicyBinding {
  url?: string
  filePath?: string
  inlinePolicy?: EnterprisePolicyDocument
  pubkey?: string
  etag?: string
  lastSyncedAt?: string
}

/** Input accepted by `POST /api/agent-plugins/policy/bind`. */
export interface EnterprisePolicyBindInput {
  url?: string
  filePath?: string
  inlinePolicy?: unknown
  pubkey?: string
}

/** Redacted summary of the active enterprise policy for HTTP routes and Web UI. */
export interface EnterprisePolicyOverview {
  active: boolean
  orgId?: string
  orgName?: string
  revision?: string
  channel?: 'canary' | 'stable'
  syncIntervalMinutes?: number
  layer?: PolicyLayerOrigin
  layers?: PolicyLayerOrigin[]
  osManaged: boolean
  governance: EnterprisePolicyGovernance
  managedSourcesCount: number
  requiredCount: number
  recommendedCount: number
  blockedCount: number
  managedPresetsCount: number
  managedSources?: EnterprisePolicySource[]
  requiredExtensions?: EnterprisePolicyExtensionRef[]
  recommendedExtensions?: EnterprisePolicyExtensionRef[]
  blockedRules?: EnterprisePolicyBlockRule[]
  managedPresets?: EnterprisePolicyPreset[]
  binding?: {
    url?: string
    filePath?: string
    hasInline?: boolean
    pubkey?: string
    etag?: string
    lastSyncedAt?: string
  }
  lastSyncedAt?: string
  lastSyncError?: string
  staleCache?: boolean
}

/** Parsed `dsh://agent-plugins/policy?...` deep link intent. */
export interface PolicyLinkIntent {
  url: string
  pubkey?: string
  org?: string
}

export type ParsePolicyLinkResult = { ok: true; intent: PolicyLinkIntent } | { ok: false; error: string }
export type ParseEnterprisePolicyResult = { ok: true; document: EnterprisePolicyDocument } | { ok: false; error: string }

/** Structural runtime guardrail filter consumed by `RuntimeReconciler`, `HooksMountRegistry`, and `McpMountRegistry`. */
export interface RuntimePolicyFilter {
  blockedReason(sourceId: string, pluginId: string): string | undefined
  allowsHooksForSuite(sourceId: string): boolean
  allowsStdioMcpForSuite(sourceId: string): boolean
}

/** Evaluator returned by {@link createPolicyEvaluator}. */
export interface PolicyEvaluator extends RuntimePolicyFilter {
  readonly policy: EnterprisePolicyDocument | undefined
  readonly allowUserSources: boolean
  readonly allowExternalHooks: boolean
  readonly allowExternalStdioMcp: boolean
  readonly allowHttpArchives: boolean
  isManagedSource(sourceId: string): boolean
  isLockedSource(sourceId: string): boolean
  isRequiredExtension(sourceId: string, pluginId: string): boolean
  isEnforcedExtension(sourceId: string, pluginId: string): boolean
  enforcedSurfacesFor(sourceId: string, pluginId: string): SuiteSurfaceKey[]
  isRecommendedExtension(sourceId: string, pluginId: string): boolean
  requiredNote(sourceId: string, pluginId: string): string | undefined
  recommendedNote(sourceId: string, pluginId: string): string | undefined
  allowsNewUserSource(url: string): boolean
}

/** Default governance posture ("保底不封顶"). */
export const DEFAULT_ENTERPRISE_GOVERNANCE: EnterprisePolicyGovernance = {
  allowUserSources: true,
  allowExternalHooks: false,
  allowExternalStdioMcp: false,
  allowHttpArchives: false
}

export const DEFAULT_POLICY_SYNC_INTERVAL_MINUTES = 60
export const MIN_POLICY_SYNC_INTERVAL_MINUTES = 5
export const MAX_POLICY_SYNC_INTERVAL_MINUTES = 1440

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const SAFE_PLUGIN_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/@-]+$/
const SAFE_HEX_SHA_RE = /^[0-9a-f]{64}$/i
const SAFE_COMMIT_RE = /^[0-9a-f]{7,64}$/i
const SAFE_SCP_GIT_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/
const MAX_POLICY_URL_LENGTH = 2048

function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code < 32 || code === 127) return true
  }
  return false
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readSafeString(value: unknown, label: string, maxLen: number): string | { error: string } {
  if (typeof value !== 'string') return { error: `${label} must be a string` }
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > maxLen || hasControl(trimmed)) {
    return { error: `${label} is empty, too long, or contains control characters` }
  }
  return trimmed
}

function validateSafeId(value: unknown, label: string, maxLen = 64): string | { error: string } {
  const str = readSafeString(value, label, maxLen)
  if (typeof str !== 'string') return str
  if (str.includes('..') || !SAFE_ID_RE.test(str)) {
    return { error: `${label} contains unsafe characters` }
  }
  return str
}

function validateSafePluginId(value: unknown, label: string): string | { error: string } {
  const str = readSafeString(value, label, 128)
  if (typeof str !== 'string') return str
  if (str.includes('..') || str.includes('/') || str.includes('\\') || !SAFE_PLUGIN_RE.test(str)) {
    return { error: `${label} contains unsafe characters` }
  }
  return str
}

function hasPathTraversalSegment(pathname: string): boolean {
  return pathname.split(/[\\/]/).some(segment => segment === '..')
}

function parseHttpLikeUrl(raw: string, allowHttp: boolean): URL | undefined {
  if (raw === '' || raw.length > MAX_POLICY_URL_LENGTH || hasControl(raw)) return undefined
  if (hasPathTraversalSegment(raw.split('?')[0]?.split('#')[0] ?? '')) return undefined
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) return undefined
  if (parsed.hostname === '' || parsed.username !== '' || parsed.password !== '') return undefined
  if (hasPathTraversalSegment(parsed.pathname)) return undefined
  return parsed
}

function validateManagedGitUrl(raw: string): string | { error: string } {
  if (raw.startsWith('-') || hasControl(raw) || raw.length > MAX_POLICY_URL_LENGTH) {
    return { error: 'git source URL is invalid' }
  }
  if (/^https:\/\//i.test(raw)) {
    const parsed = parseHttpLikeUrl(raw, false)
    return parsed === undefined ? { error: 'git https:// source URL must not carry credentials or traversal' } : parsed.href
  }
  if (/^ssh:\/\//i.test(raw)) {
    let parsed: URL
    try {
      parsed = new URL(raw)
    } catch {
      return { error: 'malformed ssh:// git URL' }
    }
    if (parsed.hostname === '' || parsed.password !== '' || hasPathTraversalSegment(parsed.pathname)) {
      return { error: 'ssh:// git URL must not embed passwords or path traversal' }
    }
    return raw
  }
  if (SAFE_SCP_GIT_RE.test(raw) && !hasPathTraversalSegment(raw)) {
    return raw
  }
  return { error: 'git source URL must use https://, ssh://, or user@host:path' }
}

function validateManagedLocalPath(raw: string): string | { error: string } {
  if (hasControl(raw) || raw.length > MAX_POLICY_URL_LENGTH || hasPathTraversalSegment(raw)) {
    return { error: 'local source path contains unsafe traversal or control characters' }
  }
  const isAbsOrHome = raw.startsWith('/') || raw.startsWith('~/') || raw === '~' || /^[A-Za-z]:[\\/]/.test(raw)
  if (!isAbsOrHome) {
    return { error: 'local source path must be absolute or start with ~/' }
  }
  return raw
}

function clampSyncInterval(minutes: number): number {
  return Math.min(MAX_POLICY_SYNC_INTERVAL_MINUTES, Math.max(MIN_POLICY_SYNC_INTERVAL_MINUTES, Math.round(minutes)))
}

function parseGovernance(raw: unknown): EnterprisePolicyGovernance | { error: string } {
  if (!isPlainRecord(raw)) return { error: 'governance must be an object' }
  const boolField = (key: keyof Omit<EnterprisePolicyGovernance, 'allowedSourceUrlPrefixes'>, fallback: boolean): boolean | { error: string } => {
    const val = raw[key]
    if (val === undefined) return fallback
    if (typeof val !== 'boolean') return { error: `governance.${key} must be a boolean` }
    return val
  }
  const allowUserSources = boolField('allowUserSources', DEFAULT_ENTERPRISE_GOVERNANCE.allowUserSources)
  if (typeof allowUserSources !== 'boolean') return allowUserSources
  const allowExternalHooks = boolField('allowExternalHooks', DEFAULT_ENTERPRISE_GOVERNANCE.allowExternalHooks)
  if (typeof allowExternalHooks !== 'boolean') return allowExternalHooks
  const allowExternalStdioMcp = boolField('allowExternalStdioMcp', DEFAULT_ENTERPRISE_GOVERNANCE.allowExternalStdioMcp)
  if (typeof allowExternalStdioMcp !== 'boolean') return allowExternalStdioMcp
  const allowHttpArchives = boolField('allowHttpArchives', DEFAULT_ENTERPRISE_GOVERNANCE.allowHttpArchives)
  if (typeof allowHttpArchives !== 'boolean') return allowHttpArchives

  let allowedSourceUrlPrefixes: string[] | undefined
  if (raw['allowedSourceUrlPrefixes'] !== undefined) {
    if (!Array.isArray(raw['allowedSourceUrlPrefixes']) || raw['allowedSourceUrlPrefixes'].length > 256) {
      return { error: 'governance.allowedSourceUrlPrefixes must be an array of at most 256 prefixes' }
    }
    allowedSourceUrlPrefixes = []
    for (const item of raw['allowedSourceUrlPrefixes']) {
      const prefix = readSafeString(item, 'allowedSourceUrlPrefixes item', 512)
      if (typeof prefix !== 'string') return prefix
      if (prefix.includes('@') && /^https?:\/\/[^/]*:[^/]*@/i.test(prefix)) {
        return { error: 'allowedSourceUrlPrefixes must not contain credentials' }
      }
      allowedSourceUrlPrefixes.push(prefix)
    }
  }
  return {
    allowUserSources,
    ...(allowedSourceUrlPrefixes === undefined ? {} : { allowedSourceUrlPrefixes }),
    allowExternalHooks,
    allowExternalStdioMcp,
    allowHttpArchives
  }
}

function parseManagedSource(raw: unknown, allowHttpArchives: boolean): EnterprisePolicySource | { error: string } {
  if (!isPlainRecord(raw)) return { error: 'managed source must be an object' }
  const id = validateSafeId(raw['id'], 'managedSource.id')
  if (typeof id !== 'string') return id
  const kind = raw['kind']
  if (kind !== 'git' && kind !== 'archive' && kind !== 'local') {
    return { error: `managedSource "${id}" has invalid kind` }
  }
  const urlRaw = readSafeString(raw['url'], `managedSource "${id}".url`, MAX_POLICY_URL_LENGTH)
  if (typeof urlRaw !== 'string') return urlRaw

  let url: string
  if (kind === 'git') {
    const checked = validateManagedGitUrl(urlRaw)
    if (typeof checked !== 'string') return checked
    url = checked
  } else if (kind === 'archive') {
    const parsed = parseHttpLikeUrl(urlRaw, allowHttpArchives)
    if (parsed === undefined) {
      return { error: `managedSource "${id}" archive URL requires https:// (or http:// when allowHttpArchives is true) without credentials` }
    }
    if (!isArchiveUrl(parsed.pathname)) {
      return { error: `managedSource "${id}" archive URL must end in .zip, .tar.gz, .tgz, or .tar` }
    }
    url = parsed.href
  } else {
    const checked = validateManagedLocalPath(urlRaw)
    if (typeof checked !== 'string') return checked
    url = checked
  }

  let label: string | undefined
  if (raw['label'] !== undefined) {
    const checked = readSafeString(raw['label'], `managedSource "${id}".label`, 128)
    if (typeof checked !== 'string') return checked
    label = checked
  }

  let branch: string | undefined
  if (raw['branch'] !== undefined) {
    const checked = readSafeString(raw['branch'], `managedSource "${id}".branch`, 128)
    if (typeof checked !== 'string') return checked
    if (checked.includes('..') || checked.startsWith('/') || checked.includes('\\') || !SAFE_BRANCH_RE.test(checked)) {
      return { error: `managedSource "${id}" has invalid branch` }
    }
    branch = checked
  }

  let pinCommit: string | undefined
  if (raw['pinCommit'] !== undefined) {
    const checked = readSafeString(raw['pinCommit'], `managedSource "${id}".pinCommit`, 64)
    if (typeof checked !== 'string') return checked
    if (!SAFE_COMMIT_RE.test(checked)) return { error: `managedSource "${id}" pinCommit must be a 7-64 char hex commit SHA` }
    pinCommit = checked.toLowerCase()
  }

  let sha256: string | undefined
  if (raw['sha256'] !== undefined) {
    const checked = readSafeString(raw['sha256'], `managedSource "${id}".sha256`, 64)
    if (typeof checked !== 'string') return checked
    if (!SAFE_HEX_SHA_RE.test(checked)) return { error: `managedSource "${id}" sha256 must be 64 hex chars` }
    sha256 = checked.toLowerCase()
  }

  if (raw['locked'] !== undefined && typeof raw['locked'] !== 'boolean') {
    return { error: `managedSource "${id}".locked must be a boolean` }
  }

  return {
    id,
    ...(label === undefined ? {} : { label }),
    kind,
    url,
    ...(branch === undefined ? {} : { branch }),
    ...(pinCommit === undefined ? {} : { pinCommit }),
    ...(sha256 === undefined ? {} : { sha256 }),
    ...(raw['locked'] === undefined ? {} : { locked: raw['locked'] })
  }
}

function parseExtensionRef(raw: unknown, label: string): EnterprisePolicyExtensionRef | { error: string } {
  if (!isPlainRecord(raw)) return { error: `${label} entry must be an object` }
  const sourceId = validateSafeId(raw['sourceId'], `${label}.sourceId`)
  if (typeof sourceId !== 'string') return sourceId
  const pluginId = validateSafePluginId(raw['pluginId'], `${label}.pluginId`)
  if (typeof pluginId !== 'string') return pluginId
  if (raw['enforced'] !== undefined && typeof raw['enforced'] !== 'boolean') {
    return { error: `${label}.enforced must be a boolean` }
  }
  let enforcedSurfaces: SuiteSurfaceKey[] | undefined
  if (raw['enforcedSurfaces'] !== undefined) {
    if (!Array.isArray(raw['enforcedSurfaces'])) return { error: `${label}.enforcedSurfaces must be an array` }
    enforcedSurfaces = []
    for (const surface of raw['enforcedSurfaces']) {
      if (typeof surface !== 'string' || !SUITE_SURFACE_KEYS.includes(surface as SuiteSurfaceKey)) {
        return { error: `${label}.enforcedSurfaces contains unknown surface` }
      }
      if (!enforcedSurfaces.includes(surface as SuiteSurfaceKey)) enforcedSurfaces.push(surface as SuiteSurfaceKey)
    }
  }
  let note: string | undefined
  if (raw['note'] !== undefined) {
    const checked = readSafeString(raw['note'], `${label}.note`, 512)
    if (typeof checked !== 'string') return checked
    note = checked
  }
  return {
    sourceId,
    pluginId,
    ...(raw['enforced'] === undefined ? {} : { enforced: raw['enforced'] }),
    ...(enforcedSurfaces === undefined ? {} : { enforcedSurfaces }),
    ...(note === undefined ? {} : { note })
  }
}

function parseBlockRule(raw: unknown): EnterprisePolicyBlockRule | { error: string } {
  if (!isPlainRecord(raw)) return { error: 'blocked rule must be an object' }
  const pattern = readSafeString(raw['pattern'], 'blocked.pattern', 256)
  if (typeof pattern !== 'string') return pattern
  let reason: string | undefined
  if (raw['reason'] !== undefined) {
    const checked = readSafeString(raw['reason'], 'blocked.reason', 512)
    if (typeof checked !== 'string') return checked
    reason = checked
  }
  return { pattern, ...(reason === undefined ? {} : { reason }) }
}

function parseManagedPreset(raw: unknown): EnterprisePolicyPreset | { error: string } {
  if (!isPlainRecord(raw)) return { error: 'managedPreset must be an object' }
  const id = validateSafeId(raw['id'], 'managedPreset.id')
  if (typeof id !== 'string') return id
  const name = readSafeString(raw['name'], `managedPreset "${id}".name`, 80)
  if (typeof name !== 'string') return name
  if (!Array.isArray(raw['plugins']) || raw['plugins'].length > 512) {
    return { error: `managedPreset "${id}".plugins must be an array` }
  }
  const plugins: string[] = []
  for (const item of raw['plugins']) {
    const ref = readSafeString(item, `managedPreset "${id}".plugins item`, 256)
    if (typeof ref !== 'string') return ref
    const slash = ref.indexOf('/')
    if (slash <= 0 || slash !== ref.lastIndexOf('/')) {
      return { error: `managedPreset "${id}" plugin ref must be "sourceId/pluginId"` }
    }
    const sourceId = validateSafeId(ref.slice(0, slash), 'managedPreset.plugin.sourceId')
    if (typeof sourceId !== 'string') return sourceId
    const pluginId = validateSafePluginId(ref.slice(slash + 1), 'managedPreset.plugin.pluginId')
    if (typeof pluginId !== 'string') return pluginId
    plugins.push(`${sourceId}/${pluginId}`)
  }
  return { id, name, plugins: [...new Set(plugins)] }
}

/**
 * Validate and normalize an enterprise policy document v1.0.0.
 * Fails closed on unsupported versions, unsafe identifiers, credentials, or invalid sources.
 */
export function parseEnterprisePolicyDocument(raw: unknown): ParseEnterprisePolicyResult {
  if (!isPlainRecord(raw)) return { ok: false, error: 'Policy document must be a JSON object.' }
  if (raw['schemaVersion'] !== '1.0.0') return { ok: false, error: 'Unsupported policy schemaVersion; expected "1.0.0".' }

  const orgId = validateSafeId(raw['orgId'], 'orgId', 128)
  if (typeof orgId !== 'string') return { ok: false, error: orgId.error }
  const orgName = readSafeString(raw['orgName'], 'orgName', 128)
  if (typeof orgName !== 'string') return { ok: false, error: orgName.error }
  const revision = readSafeString(raw['revision'], 'revision', 128)
  if (typeof revision !== 'string') return { ok: false, error: revision.error }

  let channel: 'canary' | 'stable' | undefined
  if (raw['channel'] !== undefined) {
    if (raw['channel'] !== 'canary' && raw['channel'] !== 'stable') {
      return { ok: false, error: 'channel must be "canary" or "stable".' }
    }
    channel = raw['channel']
  }

  let syncIntervalMinutes: number | undefined
  if (raw['syncIntervalMinutes'] !== undefined) {
    if (typeof raw['syncIntervalMinutes'] !== 'number' || !Number.isFinite(raw['syncIntervalMinutes'])) {
      return { ok: false, error: 'syncIntervalMinutes must be a finite number.' }
    }
    syncIntervalMinutes = clampSyncInterval(raw['syncIntervalMinutes'])
  }

  const governance = parseGovernance(raw['governance'])
  if ('error' in governance) return { ok: false, error: governance.error }

  if (!Array.isArray(raw['managedSources']) || raw['managedSources'].length > 256) {
    return { ok: false, error: 'managedSources must be an array.' }
  }
  const managedSources: EnterprisePolicySource[] = []
  const sourceIds = new Set<string>()
  for (const item of raw['managedSources']) {
    const parsed = parseManagedSource(item, governance.allowHttpArchives)
    if ('error' in parsed) return { ok: false, error: parsed.error }
    if (sourceIds.has(parsed.id)) return { ok: false, error: `Duplicate managedSource id "${parsed.id}".` }
    sourceIds.add(parsed.id)
    managedSources.push(parsed)
  }

  if (!isPlainRecord(raw['extensions'])) return { ok: false, error: 'extensions must be an object.' }
  const extRaw = raw['extensions']
  if (!Array.isArray(extRaw['required']) || !Array.isArray(extRaw['recommended']) || !Array.isArray(extRaw['blocked'])) {
    return { ok: false, error: 'extensions.required, extensions.recommended, and extensions.blocked must be arrays.' }
  }

  const required: EnterprisePolicyExtensionRef[] = []
  for (const item of extRaw['required']) {
    const parsed = parseExtensionRef(item, 'extensions.required')
    if ('error' in parsed) return { ok: false, error: parsed.error }
    required.push(parsed)
  }
  const recommended: EnterprisePolicyExtensionRef[] = []
  for (const item of extRaw['recommended']) {
    const parsed = parseExtensionRef(item, 'extensions.recommended')
    if ('error' in parsed) return { ok: false, error: parsed.error }
    recommended.push(parsed)
  }
  const blocked: EnterprisePolicyBlockRule[] = []
  for (const item of extRaw['blocked']) {
    const parsed = parseBlockRule(item)
    if ('error' in parsed) return { ok: false, error: parsed.error }
    blocked.push(parsed)
  }

  let managedPresets: EnterprisePolicyPreset[] | undefined
  if (raw['managedPresets'] !== undefined) {
    if (!Array.isArray(raw['managedPresets']) || raw['managedPresets'].length > 128) {
      return { ok: false, error: 'managedPresets must be an array.' }
    }
    managedPresets = []
    const presetIds = new Set<string>()
    for (const item of raw['managedPresets']) {
      const parsed = parseManagedPreset(item)
      if ('error' in parsed) return { ok: false, error: parsed.error }
      if (presetIds.has(parsed.id)) return { ok: false, error: `Duplicate managedPreset id "${parsed.id}".` }
      presetIds.add(parsed.id)
      managedPresets.push(parsed)
    }
  }

  return {
    ok: true,
    document: {
      schemaVersion: '1.0.0',
      orgId,
      orgName,
      revision,
      ...(channel === undefined ? {} : { channel }),
      ...(syncIntervalMinutes === undefined ? {} : { syncIntervalMinutes }),
      managedSources,
      extensions: { required, recommended, blocked },
      governance,
      ...(managedPresets === undefined ? {} : { managedPresets })
    }
  }
}

const LAYER_PRECEDENCE: Record<PolicyLayerOrigin, number> = {
  'os-managed': 0,
  'user-subscription': 1,
  workspace: 2
}

function intersectPrefixLists(a: readonly string[], b: readonly string[]): string[] {
  const result = new Set<string>()
  for (const left of a) {
    for (const right of b) {
      if (left.startsWith(right)) result.add(left)
      else if (right.startsWith(left)) result.add(right)
    }
  }
  return [...result]
}

/**
 * Merge 3-layer GPO policies (`os-managed` > `user-subscription` > `workspace`).
 * Higher layers cannot be weakened by lower layers: governance booleans AND together,
 * URL prefix allowlists intersect, and locks/required/blocked entries accumulate.
 */
export function mergeEnterprisePolicies(layers: readonly PolicyLayerEntry[]): EnterprisePolicyDocument | undefined {
  if (layers.length === 0) return undefined
  const ordered = [...layers].sort((a, b) => LAYER_PRECEDENCE[a.origin] - LAYER_PRECEDENCE[b.origin])
  const top = ordered[0]!.document

  let allowUserSources = true
  let allowExternalHooks = true
  let allowExternalStdioMcp = true
  let allowHttpArchives = true
  let allowedSourceUrlPrefixes: string[] | undefined
  let minInterval: number | undefined

  const sourcesById = new Map<string, EnterprisePolicySource>()
  const requiredByKey = new Map<string, EnterprisePolicyExtensionRef>()
  const recommendedByKey = new Map<string, EnterprisePolicyExtensionRef>()
  const blockedByPattern = new Map<string, EnterprisePolicyBlockRule>()
  const presetsById = new Map<string, EnterprisePolicyPreset>()

  for (const { document } of ordered) {
    const gov = document.governance
    allowUserSources = allowUserSources && gov.allowUserSources
    allowExternalHooks = allowExternalHooks && gov.allowExternalHooks
    allowExternalStdioMcp = allowExternalStdioMcp && gov.allowExternalStdioMcp
    allowHttpArchives = allowHttpArchives && gov.allowHttpArchives

    if (gov.allowedSourceUrlPrefixes !== undefined) {
      allowedSourceUrlPrefixes =
        allowedSourceUrlPrefixes === undefined ? [...gov.allowedSourceUrlPrefixes] : intersectPrefixLists(allowedSourceUrlPrefixes, gov.allowedSourceUrlPrefixes)
    }

    if (document.syncIntervalMinutes !== undefined) {
      const clamped = clampSyncInterval(document.syncIntervalMinutes)
      minInterval = minInterval === undefined ? clamped : Math.min(minInterval, clamped)
    }

    for (const source of document.managedSources) {
      const existing = sourcesById.get(source.id)
      if (existing === undefined) {
        sourcesById.set(source.id, { ...source })
      } else if (existing.locked === false && source.locked !== false) {
        sourcesById.set(source.id, { ...existing, locked: true })
      }
    }

    for (const req of document.extensions.required) {
      const key = `${req.sourceId}/${req.pluginId}`
      const existing = requiredByKey.get(key)
      if (existing === undefined) {
        requiredByKey.set(key, { ...req, ...(req.enforcedSurfaces === undefined ? {} : { enforcedSurfaces: [...req.enforcedSurfaces] }) })
      } else {
        const enforced = existing.enforced !== false || req.enforced !== false
        const surfaces =
          existing.enforcedSurfaces !== undefined || req.enforcedSurfaces !== undefined
            ? [...new Set([...(existing.enforcedSurfaces ?? []), ...(req.enforcedSurfaces ?? [])])]
            : undefined
        requiredByKey.set(key, {
          ...existing,
          enforced,
          ...(surfaces === undefined ? {} : { enforcedSurfaces: surfaces }),
          ...(existing.note !== undefined ? { note: existing.note } : req.note !== undefined ? { note: req.note } : {})
        })
      }
    }

    for (const rec of document.extensions.recommended) {
      const key = `${rec.sourceId}/${rec.pluginId}`
      if (!recommendedByKey.has(key)) recommendedByKey.set(key, { ...rec })
    }

    for (const rule of document.extensions.blocked) {
      if (!blockedByPattern.has(rule.pattern)) blockedByPattern.set(rule.pattern, { ...rule })
    }

    for (const preset of document.managedPresets ?? []) {
      if (!presetsById.has(preset.id)) presetsById.set(preset.id, { ...preset, plugins: [...preset.plugins] })
    }
  }

  return {
    schemaVersion: '1.0.0',
    orgId: top.orgId,
    orgName: top.orgName,
    revision: top.revision,
    ...(top.channel === undefined ? {} : { channel: top.channel }),
    ...(minInterval === undefined ? {} : { syncIntervalMinutes: minInterval }),
    managedSources: [...sourcesById.values()],
    extensions: {
      required: [...requiredByKey.values()],
      recommended: [...recommendedByKey.values()],
      blocked: [...blockedByPattern.values()]
    },
    governance: {
      allowUserSources,
      ...(allowedSourceUrlPrefixes === undefined ? {} : { allowedSourceUrlPrefixes }),
      allowExternalHooks,
      allowExternalStdioMcp,
      allowHttpArchives
    },
    ...(presetsById.size === 0 ? {} : { managedPresets: [...presetsById.values()] })
  }
}

const USER_DIRECT_SOURCES = new Set(['@user-hooks', '@user-mcp', 'user'])

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`, 'i')
}

function matchesBlockPattern(pattern: string, sourceId: string, pluginId: string): boolean {
  const target = `${sourceId}/${pluginId}`
  if (pattern.includes('*') || pattern.includes('?')) {
    const regex = globToRegExp(pattern)
    return pattern.includes('/') ? regex.test(target) : regex.test(pluginId) || regex.test(target)
  }
  if (pattern.includes('/')) {
    return target.toLowerCase() === pattern.toLowerCase()
  }
  return target.toLowerCase().includes(pattern.toLowerCase())
}

/**
 * Build pure policy evaluation helpers over an optional merged policy document.
 * When `policy` is `undefined`, no restrictions are active.
 */
export function createPolicyEvaluator(policy: EnterprisePolicyDocument | undefined): PolicyEvaluator {
  const managedSourceMap = new Map((policy?.managedSources ?? []).map(source => [source.id, source]))
  const requiredMap = new Map((policy?.extensions.required ?? []).map(ext => [`${ext.sourceId}/${ext.pluginId}`, ext]))
  const recommendedMap = new Map((policy?.extensions.recommended ?? []).map(ext => [`${ext.sourceId}/${ext.pluginId}`, ext]))
  const blockedRules = policy?.extensions.blocked ?? []

  const allowUserSources = policy === undefined ? true : policy.governance.allowUserSources
  const allowExternalHooks = policy === undefined ? true : policy.governance.allowExternalHooks
  const allowExternalStdioMcp = policy === undefined ? true : policy.governance.allowExternalStdioMcp
  const allowHttpArchives = policy === undefined ? false : policy.governance.allowHttpArchives

  const isManagedSource = (sourceId: string): boolean => managedSourceMap.has(sourceId)
  const isLockedSource = (sourceId: string): boolean => {
    const source = managedSourceMap.get(sourceId)
    return source !== undefined && source.locked !== false
  }
  const isRequiredExtension = (sourceId: string, pluginId: string): boolean => requiredMap.has(`${sourceId}/${pluginId}`)
  const isEnforcedExtension = (sourceId: string, pluginId: string): boolean => {
    const req = requiredMap.get(`${sourceId}/${pluginId}`)
    return req !== undefined && req.enforced !== false
  }
  const enforcedSurfacesFor = (sourceId: string, pluginId: string): SuiteSurfaceKey[] => {
    const req = requiredMap.get(`${sourceId}/${pluginId}`)
    if (req === undefined || req.enforced === false) return []
    return req.enforcedSurfaces ?? []
  }
  const isRecommendedExtension = (sourceId: string, pluginId: string): boolean => recommendedMap.has(`${sourceId}/${pluginId}`)
  const requiredNote = (sourceId: string, pluginId: string): string | undefined => requiredMap.get(`${sourceId}/${pluginId}`)?.note
  const recommendedNote = (sourceId: string, pluginId: string): string | undefined => recommendedMap.get(`${sourceId}/${pluginId}`)?.note

  const blockedReason = (sourceId: string, pluginId: string): string | undefined => {
    for (const rule of blockedRules) {
      if (matchesBlockPattern(rule.pattern, sourceId, pluginId)) {
        return rule.reason ?? 'Blocked by enterprise policy'
      }
    }
    return undefined
  }

  const allowsNewUserSource = (url: string): boolean => {
    if (policy === undefined) return true
    if (!policy.governance.allowUserSources) return false
    const prefixes = policy.governance.allowedSourceUrlPrefixes
    if (prefixes === undefined) return true
    return prefixes.some(prefix => url.startsWith(prefix))
  }

  const isTrustedSuiteOrigin = (sourceId: string): boolean => USER_DIRECT_SOURCES.has(sourceId) || isManagedSource(sourceId)

  const allowsHooksForSuite = (sourceId: string): boolean => {
    if (policy === undefined || policy.governance.allowExternalHooks) return true
    return isTrustedSuiteOrigin(sourceId)
  }

  const allowsStdioMcpForSuite = (sourceId: string): boolean => {
    if (policy === undefined || policy.governance.allowExternalStdioMcp) return true
    return isTrustedSuiteOrigin(sourceId)
  }

  return {
    policy,
    allowUserSources,
    allowExternalHooks,
    allowExternalStdioMcp,
    allowHttpArchives,
    isManagedSource,
    isLockedSource,
    isRequiredExtension,
    isEnforcedExtension,
    enforcedSurfacesFor,
    isRecommendedExtension,
    requiredNote,
    recommendedNote,
    blockedReason,
    allowsNewUserSource,
    allowsHooksForSuite,
    allowsStdioMcpForSuite
  }
}

/**
 * Parse a `dsh://agent-plugins/policy?url=<encoded-url>[&pubkey=<base64-spki>][&org=<name>]` link.
 * Fails closed on invalid protocols, embedded credentials, control characters, or path traversal.
 */
export function parsePolicyLink(raw: string): ParsePolicyLinkResult {
  if (hasControl(raw)) {
    return { ok: false, error: 'Policy link contains control characters.' }
  }
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.length > MAX_POLICY_URL_LENGTH) {
    return { ok: false, error: 'Policy link is empty or exceeds length limit.' }
  }
  if (!trimmed.toLowerCase().startsWith('dsh://')) {
    return { ok: false, error: 'Expected a dsh://agent-plugins/policy link.' }
  }
  let proto: URL
  try {
    proto = new URL(trimmed)
  } catch {
    return { ok: false, error: 'Malformed dsh:// policy URL.' }
  }
  if (proto.username !== '' || proto.password !== '') {
    return { ok: false, error: 'Policy deep link must not contain embedded credentials.' }
  }
  if (proto.hostname.toLowerCase() !== 'agent-plugins' || proto.pathname.replace(/\/+$/, '') !== '/policy') {
    return { ok: false, error: 'Unsupported dsh:// policy path; expected dsh://agent-plugins/policy.' }
  }
  const targetRaw = (proto.searchParams.get('url') ?? '').trim()
  if (targetRaw === '') return { ok: false, error: 'Missing required "url" parameter.' }
  const target = parseHttpLikeUrl(targetRaw, true)
  if (target === undefined) {
    return { ok: false, error: 'Policy target URL must be a clean http:// or https:// URL without credentials or path traversal.' }
  }

  const pubkeyRaw = proto.searchParams.get('pubkey')
  let pubkey: string | undefined
  if (pubkeyRaw !== null && pubkeyRaw.trim() !== '') {
    const val = pubkeyRaw.trim()
    if (val.length > 1024 || hasControl(val) || val.includes('..') || !/^[A-Za-z0-9+/=_-]+$/.test(val)) {
      return { ok: false, error: 'Invalid "pubkey" parameter; expected base64 SPKI.' }
    }
    pubkey = val
  }

  const orgRaw = proto.searchParams.get('org')
  let org: string | undefined
  if (orgRaw !== null && orgRaw.trim() !== '') {
    const val = orgRaw.trim()
    if (val.length > 128 || hasControl(val) || val.includes('..')) {
      return { ok: false, error: 'Invalid "org" parameter.' }
    }
    org = val
  }

  return {
    ok: true,
    intent: {
      url: target.href,
      ...(pubkey === undefined ? {} : { pubkey }),
      ...(org === undefined ? {} : { org })
    }
  }
}
