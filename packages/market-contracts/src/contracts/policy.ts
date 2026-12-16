/**
 * Enterprise GPO-style policy contract, 3-layer merger, evaluator, and deep-link parser.
 *
 * Portable across host, runtime, and browser UI (`market-contracts` imports nothing
 * outside this package). Every parser fails closed on malformed or unsafe inputs.
 */
import { isArchiveUrl, SUITE_SURFACE_KEYS, type SuiteSurfaceKey } from '../model/types.js'
import { redactUrl } from '../redaction.js'

/** Controls how multi-layer policies merge managed sources. */
export type ManagedSourcesBehavior = 'first-wins' | 'merge'

/** Surfaces restricted by `strictPluginOnlyCustomization`. */
export type StrictPluginCustomizationSurface = 'skills' | 'agents' | 'hooks' | 'mcp'

export const STRICT_PLUGIN_CUSTOMIZATION_SURFACES: readonly StrictPluginCustomizationSurface[] = ['skills', 'agents', 'hooks', 'mcp']

/** Marketplace source matcher used in `strictKnownMarketplaces` and `blockedMarketplaces`. */
export type MarketplaceMatcher =
  | { source: 'github'; repo: string; ref?: string; path?: string }
  | { source: 'git'; url: string; ref?: string; path?: string }
  | { source: 'url'; url: string }
  | { source: 'archive'; url: string }
  | { source: 'file'; path: string }
  | { source: 'directory'; path: string }
  | { source: 'hostPattern'; hostPattern: string }
  | { source: 'pathPattern'; pathPattern: string }
  | { source: 'skills-dir' }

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
  /** Optional enterprise lock controlling source auto-update behavior. */
  autoUpdate?: boolean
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
  /** Controls multi-layer merging (`'merge'` accumulates, `'first-wins'` applies top layer). */
  managedSourcesBehavior?: ManagedSourcesBehavior
  /** Allowlist of marketplace matchers for new user sources (`[]` blocks all). */
  strictKnownMarketplaces?: MarketplaceMatcher[]
  /** Denylist of marketplace matchers evaluated before allowlists. */
  blockedMarketplaces?: MarketplaceMatcher[]
  /** Restricts direct user/project customization outside plugins. */
  strictPluginOnlyCustomization?: boolean | StrictPluginCustomizationSurface[]
  /** Fail closed when remote refresh fails or cached remote policy expires. */
  forceRemoteRefresh?: boolean
  /** Maximum age of cached remote policy in hours (`1..720`, default `24`). */
  cacheMaxAgeHours?: number
  /** Enterprise trust warning banner displayed on non-managed install confirmation. */
  trustMessage?: string
  /** Enterprise-managed system instructions injected into agent prompt (`<= 8192` chars). */
  managedInstructions?: string
}

/** A team-curated extension preset projected into the user's preset selector. */
export interface EnterprisePolicyPreset {
  id: string
  name: string
  /** Qualified `'sourceId/pluginId'` entries. */
  plugins: string[]
}

/** Enterprise policy document v1.0.0 or v2.0.0. */
export interface EnterprisePolicyDocument {
  schemaVersion: '1.0.0' | '2.0.0'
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

/** Structured diagnostic produced during policy parsing, loading, or fail-closed repair. */
export interface PolicyDiagnostic {
  severity: 'error' | 'warn' | 'info'
  layer?: PolicyLayerOrigin
  field?: string
  action: 'repaired' | 'stripped' | 'withheld' | 'fallback' | 'warning'
  message: string
}

/** Persisted user subscription binding for enterprise policy sync. */
export interface EnterprisePolicyBinding {
  url?: string
  filePath?: string
  inlinePolicy?: EnterprisePolicyDocument
  pubkey?: string
  authToken?: string
  etag?: string
  lastSyncedAt?: string
}

/** Input accepted by `POST /api/agent-plugins/policy/bind`. */
export interface EnterprisePolicyBindInput {
  url?: string
  filePath?: string
  inlinePolicy?: unknown
  pubkey?: string
  authToken?: string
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
    hasAuthToken?: boolean
    etag?: string
    lastSyncedAt?: string
  }
  lastSyncedAt?: string
  lastSyncError?: string
  staleCache?: boolean
  diagnostics?: PolicyDiagnostic[]
  dropInFiles?: string[]
  skippedLayers?: PolicyLayerOrigin[]
  managedSourcesBehavior?: ManagedSourcesBehavior
  cacheExpiresAt?: string
  cacheExpired?: boolean
  failClosedBlocked?: boolean
  seedDirs?: string[]
  approvalRequired?: boolean
  approvalPendingFingerprint?: string
  approvalSummary?: string[]
}

/** Parsed `dsh://agent-plugins/policy?...` deep link intent. */
export interface PolicyLinkIntent {
  url: string
  pubkey?: string
  org?: string
}

export type ParsePolicyLinkResult = { ok: true; intent: PolicyLinkIntent } | { ok: false; error: string }
export type ParseEnterprisePolicyResult = { ok: true; document: EnterprisePolicyDocument } | { ok: false; error: string }
export type ParseEnterprisePolicyWithDiagnosticsResult =
  { ok: true; document: EnterprisePolicyDocument; diagnostics: PolicyDiagnostic[] } | { ok: false; error: string; diagnostics: PolicyDiagnostic[] }

/** Structural runtime guardrail filter consumed by `RuntimeReconciler`, `HooksMountRegistry`, `McpMountRegistry`, and `SessionExtension`. */
export interface RuntimePolicyFilter {
  blockedReason(sourceId: string, pluginId: string): string | undefined
  allowsHooksForSuite(sourceId: string): boolean
  allowsStdioMcpForSuite(sourceId: string): boolean
  blocksDirectCustomization(surface: StrictPluginCustomizationSurface): boolean
  readonly trustMessage: string | undefined
  readonly managedInstructions: string | undefined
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
  autoUpdateLockFor(sourceId: string): boolean | undefined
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

export const DEFAULT_POLICY_CACHE_MAX_AGE_HOURS = 24
export const MIN_POLICY_CACHE_MAX_AGE_HOURS = 1
export const MAX_POLICY_CACHE_MAX_AGE_HOURS = 720
export const MAX_MANAGED_INSTRUCTIONS_LENGTH = 8192
export const MAX_TRUST_MESSAGE_LENGTH = 2048

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const SAFE_PLUGIN_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/@-]+$/
const SAFE_HEX_SHA_RE = /^[0-9a-f]{64}$/i
const SAFE_COMMIT_RE = /^[0-9a-f]{7,64}$/i
const SAFE_SCP_GIT_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/
const SAFE_GITHUB_REPO_RE = /^[A-Za-z0-9._*-]+\/[A-Za-z0-9._*-]+$/
const WINDOWS_DRIVE_RE = /^[A-Za-z]:[\\/]/
const MAX_POLICY_URL_LENGTH = 2048

function hasControl(text: string, allowMultilineWhitespace = false): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (allowMultilineWhitespace && (code === 9 || code === 10 || code === 13)) continue
    if (code < 32 || code === 127) return true
  }
  return false
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readSafeString(value: unknown, label: string, maxLen: number, allowMultilineWhitespace = false): string | { error: string } {
  if (typeof value !== 'string') return { error: `${label} must be a string` }
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > maxLen || hasControl(trimmed, allowMultilineWhitespace)) {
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
  const isAbsOrHome = raw.startsWith('/') || raw.startsWith('~/') || raw === '~' || WINDOWS_DRIVE_RE.test(raw)
  if (!isAbsOrHome) {
    return { error: 'local source path must be absolute or start with ~/' }
  }
  return raw
}

function clampSyncInterval(minutes: number): number {
  return Math.min(MAX_POLICY_SYNC_INTERVAL_MINUTES, Math.max(MIN_POLICY_SYNC_INTERVAL_MINUTES, Math.round(minutes)))
}

export function clampCacheMaxAgeHours(hours: number): number {
  return Math.min(MAX_POLICY_CACHE_MAX_AGE_HOURS, Math.max(MIN_POLICY_CACHE_MAX_AGE_HOURS, Math.round(hours)))
}

/**
 * Normalize git, SCP, SSH, and HTTPS marketplace URLs into canonical form so
 * `git@host:org/repo.git`, `https://host/org/repo`, and trailing slashes compare equal.
 * Preserves wildcard segments such as `owner/*`.
 */
export function normalizeGitLikeUrl(raw: string): string {
  let value = raw.trim()
  if (value === '') return ''
  if (value.startsWith('git+')) value = value.slice(4)

  const scp = /^([A-Za-z0-9._-]+)@([^:/\\]+):(.*)$/.exec(value)
  if (scp !== null && !value.includes('://')) {
    const host = scp[2]!.toLowerCase()
    const path = scp[3]!
      .replace(/^\/+/, '')
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '')
    return path === '' ? `https://${host}` : `https://${host}/${path}`
  }

  if (/^(?:ssh|git):\/\//i.test(value)) {
    value = value.replace(/^(?:ssh|git):\/\//i, 'https://')
  }

  if (!WINDOWS_DRIVE_RE.test(value) && /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) {
    try {
      const parsed = new URL(value)
      const host = parsed.host.toLowerCase()
      const pathname = decodeURIComponent(parsed.pathname)
        .replace(/\/+$/, '')
        .replace(/\.git$/i, '')
        .replace(/\/+$/, '')
      return `${parsed.protocol.toLowerCase()}//${host}${pathname}${parsed.search}`
    } catch {
      // Fall through to non-URL normalization
    }
  }

  return value
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
}

function parseOptionalRefAndPath(record: Record<string, unknown>, label: string): { ref?: string; path?: string } | { error: string } {
  let ref: string | undefined
  if (record['ref'] !== undefined) {
    const checked = readSafeString(record['ref'], `${label}.ref`, 128)
    if (typeof checked !== 'string') return checked
    if (checked.includes('..') || !SAFE_BRANCH_RE.test(checked)) return { error: `${label}.ref contains unsafe characters` }
    ref = checked
  }
  let path: string | undefined
  if (record['path'] !== undefined) {
    const checked = readSafeString(record['path'], `${label}.path`, 512)
    if (typeof checked !== 'string') return checked
    if (hasPathTraversalSegment(checked)) return { error: `${label}.path contains path traversal` }
    path = checked
  }
  return { ...(ref === undefined ? {} : { ref }), ...(path === undefined ? {} : { path }) }
}

function parseMarketplaceMatcher(raw: unknown, label: string): MarketplaceMatcher | { error: string } {
  if (!isPlainRecord(raw)) return { error: `${label} must be an object` }
  const source = raw['source']
  if (source === 'skills-dir') return { source: 'skills-dir' }

  if (source === 'github') {
    const repo = readSafeString(raw['repo'], `${label}.repo`, 256)
    if (typeof repo !== 'string') return repo
    const cleanRepo = repo.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '')
    if (hasPathTraversalSegment(cleanRepo) || !SAFE_GITHUB_REPO_RE.test(cleanRepo)) {
      return { error: `${label}.repo must be "owner/repo" or "owner/*"` }
    }
    const extra = parseOptionalRefAndPath(raw, label)
    if ('error' in extra) return extra
    return { source: 'github', repo: cleanRepo, ...extra }
  }

  if (source === 'git') {
    const url = readSafeString(raw['url'], `${label}.url`, MAX_POLICY_URL_LENGTH)
    if (typeof url !== 'string') return url
    if (url.startsWith('-') || hasPathTraversalSegment(url.split('?')[0]?.split('#')[0] ?? '')) {
      return { error: `${label}.url contains unsafe characters or traversal` }
    }
    if (/^https?:\/\/[^/]*:[^/]*@/i.test(url)) return { error: `${label}.url must not contain embedded credentials` }
    if (!/^(?:https?|ssh|git):\/\//i.test(url) && !SAFE_SCP_GIT_RE.test(url)) {
      return { error: `${label}.url must be a valid git URL` }
    }
    const extra = parseOptionalRefAndPath(raw, label)
    if ('error' in extra) return extra
    return { source: 'git', url, ...extra }
  }

  if (source === 'url' || source === 'archive') {
    const url = readSafeString(raw['url'], `${label}.url`, MAX_POLICY_URL_LENGTH)
    if (typeof url !== 'string') return url
    if (!/^https?:\/\//i.test(url)) return { error: `${label}.url must use https:// or http://` }
    const parsed = parseHttpLikeUrl(url, true)
    if (parsed === undefined) return { error: `${label}.url is malformed or contains credentials/traversal` }
    return { source, url }
  }

  if (source === 'file' || source === 'directory') {
    const path = readSafeString(raw['path'], `${label}.path`, MAX_POLICY_URL_LENGTH)
    if (typeof path !== 'string') return path
    if (hasPathTraversalSegment(path)) return { error: `${label}.path contains path traversal` }
    return { source, path }
  }

  if (source === 'hostPattern') {
    const hostPattern = readSafeString(raw['hostPattern'], `${label}.hostPattern`, 512)
    if (typeof hostPattern !== 'string') return hostPattern
    try {
      new RegExp(hostPattern, 'i')
    } catch {
      return { error: `${label}.hostPattern is not a valid regular expression` }
    }
    return { source: 'hostPattern', hostPattern }
  }

  if (source === 'pathPattern') {
    const pathPattern = readSafeString(raw['pathPattern'], `${label}.pathPattern`, 512)
    if (typeof pathPattern !== 'string') return pathPattern
    try {
      new RegExp(pathPattern)
    } catch {
      return { error: `${label}.pathPattern is not a valid regular expression` }
    }
    return { source: 'pathPattern', pathPattern }
  }

  return { error: `${label}.source "${String(source)}" is unsupported` }
}

function parseMatcherArrayWithDiagnostics(
  rawValue: unknown,
  field: string,
  diagnostics: PolicyDiagnostic[],
  mode: 'strict' | 'blocked'
): { matchers?: MarketplaceMatcher[]; withheldAllowUserSources?: boolean } {
  if (rawValue === undefined) return {}
  if (!Array.isArray(rawValue) || rawValue.length > 256) {
    if (mode === 'blocked') {
      diagnostics.push({
        severity: 'error',
        field,
        action: 'withheld',
        message: `${field} is not a valid array; withholding allowUserSources=false (fail-closed).`
      })
      return { matchers: [], withheldAllowUserSources: true }
    }
    diagnostics.push({
      severity: 'warn',
      field,
      action: 'repaired',
      message: `${field} is not a valid array; repaired to empty allowlist [] (blocks all user sources).`
    })
    return { matchers: [] }
  }

  const matchers: MarketplaceMatcher[] = []
  for (let i = 0; i < rawValue.length; i += 1) {
    const parsed = parseMarketplaceMatcher(rawValue[i], `${field}[${i}]`)
    if ('error' in parsed) {
      diagnostics.push({
        severity: 'warn',
        field: `${field}[${i}]`,
        action: 'stripped',
        message: parsed.error
      })
    } else {
      matchers.push(parsed)
    }
  }
  return { matchers }
}

function parseGovernanceWithDiagnostics(raw: unknown, diagnostics: PolicyDiagnostic[]): EnterprisePolicyGovernance | { error: string } {
  if (!isPlainRecord(raw)) return { error: 'governance must be an object' }

  const readBoolLock = (key: keyof EnterprisePolicyGovernance, fallback: boolean, safeRepairValue: boolean): boolean => {
    const val = raw[key]
    if (val === undefined) return fallback
    if (typeof val !== 'boolean') {
      diagnostics.push({
        severity: 'warn',
        field: `governance.${key}`,
        action: 'repaired',
        message: `governance.${key} must be a boolean; repaired to ${String(safeRepairValue)}.`
      })
      return safeRepairValue
    }
    return val
  }

  let allowUserSources = readBoolLock('allowUserSources', DEFAULT_ENTERPRISE_GOVERNANCE.allowUserSources, false)
  const allowExternalHooks = readBoolLock('allowExternalHooks', DEFAULT_ENTERPRISE_GOVERNANCE.allowExternalHooks, false)
  const allowExternalStdioMcp = readBoolLock('allowExternalStdioMcp', DEFAULT_ENTERPRISE_GOVERNANCE.allowExternalStdioMcp, false)
  const allowHttpArchives = readBoolLock('allowHttpArchives', DEFAULT_ENTERPRISE_GOVERNANCE.allowHttpArchives, false)

  let forceRemoteRefresh: boolean | undefined
  if (raw['forceRemoteRefresh'] !== undefined) {
    forceRemoteRefresh = readBoolLock('forceRemoteRefresh', false, true)
  }

  let managedSourcesBehavior: ManagedSourcesBehavior | undefined
  if (raw['managedSourcesBehavior'] !== undefined) {
    if (raw['managedSourcesBehavior'] === 'first-wins' || raw['managedSourcesBehavior'] === 'merge') {
      managedSourcesBehavior = raw['managedSourcesBehavior']
    } else {
      diagnostics.push({
        severity: 'warn',
        field: 'governance.managedSourcesBehavior',
        action: 'repaired',
        message: 'governance.managedSourcesBehavior must be "first-wins" or "merge"; repaired to "merge".'
      })
      managedSourcesBehavior = 'merge'
    }
  }

  let allowedSourceUrlPrefixes: string[] | undefined
  if (raw['allowedSourceUrlPrefixes'] !== undefined) {
    if (!Array.isArray(raw['allowedSourceUrlPrefixes']) || raw['allowedSourceUrlPrefixes'].length > 256) {
      diagnostics.push({
        severity: 'warn',
        field: 'governance.allowedSourceUrlPrefixes',
        action: 'repaired',
        message: 'governance.allowedSourceUrlPrefixes must be an array of at most 256 prefixes; repaired to [].'
      })
      allowedSourceUrlPrefixes = []
    } else {
      allowedSourceUrlPrefixes = []
      for (let i = 0; i < raw['allowedSourceUrlPrefixes'].length; i += 1) {
        const prefix = readSafeString(raw['allowedSourceUrlPrefixes'][i], 'allowedSourceUrlPrefixes item', 512)
        if (typeof prefix !== 'string') {
          diagnostics.push({ severity: 'warn', field: `governance.allowedSourceUrlPrefixes[${i}]`, action: 'stripped', message: prefix.error })
          continue
        }
        if (prefix.includes('@') && /^https?:\/\/[^/]*:[^/]*@/i.test(prefix)) {
          diagnostics.push({
            severity: 'warn',
            field: `governance.allowedSourceUrlPrefixes[${i}]`,
            action: 'stripped',
            message: 'allowedSourceUrlPrefixes must not contain credentials'
          })
          continue
        }
        allowedSourceUrlPrefixes.push(prefix)
      }
    }
  }

  const strictKnown = parseMatcherArrayWithDiagnostics(raw['strictKnownMarketplaces'], 'governance.strictKnownMarketplaces', diagnostics, 'strict')
  const blockedRes = parseMatcherArrayWithDiagnostics(raw['blockedMarketplaces'], 'governance.blockedMarketplaces', diagnostics, 'blocked')
  if (blockedRes.withheldAllowUserSources) allowUserSources = false

  let strictPluginOnlyCustomization: boolean | StrictPluginCustomizationSurface[] | undefined
  if (raw['strictPluginOnlyCustomization'] !== undefined) {
    const val = raw['strictPluginOnlyCustomization']
    if (typeof val === 'boolean') {
      strictPluginOnlyCustomization = val
    } else if (Array.isArray(val)) {
      const valid: StrictPluginCustomizationSurface[] = []
      for (let i = 0; i < val.length; i += 1) {
        const item: unknown = val[i]
        if (typeof item === 'string' && STRICT_PLUGIN_CUSTOMIZATION_SURFACES.includes(item as StrictPluginCustomizationSurface)) {
          if (!valid.includes(item as StrictPluginCustomizationSurface)) valid.push(item as StrictPluginCustomizationSurface)
        } else {
          diagnostics.push({
            severity: 'warn',
            field: `governance.strictPluginOnlyCustomization[${i}]`,
            action: 'stripped',
            message: `Unknown customization surface "${String(item)}" stripped.`
          })
        }
      }
      if (val.length > 0 && valid.length === 0) {
        diagnostics.push({
          severity: 'warn',
          field: 'governance.strictPluginOnlyCustomization',
          action: 'repaired',
          message: 'All strictPluginOnlyCustomization entries were invalid; repaired to true (fail-closed).'
        })
        strictPluginOnlyCustomization = true
      } else {
        strictPluginOnlyCustomization = valid
      }
    } else {
      diagnostics.push({
        severity: 'warn',
        field: 'governance.strictPluginOnlyCustomization',
        action: 'repaired',
        message: 'governance.strictPluginOnlyCustomization must be a boolean or surface array; repaired to true.'
      })
      strictPluginOnlyCustomization = true
    }
  }

  let cacheMaxAgeHours: number | undefined
  if (raw['cacheMaxAgeHours'] !== undefined) {
    const val = raw['cacheMaxAgeHours']
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      diagnostics.push({
        severity: 'warn',
        field: 'governance.cacheMaxAgeHours',
        action: 'repaired',
        message: `governance.cacheMaxAgeHours must be a finite number; repaired to ${DEFAULT_POLICY_CACHE_MAX_AGE_HOURS}.`
      })
      cacheMaxAgeHours = DEFAULT_POLICY_CACHE_MAX_AGE_HOURS
    } else {
      const clamped = clampCacheMaxAgeHours(val)
      if (clamped !== Math.round(val)) {
        diagnostics.push({
          severity: 'info',
          field: 'governance.cacheMaxAgeHours',
          action: 'repaired',
          message: `governance.cacheMaxAgeHours clamped to ${clamped}h.`
        })
      }
      cacheMaxAgeHours = clamped
    }
  }

  let trustMessage: string | undefined
  if (raw['trustMessage'] !== undefined) {
    const checked = readSafeString(raw['trustMessage'], 'governance.trustMessage', MAX_TRUST_MESSAGE_LENGTH, false)
    if (typeof checked === 'string') trustMessage = checked
    else diagnostics.push({ severity: 'warn', field: 'governance.trustMessage', action: 'stripped', message: checked.error })
  }

  let managedInstructions: string | undefined
  if (raw['managedInstructions'] !== undefined) {
    const checked = readSafeString(raw['managedInstructions'], 'governance.managedInstructions', MAX_MANAGED_INSTRUCTIONS_LENGTH, true)
    if (typeof checked === 'string') managedInstructions = checked
    else diagnostics.push({ severity: 'warn', field: 'governance.managedInstructions', action: 'stripped', message: checked.error })
  }

  return {
    allowUserSources,
    ...(allowedSourceUrlPrefixes === undefined ? {} : { allowedSourceUrlPrefixes }),
    allowExternalHooks,
    allowExternalStdioMcp,
    allowHttpArchives,
    ...(managedSourcesBehavior === undefined ? {} : { managedSourcesBehavior }),
    ...(strictKnown.matchers === undefined ? {} : { strictKnownMarketplaces: strictKnown.matchers }),
    ...(blockedRes.matchers === undefined ? {} : { blockedMarketplaces: blockedRes.matchers }),
    ...(strictPluginOnlyCustomization === undefined ? {} : { strictPluginOnlyCustomization }),
    ...(forceRemoteRefresh === undefined ? {} : { forceRemoteRefresh }),
    ...(cacheMaxAgeHours === undefined ? {} : { cacheMaxAgeHours }),
    ...(trustMessage === undefined ? {} : { trustMessage }),
    ...(managedInstructions === undefined ? {} : { managedInstructions })
  }
}

function parseManagedSource(raw: unknown, allowHttpArchives: boolean, diagnostics?: PolicyDiagnostic[], index?: number): EnterprisePolicySource | { error: string } {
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

  let locked: boolean | undefined
  if (raw['locked'] !== undefined) {
    if (typeof raw['locked'] !== 'boolean') {
      if (diagnostics === undefined) return { error: `managedSource "${id}".locked must be a boolean` }
      diagnostics.push({
        severity: 'warn',
        field: `managedSources[${index ?? 0}].locked`,
        action: 'repaired',
        message: `managedSource "${id}".locked must be a boolean; repaired to true.`
      })
      locked = true
    } else {
      locked = raw['locked']
    }
  }

  let autoUpdate: boolean | undefined
  if (raw['autoUpdate'] !== undefined) {
    if (typeof raw['autoUpdate'] !== 'boolean') {
      if (diagnostics === undefined) return { error: `managedSource "${id}".autoUpdate must be a boolean` }
      diagnostics.push({
        severity: 'warn',
        field: `managedSources[${index ?? 0}].autoUpdate`,
        action: 'stripped',
        message: `managedSource "${id}".autoUpdate must be a boolean; stripped.`
      })
    } else {
      autoUpdate = raw['autoUpdate']
    }
  }

  return {
    id,
    ...(label === undefined ? {} : { label }),
    kind,
    url,
    ...(branch === undefined ? {} : { branch }),
    ...(pinCommit === undefined ? {} : { pinCommit }),
    ...(sha256 === undefined ? {} : { sha256 }),
    ...(locked === undefined ? {} : { locked }),
    ...(autoUpdate === undefined ? {} : { autoUpdate })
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

function parsePolicyCore(raw: unknown, repair: boolean): ParseEnterprisePolicyWithDiagnosticsResult {
  const diagnostics: PolicyDiagnostic[] = []
  const fail = (error: string): ParseEnterprisePolicyWithDiagnosticsResult => {
    diagnostics.push({ severity: 'error', action: 'withheld', message: error })
    return { ok: false, error, diagnostics }
  }

  if (!isPlainRecord(raw)) return fail('Policy document must be a JSON object.')
  const schemaVersion = raw['schemaVersion']
  if (schemaVersion !== '1.0.0' && schemaVersion !== '2.0.0') {
    return fail('Unsupported policy schemaVersion; expected "1.0.0" or "2.0.0".')
  }

  const orgId = validateSafeId(raw['orgId'], 'orgId', 128)
  if (typeof orgId !== 'string') return fail(orgId.error)
  const orgName = readSafeString(raw['orgName'], 'orgName', 128)
  if (typeof orgName !== 'string') return fail(orgName.error)
  const revision = readSafeString(raw['revision'], 'revision', 128)
  if (typeof revision !== 'string') return fail(revision.error)

  let channel: 'canary' | 'stable' | undefined
  if (raw['channel'] !== undefined) {
    if (raw['channel'] === 'canary' || raw['channel'] === 'stable') {
      channel = raw['channel']
    } else if (!repair) {
      return fail('channel must be "canary" or "stable".')
    } else {
      diagnostics.push({ severity: 'warn', field: 'channel', action: 'stripped', message: 'Invalid channel stripped.' })
    }
  }

  let syncIntervalMinutes: number | undefined
  if (raw['syncIntervalMinutes'] !== undefined) {
    if (typeof raw['syncIntervalMinutes'] !== 'number' || !Number.isFinite(raw['syncIntervalMinutes'])) {
      if (!repair) return fail('syncIntervalMinutes must be a finite number.')
      diagnostics.push({ severity: 'warn', field: 'syncIntervalMinutes', action: 'stripped', message: 'Invalid syncIntervalMinutes stripped.' })
    } else {
      syncIntervalMinutes = clampSyncInterval(raw['syncIntervalMinutes'])
    }
  }

  const govDiag: PolicyDiagnostic[] = []
  const governance = parseGovernanceWithDiagnostics(raw['governance'], govDiag)
  if ('error' in governance) return fail(governance.error)
  if (!repair) {
    const firstErr = govDiag.find(d => d.severity === 'error' || d.severity === 'warn')
    if (firstErr !== undefined) return fail(firstErr.message)
  }
  diagnostics.push(...govDiag)

  if (!Array.isArray(raw['managedSources']) || raw['managedSources'].length > 256) {
    return fail('managedSources must be an array.')
  }
  const managedSources: EnterprisePolicySource[] = []
  const sourceIds = new Set<string>()
  for (let i = 0; i < raw['managedSources'].length; i += 1) {
    const item: unknown = raw['managedSources'][i]
    const parsed = parseManagedSource(item, governance.allowHttpArchives, repair ? diagnostics : undefined, i)
    if ('error' in parsed) {
      if (!repair) return fail(parsed.error)
      diagnostics.push({ severity: 'warn', field: `managedSources[${i}]`, action: 'stripped', message: parsed.error })
      continue
    }
    if (sourceIds.has(parsed.id)) {
      const dupErr = `Duplicate managedSource id "${parsed.id}".`
      if (!repair) return fail(dupErr)
      diagnostics.push({ severity: 'warn', field: `managedSources[${i}]`, action: 'stripped', message: dupErr })
      continue
    }
    sourceIds.add(parsed.id)
    managedSources.push(parsed)
  }

  if (!isPlainRecord(raw['extensions'])) return fail('extensions must be an object.')
  const extRaw = raw['extensions']
  if (!repair && (!Array.isArray(extRaw['required']) || !Array.isArray(extRaw['recommended']) || !Array.isArray(extRaw['blocked']))) {
    return fail('extensions.required, extensions.recommended, and extensions.blocked must be arrays.')
  }

  const required: EnterprisePolicyExtensionRef[] = []
  if (Array.isArray(extRaw['required'])) {
    for (let i = 0; i < extRaw['required'].length; i += 1) {
      const parsed = parseExtensionRef(extRaw['required'][i], 'extensions.required')
      if ('error' in parsed) {
        if (!repair) return fail(parsed.error)
        diagnostics.push({ severity: 'warn', field: `extensions.required[${i}]`, action: 'stripped', message: parsed.error })
      } else {
        required.push(parsed)
      }
    }
  } else {
    diagnostics.push({ severity: 'warn', field: 'extensions.required', action: 'repaired', message: 'extensions.required was not an array; repaired to [].' })
  }

  const recommended: EnterprisePolicyExtensionRef[] = []
  if (Array.isArray(extRaw['recommended'])) {
    for (let i = 0; i < extRaw['recommended'].length; i += 1) {
      const parsed = parseExtensionRef(extRaw['recommended'][i], 'extensions.recommended')
      if ('error' in parsed) {
        if (!repair) return fail(parsed.error)
        diagnostics.push({ severity: 'warn', field: `extensions.recommended[${i}]`, action: 'stripped', message: parsed.error })
      } else {
        recommended.push(parsed)
      }
    }
  } else {
    diagnostics.push({ severity: 'warn', field: 'extensions.recommended', action: 'repaired', message: 'extensions.recommended was not an array; repaired to [].' })
  }

  const blocked: EnterprisePolicyBlockRule[] = []
  if (Array.isArray(extRaw['blocked'])) {
    for (let i = 0; i < extRaw['blocked'].length; i += 1) {
      const parsed = parseBlockRule(extRaw['blocked'][i])
      if ('error' in parsed) {
        if (!repair) return fail(parsed.error)
        diagnostics.push({ severity: 'warn', field: `extensions.blocked[${i}]`, action: 'stripped', message: parsed.error })
      } else {
        blocked.push(parsed)
      }
    }
  } else {
    governance.allowUserSources = false
    diagnostics.push({
      severity: 'error',
      field: 'extensions.blocked',
      action: 'withheld',
      message: 'extensions.blocked was not an array; withholding allowUserSources=false (fail-closed).'
    })
  }

  let managedPresets: EnterprisePolicyPreset[] | undefined
  if (raw['managedPresets'] !== undefined) {
    if (!Array.isArray(raw['managedPresets']) || raw['managedPresets'].length > 128) {
      if (!repair) return fail('managedPresets must be an array.')
      diagnostics.push({ severity: 'warn', field: 'managedPresets', action: 'stripped', message: 'Invalid managedPresets array stripped.' })
    } else {
      managedPresets = []
      const presetIds = new Set<string>()
      for (let i = 0; i < raw['managedPresets'].length; i += 1) {
        const parsed = parseManagedPreset(raw['managedPresets'][i])
        if ('error' in parsed) {
          if (!repair) return fail(parsed.error)
          diagnostics.push({ severity: 'warn', field: `managedPresets[${i}]`, action: 'stripped', message: parsed.error })
          continue
        }
        if (presetIds.has(parsed.id)) {
          const dupErr = `Duplicate managedPreset id "${parsed.id}".`
          if (!repair) return fail(dupErr)
          diagnostics.push({ severity: 'warn', field: `managedPresets[${i}]`, action: 'stripped', message: dupErr })
          continue
        }
        presetIds.add(parsed.id)
        managedPresets.push(parsed)
      }
    }
  }

  return {
    ok: true,
    diagnostics,
    document: {
      schemaVersion,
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

/**
 * Validate and normalize an enterprise policy document (`1.0.0` or `2.0.0`) strictly.
 * Fails closed on unsupported versions, unsafe identifiers, credentials, or invalid fields.
 */
export function parseEnterprisePolicyDocument(raw: unknown): ParseEnterprisePolicyResult {
  const result = parsePolicyCore(raw, false)
  return result.ok ? { ok: true, document: result.document } : { ok: false, error: result.error }
}

/**
 * Validate and normalize an enterprise policy document with field-level fail-closed repair.
 * Malformed optional locks/matchers are repaired to their safest restrictive posture or stripped with diagnostics.
 */
export function parseEnterprisePolicyWithDiagnostics(raw: unknown): ParseEnterprisePolicyWithDiagnosticsResult {
  return parsePolicyCore(raw, true)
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

function matcherKey(matcher: MarketplaceMatcher): string {
  switch (matcher.source) {
    case 'github':
      return `github:${matcher.repo.toLowerCase()}`
    case 'git':
      return `git:${normalizeGitLikeUrl(matcher.url).toLowerCase()}`
    case 'url':
      return `url:${normalizeGitLikeUrl(matcher.url)}`
    case 'archive':
      return `archive:${normalizeGitLikeUrl(matcher.url)}`
    case 'file':
      return `file:${matcher.path}`
    case 'directory':
      return `directory:${matcher.path}`
    case 'hostPattern':
      return `hostPattern:${matcher.hostPattern}`
    case 'pathPattern':
      return `pathPattern:${matcher.pathPattern}`
    case 'skills-dir':
      return 'skills-dir'
  }
}

function matcherRepresentativeTarget(matcher: MarketplaceMatcher): string | undefined {
  switch (matcher.source) {
    case 'github':
      return matcher.repo.includes('*') ? undefined : `https://github.com/${matcher.repo}`
    case 'git':
    case 'url':
    case 'archive':
      return matcher.url.includes('*') ? undefined : matcher.url
    case 'file':
    case 'directory':
      return matcher.path.includes('*') ? undefined : matcher.path
    case 'skills-dir':
      return 'skills-dir'
    case 'hostPattern':
    case 'pathPattern':
      return undefined
  }
}

function intersectMarketplaceMatchers(a: readonly MarketplaceMatcher[], b: readonly MarketplaceMatcher[]): MarketplaceMatcher[] {
  const result = new Map<string, MarketplaceMatcher>()
  const bKeys = new Set(b.map(matcherKey))
  for (const m of a) {
    const key = matcherKey(m)
    const target = matcherRepresentativeTarget(m)
    if (bKeys.has(key) || (target !== undefined && b.some(other => matchesMarketplaceMatcher(other, target)))) {
      result.set(key, m)
    }
  }
  const aKeys = new Set(a.map(matcherKey))
  for (const m of b) {
    const key = matcherKey(m)
    const target = matcherRepresentativeTarget(m)
    if (aKeys.has(key) || (target !== undefined && a.some(other => matchesMarketplaceMatcher(other, target)))) {
      if (!result.has(key)) result.set(key, m)
    }
  }
  return [...result.values()]
}

function unionMarketplaceMatchers(lists: readonly (readonly MarketplaceMatcher[] | undefined)[]): MarketplaceMatcher[] | undefined {
  const map = new Map<string, MarketplaceMatcher>()
  let seen = false
  for (const list of lists) {
    if (list === undefined) continue
    seen = true
    for (const matcher of list) {
      const key = matcherKey(matcher)
      if (!map.has(key)) map.set(key, matcher)
    }
  }
  return seen ? [...map.values()] : undefined
}

function mergeStrictPluginOnly(
  a: boolean | StrictPluginCustomizationSurface[] | undefined,
  b: boolean | StrictPluginCustomizationSurface[] | undefined
): boolean | StrictPluginCustomizationSurface[] | undefined {
  if (a === true || b === true) return true
  if (a === undefined || a === false) return b ?? a
  if (b === undefined || b === false) return a
  return [...new Set([...a, ...b])]
}

function mergeFirstWins(ordered: readonly PolicyLayerEntry[]): EnterprisePolicyDocument {
  const top = ordered[0]!.document
  const topGov = top.governance

  // Cross-source locks cannot be weakened or bypassed even under first-wins.
  let allowExternalHooks = topGov.allowExternalHooks
  let allowExternalStdioMcp = topGov.allowExternalStdioMcp
  let forceRemoteRefresh = topGov.forceRemoteRefresh
  let strictPluginOnlyCustomization = topGov.strictPluginOnlyCustomization
  const blockedLists: (readonly MarketplaceMatcher[] | undefined)[] = []

  for (const { document } of ordered) {
    const gov = document.governance
    allowExternalHooks = allowExternalHooks && gov.allowExternalHooks
    allowExternalStdioMcp = allowExternalStdioMcp && gov.allowExternalStdioMcp
    if (gov.forceRemoteRefresh === true) forceRemoteRefresh = true
    strictPluginOnlyCustomization = mergeStrictPluginOnly(strictPluginOnlyCustomization, gov.strictPluginOnlyCustomization)
    if (gov.blockedMarketplaces !== undefined) blockedLists.push(gov.blockedMarketplaces)
  }

  const blockedMarketplaces = unionMarketplaceMatchers(blockedLists)
  const hasV2 = ordered.some(l => l.document.schemaVersion === '2.0.0')

  return {
    schemaVersion: hasV2 ? '2.0.0' : top.schemaVersion,
    orgId: top.orgId,
    orgName: top.orgName,
    revision: top.revision,
    ...(top.channel === undefined ? {} : { channel: top.channel }),
    ...(top.syncIntervalMinutes === undefined ? {} : { syncIntervalMinutes: clampSyncInterval(top.syncIntervalMinutes) }),
    managedSources: top.managedSources.map(s => ({ ...s })),
    extensions: {
      required: top.extensions.required.map(r => ({ ...r, ...(r.enforcedSurfaces === undefined ? {} : { enforcedSurfaces: [...r.enforcedSurfaces] }) })),
      recommended: top.extensions.recommended.map(r => ({ ...r })),
      blocked: top.extensions.blocked.map(b => ({ ...b }))
    },
    governance: {
      ...topGov,
      allowExternalHooks,
      allowExternalStdioMcp,
      ...(blockedMarketplaces === undefined ? {} : { blockedMarketplaces }),
      ...(strictPluginOnlyCustomization === undefined ? {} : { strictPluginOnlyCustomization }),
      ...(forceRemoteRefresh === undefined ? {} : { forceRemoteRefresh })
    },
    ...(top.managedPresets === undefined ? {} : { managedPresets: top.managedPresets.map(p => ({ ...p, plugins: [...p.plugins] })) })
  }
}

/**
 * Merge 3-layer GPO policies (`os-managed` > `user-subscription` > `workspace`).
 * Respects highest admin layer's `managedSourcesBehavior` (`'first-wins'` or `'merge'`).
 */
export function mergeEnterprisePolicies(layers: readonly PolicyLayerEntry[]): EnterprisePolicyDocument | undefined {
  if (layers.length === 0) return undefined
  const ordered = [...layers].sort((a, b) => LAYER_PRECEDENCE[a.origin] - LAYER_PRECEDENCE[b.origin])
  const top = ordered[0]!.document
  const behavior = top.governance.managedSourcesBehavior

  if (behavior === 'first-wins') {
    return mergeFirstWins(ordered)
  }

  let allowUserSources = true
  let allowExternalHooks = true
  let allowExternalStdioMcp = true
  let allowHttpArchives = true
  let allowedSourceUrlPrefixes: string[] | undefined
  let strictKnownMarketplaces: MarketplaceMatcher[] | undefined
  let strictPluginOnlyCustomization: boolean | StrictPluginCustomizationSurface[] | undefined
  let forceRemoteRefresh: boolean | undefined
  let cacheMaxAgeHours: number | undefined
  let trustMessage: string | undefined
  let managedInstructions: string | undefined
  let minInterval: number | undefined

  const sourcesById = new Map<string, EnterprisePolicySource>()
  const requiredByKey = new Map<string, EnterprisePolicyExtensionRef>()
  const recommendedByKey = new Map<string, EnterprisePolicyExtensionRef>()
  const blockedByPattern = new Map<string, EnterprisePolicyBlockRule>()
  const presetsById = new Map<string, EnterprisePolicyPreset>()
  const blockedMatcherLists: (readonly MarketplaceMatcher[] | undefined)[] = []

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

    if (gov.strictKnownMarketplaces !== undefined) {
      strictKnownMarketplaces =
        strictKnownMarketplaces === undefined ? [...gov.strictKnownMarketplaces] : intersectMarketplaceMatchers(strictKnownMarketplaces, gov.strictKnownMarketplaces)
    }

    if (gov.blockedMarketplaces !== undefined) blockedMatcherLists.push(gov.blockedMarketplaces)
    strictPluginOnlyCustomization = mergeStrictPluginOnly(strictPluginOnlyCustomization, gov.strictPluginOnlyCustomization)
    if (gov.forceRemoteRefresh === true) forceRemoteRefresh = true
    else if (forceRemoteRefresh === undefined && gov.forceRemoteRefresh === false) forceRemoteRefresh = false

    if (gov.cacheMaxAgeHours !== undefined) {
      const clamped = clampCacheMaxAgeHours(gov.cacheMaxAgeHours)
      cacheMaxAgeHours = cacheMaxAgeHours === undefined ? clamped : Math.min(cacheMaxAgeHours, clamped)
    }
    if (trustMessage === undefined && gov.trustMessage !== undefined) trustMessage = gov.trustMessage
    if (managedInstructions === undefined && gov.managedInstructions !== undefined) managedInstructions = gov.managedInstructions

    if (document.syncIntervalMinutes !== undefined) {
      const clamped = clampSyncInterval(document.syncIntervalMinutes)
      minInterval = minInterval === undefined ? clamped : Math.min(minInterval, clamped)
    }

    for (const source of document.managedSources) {
      const existing = sourcesById.get(source.id)
      if (existing === undefined) {
        sourcesById.set(source.id, { ...source })
      } else {
        const locked = existing.locked === false && source.locked !== false ? true : existing.locked
        const autoUpdate = existing.autoUpdate === false || source.autoUpdate === false ? false : (existing.autoUpdate ?? source.autoUpdate)
        sourcesById.set(source.id, {
          ...existing,
          ...(locked === undefined ? {} : { locked }),
          ...(autoUpdate === undefined ? {} : { autoUpdate })
        })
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

  const blockedMarketplaces = unionMarketplaceMatchers(blockedMatcherLists)
  const hasV2 = ordered.some(l => l.document.schemaVersion === '2.0.0')

  return {
    schemaVersion: hasV2 ? '2.0.0' : '1.0.0',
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
      allowHttpArchives,
      ...(behavior === undefined ? {} : { managedSourcesBehavior: behavior }),
      ...(strictKnownMarketplaces === undefined ? {} : { strictKnownMarketplaces }),
      ...(blockedMarketplaces === undefined ? {} : { blockedMarketplaces }),
      ...(strictPluginOnlyCustomization === undefined ? {} : { strictPluginOnlyCustomization }),
      ...(forceRemoteRefresh === undefined ? {} : { forceRemoteRefresh }),
      ...(cacheMaxAgeHours === undefined ? {} : { cacheMaxAgeHours }),
      ...(trustMessage === undefined ? {} : { trustMessage }),
      ...(managedInstructions === undefined ? {} : { managedInstructions })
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

function matchGlobOrExact(pattern: string, candidate: string, caseInsensitive: boolean): boolean {
  if (pattern.includes('*') || pattern.includes('?')) {
    return globToRegExp(pattern).test(candidate)
  }
  return caseInsensitive ? pattern.toLowerCase() === candidate.toLowerCase() : pattern === candidate
}

function normalizeLocalFsPath(raw: string): string {
  const unified = raw.trim().replace(/\\/g, '/')
  return unified === '/' ? '/' : unified.replace(/\/+$/, '')
}

function tryParseNormalizedUrl(raw: string): URL | undefined {
  const normalized = normalizeGitLikeUrl(raw)
  if (normalized === '' || WINDOWS_DRIVE_RE.test(normalized) || normalized.startsWith('/') || normalized.startsWith('~')) {
    return undefined
  }
  if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(normalized)) return undefined
  try {
    return new URL(normalized)
  } catch {
    return undefined
  }
}

function matchesMarketplaceMatcher(matcher: MarketplaceMatcher, rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  switch (matcher.source) {
    case 'github': {
      const parsed = tryParseNormalizedUrl(trimmed)
      if (parsed === undefined || parsed.hostname.toLowerCase() !== 'github.com') return false
      const repoPath = parsed.pathname.replace(/^\/+|\/+$/g, '')
      const targetRepo = matcher.repo.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '')
      return matchGlobOrExact(targetRepo, repoPath, true)
    }
    case 'git': {
      const left = normalizeGitLikeUrl(matcher.url)
      const right = normalizeGitLikeUrl(trimmed)
      return matchGlobOrExact(left, right, true)
    }
    case 'url':
    case 'archive': {
      const left = normalizeGitLikeUrl(matcher.url)
      const right = normalizeGitLikeUrl(trimmed)
      return matchGlobOrExact(left, right, false)
    }
    case 'file': {
      const left = normalizeLocalFsPath(matcher.path)
      const right = normalizeLocalFsPath(trimmed)
      return matchGlobOrExact(left, right, false)
    }
    case 'directory': {
      const dir = normalizeLocalFsPath(matcher.path)
      const cand = normalizeLocalFsPath(trimmed)
      if (dir.includes('*') || dir.includes('?')) return globToRegExp(dir).test(cand)
      return cand === dir || (dir === '/' ? cand.startsWith('/') : cand.startsWith(`${dir}/`))
    }
    case 'hostPattern': {
      const parsed = tryParseNormalizedUrl(trimmed)
      if (parsed === undefined || parsed.hostname === '') return false
      try {
        return new RegExp(matcher.hostPattern, 'i').test(parsed.hostname)
      } catch {
        return false
      }
    }
    case 'pathPattern': {
      const parsed = tryParseNormalizedUrl(trimmed)
      const subject = parsed !== undefined ? parsed.pathname : trimmed
      try {
        return new RegExp(matcher.pathPattern).test(subject)
      } catch {
        return false
      }
    }
    case 'skills-dir': {
      const lower = trimmed.toLowerCase()
      return lower === 'skills-dir' || lower === '@skills' || lower.startsWith('skills-dir:')
    }
  }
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

// Pure-TS SHA-256 (FIPS 180-4) so `market-contracts` stays browser-portable with zero Node imports.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
])

function pureSha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const w = new Uint32Array(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false)
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3)
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (hh + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      hh = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }
    h[0] = (h[0]! + a) >>> 0
    h[1] = (h[1]! + b) >>> 0
    h[2] = (h[2]! + c) >>> 0
    h[3] = (h[3]! + d) >>> 0
    h[4] = (h[4]! + e) >>> 0
    h[5] = (h[5]! + f) >>> 0
    h[6] = (h[6]! + g) >>> 0
    h[7] = (h[7]! + hh) >>> 0
  }
  return [...h].map(word => word.toString(16).padStart(8, '0')).join('')
}

/**
 * Compute a deterministic fingerprint and human-readable risk summary over non-OS high-risk
 * policy settings (`allowExternalHooks`, `allowExternalStdioMcp`, and `managedSources`).
 */
export function computePolicyHighRiskSummary(policy: EnterprisePolicyDocument): { fingerprint: string; items: string[] } {
  const items: string[] = []
  if (policy.governance.allowExternalHooks) {
    items.push('Allows external plugin hooks execution (allowExternalHooks: true)')
  }
  if (policy.governance.allowExternalStdioMcp) {
    items.push('Allows external stdio MCP server execution (allowExternalStdioMcp: true)')
  }
  const sortedSources = [...policy.managedSources].sort((a, b) => a.id.localeCompare(b.id))
  for (const source of sortedSources) {
    items.push(`Managed source "${source.id}" (${source.kind}: ${redactUrl(source.url)})`)
  }
  const canonical = JSON.stringify({
    allowExternalHooks: policy.governance.allowExternalHooks,
    allowExternalStdioMcp: policy.governance.allowExternalStdioMcp,
    managedSources: sortedSources.map(s => ({
      id: s.id,
      kind: s.kind,
      url: s.url,
      branch: s.branch ?? null,
      pinCommit: s.pinCommit ?? null,
      sha256: s.sha256 ?? null
    }))
  })
  return { fingerprint: pureSha256Hex(canonical), items }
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
  const trustMessage = policy?.governance.trustMessage
  const managedInstructions = policy?.governance.managedInstructions

  const isManagedSource = (sourceId: string): boolean => managedSourceMap.has(sourceId)
  const isLockedSource = (sourceId: string): boolean => {
    const source = managedSourceMap.get(sourceId)
    return source !== undefined && source.locked !== false
  }
  const autoUpdateLockFor = (sourceId: string): boolean | undefined => managedSourceMap.get(sourceId)?.autoUpdate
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
    const blocked = policy.governance.blockedMarketplaces
    if (blocked !== undefined && blocked.some(matcher => matchesMarketplaceMatcher(matcher, url))) {
      return false
    }
    const strictKnown = policy.governance.strictKnownMarketplaces
    if (strictKnown !== undefined) {
      if (strictKnown.length === 0) return false
      if (!strictKnown.some(matcher => matchesMarketplaceMatcher(matcher, url))) return false
    }
    const prefixes = policy.governance.allowedSourceUrlPrefixes
    if (prefixes !== undefined && !prefixes.some(prefix => url.startsWith(prefix))) {
      return false
    }
    return policy.governance.allowUserSources
  }

  const blocksDirectCustomization = (surface: StrictPluginCustomizationSurface): boolean => {
    const rule = policy?.governance.strictPluginOnlyCustomization
    if (rule === undefined || rule === false) return false
    if (rule === true) return true
    return rule.includes(surface)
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
    trustMessage,
    managedInstructions,
    isManagedSource,
    isLockedSource,
    autoUpdateLockFor,
    isRequiredExtension,
    isEnforcedExtension,
    enforcedSurfacesFor,
    isRecommendedExtension,
    requiredNote,
    recommendedNote,
    blockedReason,
    allowsNewUserSource,
    blocksDirectCustomization,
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
