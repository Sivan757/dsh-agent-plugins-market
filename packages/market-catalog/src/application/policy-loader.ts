/**
 * Three-layer GPO enterprise policy loader:
 *   Layer 0 (os-managed): DSH_PLUGINS_POLICY_PATH / DSH_PLUGINS_POLICY_URL / OS standard path + managed-policy.d/*.json
 *   Layer 1 (user-subscription): persisted `enterprise-policy-binding.json` in dataRoot
 *   Layer 2 (workspace): `<cwd>/.dsh/workspace-policy.json`
 *
 * Persists binding, verified cache, and non-OS high-risk approval atomically via
 * `writeJsonDocument` (`0600`) and `withFileLock`. Uses field-level fail-closed repair
 * for file/remote loading while keeping strict validation for user bind inputs.
 */
import { createPublicKey, verify, type KeyObject } from 'node:crypto'
import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { withFileLock } from '@deepseek-ai/dsh-atomic-write'
import { readJsonFile, writeJsonDocument } from './json-file.js'
import { expandHome } from '../scanning/paths.js'
import { REDACTED_VALUE } from '../../../market-contracts/src/contracts/mcp.js'
import { redactErrorMessage, redactFilePaths, redactUrl } from '../../../market-contracts/src/redaction.js'
import {
  clampCacheMaxAgeHours,
  computePolicyHighRiskSummary,
  createPolicyEvaluator,
  DEFAULT_ENTERPRISE_GOVERNANCE,
  DEFAULT_POLICY_CACHE_MAX_AGE_HOURS,
  mergeEnterprisePolicies,
  parseEnterprisePolicyDocument,
  parseEnterprisePolicyWithDiagnostics,
  type EnterprisePolicyBindInput,
  type EnterprisePolicyBinding,
  type EnterprisePolicyDocument,
  type EnterprisePolicyOverview,
  type PolicyDiagnostic,
  type PolicyEvaluator,
  type PolicyLayerEntry,
  type PolicyLayerOrigin
} from '../../../market-contracts/src/contracts/policy.js'

const BINDING_FILE = 'enterprise-policy-binding.json'
const CACHE_FILE = 'enterprise-policy-cache.json'
const APPROVAL_FILE = 'enterprise-policy-approval.json'
const LEGACY_PROGRAMDATA_WARN = 'Legacy ProgramData managed-policy.json path is writable by non-admin users; migrate to Program Files'
const MAX_POLICY_BYTES = 2 * 1024 * 1024
const MAX_TOKEN_LENGTH = 4096
const DEFAULT_FETCH_TIMEOUT_MS = 15_000

interface CachedLayerRecord {
  document: EnterprisePolicyDocument
  etag?: string
  syncedAt: string
}

interface PolicyCacheDocument {
  version: 1
  osManaged?: CachedLayerRecord
  userSubscription?: CachedLayerRecord
}

interface PolicyApprovalDocument {
  version: 1
  approvedFingerprint: string
  approvedAt: string
}

export interface PolicyLoaderOptions {
  dataRoot: string
  cwd?: string
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  fetchTimeoutMs?: number
}

export interface PolicyLoadState {
  effectivePolicy: EnterprisePolicyDocument | undefined
  layers: PolicyLayerEntry[]
  osManaged: boolean
  binding: EnterprisePolicyBinding | undefined
  lastSyncedAt: string | undefined
  lastSyncError: string | undefined
  staleCache: boolean
  diagnostics: PolicyDiagnostic[]
  dropInFiles: string[]
  skippedLayers: PolicyLayerOrigin[]
  cacheExpiresAt: string | undefined
  cacheExpired: boolean
  failClosedBlocked: boolean
  seedDirs: string[]
  approvalRequired: boolean
  approvalPendingFingerprint: string | undefined
  approvalSummary: string[] | undefined
}

function defaultOsPolicyPaths(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): { primary: string; legacyWin32?: string } {
  if (platform === 'darwin') return { primary: '/Library/Application Support/dsh-agent-plugins/managed-policy.json' }
  if (platform === 'win32') {
    return {
      primary: join(env['ProgramFiles'] ?? 'C:\\Program Files', 'dsh-agent-plugins', 'managed-policy.json'),
      legacyWin32: join(env['ProgramData'] ?? 'C:\\ProgramData', 'dsh-agent-plugins', 'managed-policy.json')
    }
  }
  return { primary: '/etc/dsh-agent-plugins/managed-policy.json' }
}

function parseSeedDirs(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return []
  const result: string[] = []
  const seen = new Set<string>()
  for (const semiPart of raw.split(';')) {
    const parts = /^[A-Za-z]:[\\/]/.test(semiPart.trim()) ? [semiPart] : semiPart.split(':')
    for (const part of parts) {
      const trimmed = part.trim()
      if (trimmed === '') continue
      const expanded = expandHome(trimmed)
      if (!seen.has(expanded)) {
        seen.add(expanded)
        result.push(expanded)
      }
    }
  }
  return result
}

function policyErrorMessage(error: unknown, secrets: readonly (string | undefined)[] = []): string {
  const raw = error instanceof Error ? error.message : String(error)
  let out = redactFilePaths(redactErrorMessage(raw))
  for (const secret of secrets) {
    if (secret !== undefined && secret !== '' && out.includes(secret)) {
      out = out.split(secret).join(REDACTED_VALUE)
    }
  }
  return out
}

function parseSpkiKey(pubkeyRaw: string): KeyObject {
  const trimmed = pubkeyRaw.trim()
  if (trimmed === '') throw new Error('Ed25519 public key is empty')
  if (trimmed.includes('-----BEGIN PUBLIC KEY-----')) {
    return createPublicKey(trimmed)
  }
  const der = Buffer.from(trimmed, 'base64')
  if (der.length === 0) throw new Error('invalid base64 SPKI public key')
  return createPublicKey({ key: der, format: 'der', type: 'spki' })
}

function isEnvelope(value: unknown): value is { document: unknown; signature: string } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return 'document' in record && typeof record['signature'] === 'string'
}

function decodeSignature(raw: string): Buffer {
  const trimmed = raw.trim()
  if (/^[0-9a-f]{128}$/i.test(trimmed)) return Buffer.from(trimmed, 'hex')
  const buf = Buffer.from(trimmed, 'base64')
  if (buf.length === 0) throw new Error('empty Ed25519 signature')
  return buf
}

async function verifyAndExtractDocumentWithDiagnostics(
  rawText: string,
  parsedJson: unknown,
  pubkeyRaw: string | undefined,
  layer: PolicyLayerOrigin,
  fetchDetachedSig: () => Promise<string | undefined>
): Promise<{ document: EnterprisePolicyDocument; diagnostics: PolicyDiagnostic[] }> {
  let candidate: unknown = parsedJson

  if (pubkeyRaw !== undefined && pubkeyRaw.trim() !== '') {
    const keyObj = parseSpkiKey(pubkeyRaw)
    if (isEnvelope(parsedJson)) {
      const payloadStr = typeof parsedJson.document === 'string' ? parsedJson.document : JSON.stringify(parsedJson.document)
      const sig = decodeSignature(parsedJson.signature)
      if (!verify(null, Buffer.from(payloadStr, 'utf8'), keyObj, sig)) {
        throw new Error('Ed25519 envelope signature verification failed')
      }
      candidate = typeof parsedJson.document === 'string' ? (JSON.parse(parsedJson.document) as unknown) : parsedJson.document
    } else {
      const detached = await fetchDetachedSig()
      if (detached === undefined || detached.trim() === '') {
        throw new Error('Ed25519 detached signature (.sig) is missing')
      }
      const sig = decodeSignature(detached)
      if (!verify(null, Buffer.from(rawText, 'utf8'), keyObj, sig)) {
        throw new Error('Ed25519 detached signature verification failed')
      }
    }
  } else if (isEnvelope(parsedJson)) {
    candidate = typeof parsedJson.document === 'string' ? (JSON.parse(parsedJson.document) as unknown) : parsedJson.document
  }

  const result = parseEnterprisePolicyWithDiagnostics(candidate)
  if (!result.ok) throw new Error(result.error)
  const diagnostics = result.diagnostics.map(d => ({ ...d, layer: d.layer ?? layer }))
  return { document: result.document, diagnostics }
}

function validateRemotePolicyUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Error('policy URL is malformed')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('policy URL must use https:// or http://')
  }
  if (parsed.hostname === '' || parsed.username !== '' || parsed.password !== '') {
    throw new Error('policy URL must not contain embedded credentials')
  }
  return parsed
}

function validateAuthToken(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length > MAX_TOKEN_LENGTH) {
    throw new Error(`Policy authToken exceeds ${MAX_TOKEN_LENGTH} characters.`)
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i)
    if (code < 32 || code === 127) {
      throw new Error('Policy authToken contains invalid control characters.')
    }
  }
  return trimmed
}

async function readLimitedResponseText(response: Response): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > MAX_POLICY_BYTES) {
    throw new Error(`policy response exceeds ${MAX_POLICY_BYTES} bytes`)
  }
  const text = await response.text()
  if (Buffer.byteLength(text, 'utf8') > MAX_POLICY_BYTES) {
    throw new Error(`policy response exceeds ${MAX_POLICY_BYTES} bytes`)
  }
  return text
}

function parseBindingRecord(raw: unknown): EnterprisePolicyBinding | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const record = raw as Record<string, unknown>
  const binding: EnterprisePolicyBinding = {}
  if (typeof record['url'] === 'string' && record['url'].trim() !== '') binding.url = record['url'].trim()
  if (typeof record['filePath'] === 'string' && record['filePath'].trim() !== '') binding.filePath = record['filePath'].trim()
  if (record['inlinePolicy'] !== undefined) {
    const parsed = parseEnterprisePolicyWithDiagnostics(record['inlinePolicy'])
    if (parsed.ok) binding.inlinePolicy = parsed.document
  }
  if (typeof record['pubkey'] === 'string' && record['pubkey'].trim() !== '') binding.pubkey = record['pubkey'].trim()
  if (typeof record['authToken'] === 'string' && record['authToken'].trim() !== '') binding.authToken = record['authToken'].trim()
  if (typeof record['etag'] === 'string' && record['etag'].trim() !== '') binding.etag = record['etag'].trim()
  if (typeof record['lastSyncedAt'] === 'string' && record['lastSyncedAt'].trim() !== '') binding.lastSyncedAt = record['lastSyncedAt'].trim()
  if (binding.url === undefined && binding.filePath === undefined && binding.inlinePolicy === undefined) return undefined
  return binding
}

function parseCachedLayer(raw: unknown): CachedLayerRecord | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const record = raw as Record<string, unknown>
  const parsed = parseEnterprisePolicyWithDiagnostics(record['document'])
  if (!parsed.ok) return undefined
  const syncedAt = typeof record['syncedAt'] === 'string' && record['syncedAt'] !== '' ? record['syncedAt'] : new Date(0).toISOString()
  const etag = typeof record['etag'] === 'string' && record['etag'] !== '' ? record['etag'] : undefined
  return { document: parsed.document, syncedAt, ...(etag === undefined ? {} : { etag }) }
}

function parseCacheDocument(raw: unknown): PolicyCacheDocument {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { version: 1 }
  const record = raw as Record<string, unknown>
  if (record['version'] !== 1) return { version: 1 }
  const osManaged = parseCachedLayer(record['osManaged'])
  const userSubscription = parseCachedLayer(record['userSubscription'])
  return {
    version: 1,
    ...(osManaged === undefined ? {} : { osManaged }),
    ...(userSubscription === undefined ? {} : { userSubscription })
  }
}

function parseApprovalDocument(raw: unknown): PolicyApprovalDocument | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const record = raw as Record<string, unknown>
  if (record['version'] !== 1) return undefined
  if (typeof record['approvedFingerprint'] !== 'string' || record['approvedFingerprint'].trim() === '') return undefined
  const approvedAt = typeof record['approvedAt'] === 'string' && record['approvedAt'] !== '' ? record['approvedAt'] : new Date(0).toISOString()
  return { version: 1, approvedFingerprint: record['approvedFingerprint'].trim(), approvedAt }
}

function hasNonOsHighRiskContribution(layers: readonly PolicyLayerEntry[], effective: EnterprisePolicyDocument): boolean {
  const osDoc = layers.find(l => l.origin === 'os-managed')?.document
  if (osDoc === undefined) return computePolicyHighRiskSummary(effective).items.length > 0

  if (effective.governance.allowExternalHooks && !osDoc.governance.allowExternalHooks) return true
  if (effective.governance.allowExternalStdioMcp && !osDoc.governance.allowExternalStdioMcp) return true

  const osSourcesById = new Map(osDoc.managedSources.map(s => [s.id, s]))
  for (const src of effective.managedSources) {
    const base = osSourcesById.get(src.id)
    if (base === undefined || base.url !== src.url || base.kind !== src.kind || base.pinCommit !== src.pinCommit || base.sha256 !== src.sha256) {
      return true
    }
  }
  return false
}

function computeExpiryInfo(syncedAt: string, cacheMaxAgeHours: number | undefined): { expiresAt: string; expired: boolean } | undefined {
  const syncedMs = Date.parse(syncedAt)
  if (!Number.isFinite(syncedMs)) return undefined
  const hours = clampCacheMaxAgeHours(cacheMaxAgeHours ?? DEFAULT_POLICY_CACHE_MAX_AGE_HOURS)
  const expiresMs = syncedMs + hours * 3600_000
  return {
    expiresAt: new Date(expiresMs).toISOString(),
    expired: Date.now() > expiresMs
  }
}

function mergeOsDocuments(docs: readonly EnterprisePolicyDocument[]): EnterprisePolicyDocument | undefined {
  if (docs.length === 0) return undefined
  if (docs.length === 1) return docs[0]
  const osBehavior = docs.find(d => d.governance.managedSourcesBehavior !== undefined)?.governance.managedSourcesBehavior
  const merged = mergeEnterprisePolicies(
    docs.map(doc => ({
      origin: 'os-managed' as const,
      document: {
        ...doc,
        governance: { ...doc.governance, managedSourcesBehavior: 'merge' as const }
      }
    }))
  )
  if (merged === undefined) return undefined
  if (osBehavior === undefined) {
    const restGov = { ...merged.governance }
    delete restGov.managedSourcesBehavior
    return { ...merged, governance: restGov }
  }
  return { ...merged, governance: { ...merged.governance, managedSourcesBehavior: osBehavior } }
}

export class PolicyLoader {
  private readonly dataRoot: string
  private readonly cwd: string
  private readonly env: NodeJS.ProcessEnv
  private readonly platform: NodeJS.Platform
  private readonly fetchTimeoutMs: number
  private state: PolicyLoadState

  constructor(options: PolicyLoaderOptions) {
    this.dataRoot = options.dataRoot
    this.cwd = options.cwd ?? process.cwd()
    this.env = options.env ?? process.env
    this.platform = options.platform ?? process.platform
    this.fetchTimeoutMs = options.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS
    this.state = {
      effectivePolicy: undefined,
      layers: [],
      osManaged: false,
      binding: undefined,
      lastSyncedAt: undefined,
      lastSyncError: undefined,
      staleCache: false,
      diagnostics: [],
      dropInFiles: [],
      skippedLayers: [],
      cacheExpiresAt: undefined,
      cacheExpired: false,
      failClosedBlocked: false,
      seedDirs: parseSeedDirs(this.env['DSH_PLUGINS_SEED_DIR']),
      approvalRequired: false,
      approvalPendingFingerprint: undefined,
      approvalSummary: undefined
    }
  }

  private bindingPath(): string {
    return join(this.dataRoot, BINDING_FILE)
  }

  private cachePath(): string {
    return join(this.dataRoot, CACHE_FILE)
  }

  private approvalPath(): string {
    return join(this.dataRoot, APPROVAL_FILE)
  }

  private envToken(): string | undefined {
    const raw = this.env['DSH_PLUGINS_POLICY_TOKEN']?.trim()
    return raw !== undefined && raw !== '' ? raw : undefined
  }

  private allSecrets(binding?: EnterprisePolicyBinding): (string | undefined)[] {
    return [this.envToken(), binding?.authToken]
  }

  /** Return the latest evaluated policy state synchronously. */
  current(): PolicyLoadState {
    return this.state
  }

  /** Convenience evaluator over the current merged policy. */
  evaluator(): PolicyEvaluator {
    return createPolicyEvaluator(this.state.effectivePolicy)
  }

  /** Load local layers and verified cache without performing remote network requests. */
  async loadCached(): Promise<PolicyLoadState> {
    const [binding, cache, approval] = await Promise.all([this.readBinding(), this.readCache(), this.readApproval()])
    return this.evaluateLayers({ binding, cache, approval, fetchRemote: false })
  }

  /** Synchronize remote/local layers, verify signatures, update cache, and merge. */
  async sync(): Promise<PolicyLoadState> {
    const [binding, cache, approval] = await Promise.all([this.readBinding(), this.readCache(), this.readApproval()])
    return this.evaluateLayers({ binding, cache, approval, fetchRemote: true })
  }

  /** Bind a user subscription (URL, local file path, or inline policy) and sync immediately. */
  async bind(input: EnterprisePolicyBindInput): Promise<PolicyLoadState> {
    const hasUrl = typeof input.url === 'string' && input.url.trim() !== ''
    const hasFile = typeof input.filePath === 'string' && input.filePath.trim() !== ''
    const hasInline = input.inlinePolicy !== undefined
    if ([hasUrl, hasFile, hasInline].filter(Boolean).length !== 1) {
      throw new Error('Provide exactly one of url, filePath, or inlinePolicy when binding a policy.')
    }

    const pubkey = typeof input.pubkey === 'string' && input.pubkey.trim() !== '' ? input.pubkey.trim() : undefined
    if (pubkey !== undefined) parseSpkiKey(pubkey)

    const previousBinding = await this.readBinding()
    let authToken: string | undefined
    if (typeof input.authToken === 'string') {
      const cleaned = validateAuthToken(input.authToken)
      if (cleaned === REDACTED_VALUE) {
        authToken = previousBinding?.authToken
      } else if (cleaned !== '') {
        authToken = cleaned
      }
    }

    const nextBinding: EnterprisePolicyBinding = {
      ...(pubkey === undefined ? {} : { pubkey }),
      ...(authToken === undefined ? {} : { authToken })
    }
    if (hasUrl) {
      nextBinding.url = validateRemotePolicyUrl(input.url!).href
    } else if (hasFile) {
      const resolved = expandHome(input.filePath!.trim())
      if (!isAbsolute(resolved) || resolved.includes('..')) {
        throw new Error('Policy filePath must be an absolute path (or ~/...) without traversal.')
      }
      nextBinding.filePath = resolved
    } else {
      const parsed = parseEnterprisePolicyDocument(input.inlinePolicy)
      if (!parsed.ok) throw new Error(parsed.error)
      nextBinding.inlinePolicy = parsed.document
    }

    const [cache, approval] = await Promise.all([this.readCache(), this.readApproval()])
    // Verify before persisting so a bad URL/file/signature fails closed without overwriting a working binding.
    const verifiedUser = await this.resolveUserLayer(nextBinding, undefined, true)
    const now = new Date().toISOString()
    nextBinding.lastSyncedAt = now
    if (verifiedUser.etag !== undefined) nextBinding.etag = verifiedUser.etag
    await this.writeBinding(nextBinding)

    const nextCache: PolicyCacheDocument = {
      ...cache,
      userSubscription: {
        document: verifiedUser.document,
        syncedAt: now,
        ...(verifiedUser.etag === undefined ? {} : { etag: verifiedUser.etag })
      }
    }
    await this.writeCache(nextCache)

    try {
      return await this.evaluateLayers({ binding: nextBinding, cache: nextCache, approval, fetchRemote: false })
    } catch (error) {
      if (previousBinding !== undefined) await this.writeBinding(previousBinding)
      throw error
    }
  }

  /** Remove the user subscription binding, approval, and user cache; refused when OS-managed policy is active. */
  async unbind(): Promise<PolicyLoadState> {
    const current = await this.loadCached()
    if (current.osManaged) {
      throw new Error('Cannot unbind enterprise policy while an OS-managed policy is active.')
    }
    await this.removeBindingAndUserCache()
    return this.evaluateLayers({ binding: undefined, cache: await this.readCache(), approval: undefined, fetchRemote: false })
  }

  /** Approve the pending non-OS high-risk policy fingerprint and persist (`0600`). */
  async approve(fingerprint: string): Promise<PolicyLoadState> {
    const cleanFp = fingerprint.trim()
    if (cleanFp === '') {
      throw new Error('Approval fingerprint must not be empty.')
    }
    const effective = this.state.effectivePolicy
    if (effective === undefined) {
      throw new Error('No active enterprise policy to approve.')
    }
    const summary = computePolicyHighRiskSummary(effective)
    const expected = this.state.approvalPendingFingerprint ?? summary.fingerprint
    if (cleanFp !== expected) {
      throw new Error('Policy approval fingerprint mismatch; refresh policy and try again.')
    }
    const approval: PolicyApprovalDocument = {
      version: 1,
      approvedFingerprint: cleanFp,
      approvedAt: new Date().toISOString()
    }
    await this.writeApproval(approval)
    this.state = {
      ...this.state,
      approvalRequired: false,
      approvalPendingFingerprint: undefined,
      approvalSummary: undefined
    }
    return this.state
  }

  /** Build the redacted overview payload for UI and API consumers. */
  overview(): EnterprisePolicyOverview {
    const {
      effectivePolicy,
      layers,
      osManaged,
      binding,
      lastSyncedAt,
      lastSyncError,
      staleCache,
      diagnostics,
      dropInFiles,
      skippedLayers,
      cacheExpiresAt,
      cacheExpired,
      failClosedBlocked,
      seedDirs,
      approvalRequired,
      approvalPendingFingerprint,
      approvalSummary
    } = this.state
    const topOrigin: PolicyLayerOrigin | undefined = layers[0]?.origin
    return {
      active: effectivePolicy !== undefined,
      ...(effectivePolicy === undefined
        ? {
            governance: { ...DEFAULT_ENTERPRISE_GOVERNANCE },
            managedSourcesCount: 0,
            requiredCount: 0,
            recommendedCount: 0,
            blockedCount: 0,
            managedPresetsCount: 0
          }
        : {
            orgId: effectivePolicy.orgId,
            orgName: effectivePolicy.orgName,
            revision: effectivePolicy.revision,
            ...(effectivePolicy.channel === undefined ? {} : { channel: effectivePolicy.channel }),
            ...(effectivePolicy.syncIntervalMinutes === undefined ? {} : { syncIntervalMinutes: effectivePolicy.syncIntervalMinutes }),
            ...(topOrigin === undefined ? {} : { layer: topOrigin }),
            layers: layers.map(layer => layer.origin),
            governance: effectivePolicy.governance,
            ...(effectivePolicy.governance.managedSourcesBehavior === undefined ? {} : { managedSourcesBehavior: effectivePolicy.governance.managedSourcesBehavior }),
            managedSourcesCount: effectivePolicy.managedSources.length,
            requiredCount: effectivePolicy.extensions.required.length,
            recommendedCount: effectivePolicy.extensions.recommended.length,
            blockedCount: effectivePolicy.extensions.blocked.length,
            managedPresetsCount: effectivePolicy.managedPresets?.length ?? 0,
            managedSources: effectivePolicy.managedSources,
            requiredExtensions: effectivePolicy.extensions.required,
            recommendedExtensions: effectivePolicy.extensions.recommended,
            blockedRules: effectivePolicy.extensions.blocked,
            ...(effectivePolicy.managedPresets === undefined ? {} : { managedPresets: effectivePolicy.managedPresets })
          }),
      osManaged,
      ...(binding === undefined
        ? {}
        : {
            binding: {
              ...(binding.url === undefined ? {} : { url: redactUrl(binding.url) }),
              ...(binding.filePath === undefined ? {} : { filePath: binding.filePath }),
              ...(binding.inlinePolicy === undefined ? {} : { hasInline: true }),
              ...(binding.pubkey === undefined ? {} : { pubkey: binding.pubkey }),
              ...(binding.authToken === undefined || binding.authToken === '' ? {} : { hasAuthToken: true }),
              ...(binding.etag === undefined ? {} : { etag: binding.etag }),
              ...(binding.lastSyncedAt === undefined ? {} : { lastSyncedAt: binding.lastSyncedAt })
            }
          }),
      ...(lastSyncedAt === undefined ? {} : { lastSyncedAt }),
      ...(lastSyncError === undefined ? {} : { lastSyncError }),
      ...(staleCache ? { staleCache: true } : {}),
      ...(diagnostics.length === 0 ? {} : { diagnostics }),
      ...(dropInFiles.length === 0 ? {} : { dropInFiles }),
      ...(skippedLayers.length === 0 ? {} : { skippedLayers }),
      ...(cacheExpiresAt === undefined ? {} : { cacheExpiresAt }),
      ...(cacheExpired ? { cacheExpired: true } : {}),
      ...(failClosedBlocked ? { failClosedBlocked: true } : {}),
      ...(seedDirs.length === 0 ? {} : { seedDirs }),
      ...(approvalRequired ? { approvalRequired: true } : {}),
      ...(approvalPendingFingerprint === undefined ? {} : { approvalPendingFingerprint }),
      ...(approvalSummary === undefined ? {} : { approvalSummary })
    }
  }

  private async evaluateLayers(opts: {
    binding: EnterprisePolicyBinding | undefined
    cache: PolicyCacheDocument
    approval: PolicyApprovalDocument | undefined
    fetchRemote: boolean
  }): Promise<PolicyLoadState> {
    const layers: PolicyLayerEntry[] = []
    let nextCache: PolicyCacheDocument = { ...opts.cache }
    let nextBinding = opts.binding
    let cacheDirty = false
    let bindingDirty = false
    let staleCache = false
    let lastSyncedAt = opts.binding?.lastSyncedAt ?? opts.cache.userSubscription?.syncedAt ?? opts.cache.osManaged?.syncedAt
    const errors: string[] = []
    const diagnostics: PolicyDiagnostic[] = []
    const dropInFiles: string[] = []
    const skippedLayers: PolicyLayerOrigin[] = []
    const remoteSyncDates: { syncedAt: string; maxAgeHours?: number }[] = []
    let remoteSyncFailed = false
    let remoteForceHint = false

    // Layer 0: OS-managed
    const osResult = await this.loadOsManagedLayer(opts.cache.osManaged, opts.fetchRemote)
    diagnostics.push(...osResult.diagnostics)
    dropInFiles.push(...osResult.dropInFiles)
    if (osResult.layer !== undefined) {
      layers.push({ origin: 'os-managed', document: osResult.layer })
    } else if (osResult.configured) {
      skippedLayers.push('os-managed')
    }
    if (osResult.updatedCache !== undefined) {
      nextCache = { ...nextCache, osManaged: osResult.updatedCache }
      cacheDirty = true
      lastSyncedAt = osResult.updatedCache.syncedAt
    }
    if (osResult.stale) staleCache = true
    if (osResult.remoteFailed) remoteSyncFailed = true
    if (osResult.remoteSyncedAt !== undefined) {
      remoteSyncDates.push({ syncedAt: osResult.remoteSyncedAt, maxAgeHours: osResult.layer?.governance.cacheMaxAgeHours })
    }
    if (osResult.error !== undefined) errors.push(osResult.error)

    // Layer 1: User subscription
    if (nextBinding !== undefined) {
      const secrets = this.allSecrets(nextBinding)
      if (opts.fetchRemote || nextBinding.url === undefined) {
        try {
          const resolved = await this.resolveUserLayer(nextBinding, opts.cache.userSubscription, opts.fetchRemote)
          const now = resolved.syncedAt
          layers.push({ origin: 'user-subscription', document: resolved.document })
          diagnostics.push(...resolved.diagnostics)
          if (nextBinding.url !== undefined) {
            remoteSyncDates.push({ syncedAt: now, maxAgeHours: resolved.document.governance.cacheMaxAgeHours })
          }
          if (resolved.updated) {
            nextCache = {
              ...nextCache,
              userSubscription: {
                document: resolved.document,
                syncedAt: now,
                ...(resolved.etag === undefined ? {} : { etag: resolved.etag })
              }
            }
            cacheDirty = true
            nextBinding = {
              ...nextBinding,
              lastSyncedAt: now,
              ...(resolved.etag === undefined ? {} : { etag: resolved.etag })
            }
            bindingDirty = true
          }
          lastSyncedAt = now
        } catch (error) {
          const msg = policyErrorMessage(error, secrets)
          errors.push(msg)
          if (nextBinding.url !== undefined && opts.fetchRemote) remoteSyncFailed = true
          if (opts.cache.userSubscription !== undefined) {
            const cachedDoc = opts.cache.userSubscription.document
            if (cachedDoc.governance.forceRemoteRefresh) remoteForceHint = true
            layers.push({ origin: 'user-subscription', document: cachedDoc })
            staleCache = true
            if (nextBinding.url !== undefined) {
              remoteSyncDates.push({ syncedAt: opts.cache.userSubscription.syncedAt, maxAgeHours: cachedDoc.governance.cacheMaxAgeHours })
            }
            diagnostics.push({ severity: 'warn', layer: 'user-subscription', action: 'fallback', message: `Using cached subscription policy after error: ${msg}` })
          } else {
            skippedLayers.push('user-subscription')
            diagnostics.push({ severity: 'error', layer: 'user-subscription', action: 'withheld', message: msg })
          }
        }
      } else if (opts.cache.userSubscription !== undefined) {
        const cachedDoc = opts.cache.userSubscription.document
        layers.push({ origin: 'user-subscription', document: cachedDoc })
        remoteSyncDates.push({ syncedAt: opts.cache.userSubscription.syncedAt, maxAgeHours: cachedDoc.governance.cacheMaxAgeHours })
      } else {
        skippedLayers.push('user-subscription')
      }
    }

    // Layer 2: Workspace `.dsh/workspace-policy.json`
    const workspaceLayer = await this.readWorkspaceLayer()
    diagnostics.push(...workspaceLayer.diagnostics)
    if (workspaceLayer.document !== undefined) {
      layers.push({ origin: 'workspace', document: workspaceLayer.document })
    } else if (workspaceLayer.error !== undefined) {
      errors.push(workspaceLayer.error)
      skippedLayers.push('workspace')
    }

    if (cacheDirty) await this.writeCache(nextCache)
    if (bindingDirty && nextBinding !== undefined) await this.writeBinding(nextBinding)

    const effectivePolicy = mergeEnterprisePolicies(layers)
    if (effectivePolicy?.governance.managedSourcesBehavior === 'first-wins' && layers.length > 1) {
      for (const skipped of layers.slice(1)) {
        if (!skippedLayers.includes(skipped.origin)) skippedLayers.push(skipped.origin)
        diagnostics.push({
          severity: 'info',
          layer: skipped.origin,
          field: 'managedSourcesBehavior',
          action: 'withheld',
          message: `Layer "${skipped.origin}" sources overridden by higher layer managedSourcesBehavior: "first-wins".`
        })
      }
    }

    // Compute cache freshness across remote layers
    let cacheExpiresAt: string | undefined
    let cacheExpired = false
    for (const remote of remoteSyncDates) {
      const info = computeExpiryInfo(remote.syncedAt, remote.maxAgeHours ?? effectivePolicy?.governance.cacheMaxAgeHours)
      if (info === undefined) continue
      if (cacheExpiresAt === undefined || Date.parse(info.expiresAt) < Date.parse(cacheExpiresAt)) {
        cacheExpiresAt = info.expiresAt
      }
      if (info.expired) cacheExpired = true
    }

    const forceRemoteRefresh = effectivePolicy?.governance.forceRemoteRefresh === true || remoteForceHint
    const failClosedBlocked = forceRemoteRefresh && (remoteSyncFailed || cacheExpired)
    if (failClosedBlocked) {
      diagnostics.push({
        severity: 'error',
        field: 'forceRemoteRefresh',
        action: 'withheld',
        message: remoteSyncFailed ? 'Remote policy sync failed while forceRemoteRefresh is enabled.' : 'Cached remote policy expired while forceRemoteRefresh is enabled.'
      })
    }

    // High-risk approval check for non-OS policy layers
    let approvalRequired = false
    let approvalPendingFingerprint: string | undefined
    let approvalSummary: string[] | undefined
    if (effectivePolicy !== undefined && hasNonOsHighRiskContribution(layers, effectivePolicy)) {
      const summary = computePolicyHighRiskSummary(effectivePolicy)
      if (summary.items.length > 0 && opts.approval?.approvedFingerprint !== summary.fingerprint) {
        approvalRequired = true
        approvalPendingFingerprint = summary.fingerprint
        approvalSummary = summary.items
      }
    }

    this.state = {
      effectivePolicy,
      layers,
      osManaged: layers.some(layer => layer.origin === 'os-managed') || osResult.configured,
      binding: nextBinding,
      lastSyncedAt,
      lastSyncError: errors.length === 0 ? undefined : errors.join('; '),
      staleCache,
      diagnostics,
      dropInFiles,
      skippedLayers,
      cacheExpiresAt,
      cacheExpired,
      failClosedBlocked,
      seedDirs: parseSeedDirs(this.env['DSH_PLUGINS_SEED_DIR']),
      approvalRequired,
      approvalPendingFingerprint,
      approvalSummary
    }
    return this.state
  }

  private async readDropInDirectory(
    policyFilePath: string,
    pubkey: string | undefined
  ): Promise<{ docs: EnterprisePolicyDocument[]; dropInFiles: string[]; diagnostics: PolicyDiagnostic[] }> {
    const dropInDir = join(dirname(policyFilePath), 'managed-policy.d')
    let entries
    try {
      entries = await readdir(dropInDir, { withFileTypes: true })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT' || code === 'ENOTDIR') return { docs: [], dropInFiles: [], diagnostics: [] }
      throw error
    }

    const jsonEntries = entries
      .filter(entry => (entry.isFile() || entry.isSymbolicLink()) && !entry.name.startsWith('.') && entry.name.toLowerCase().endsWith('.json'))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

    const docs: EnterprisePolicyDocument[] = []
    const dropInFiles: string[] = []
    const diagnostics: PolicyDiagnostic[] = []
    for (const entry of jsonEntries) {
      dropInFiles.push(entry.name)
      const fullPath = join(dropInDir, entry.name)
      try {
        const loaded = await this.readLocalPolicyFile(fullPath, pubkey, true, 'os-managed')
        if (loaded !== undefined) {
          docs.push(loaded.document)
          diagnostics.push(...loaded.diagnostics)
        }
      } catch (error) {
        diagnostics.push({
          severity: 'error',
          layer: 'os-managed',
          field: `dropIn:${entry.name}`,
          action: 'warning',
          message: `Drop-in file "${entry.name}" skipped: ${policyErrorMessage(error)}`
        })
      }
    }
    return { docs, dropInFiles, diagnostics }
  }

  private async loadOsManagedLayer(
    cached: CachedLayerRecord | undefined,
    fetchRemote: boolean
  ): Promise<{
    configured: boolean
    layer?: EnterprisePolicyDocument
    updatedCache?: CachedLayerRecord
    stale?: boolean
    remoteFailed?: boolean
    remoteSyncedAt?: string
    error?: string
    diagnostics: PolicyDiagnostic[]
    dropInFiles: string[]
  }> {
    const explicitPath = this.env['DSH_PLUGINS_POLICY_PATH']?.trim()
    const explicitUrl = this.env['DSH_PLUGINS_POLICY_URL']?.trim()
    const pubkey = this.env['DSH_PLUGINS_POLICY_PUBKEY']?.trim() || undefined
    const envToken = this.envToken()

    if (explicitPath !== undefined && explicitPath !== '') {
      const targetPath = expandHome(explicitPath)
      const diagnostics: PolicyDiagnostic[] = []
      try {
        const primary = await this.readLocalPolicyFile(targetPath, pubkey, true, 'os-managed')
        if (primary !== undefined) diagnostics.push(...primary.diagnostics)
        const dropIns = await this.readDropInDirectory(targetPath, pubkey)
        diagnostics.push(...dropIns.diagnostics)
        const docs = [...(primary === undefined ? [] : [primary.document]), ...dropIns.docs]
        const layer = mergeOsDocuments(docs)
        return { configured: true, ...(layer === undefined ? {} : { layer }), diagnostics, dropInFiles: dropIns.dropInFiles }
      } catch (error) {
        const msg = `OS policy path error: ${policyErrorMessage(error)}`
        diagnostics.push({ severity: 'error', layer: 'os-managed', action: cached ? 'fallback' : 'withheld', message: msg })
        return {
          configured: true,
          ...(cached === undefined ? {} : { layer: cached.document, stale: true }),
          error: msg,
          diagnostics,
          dropInFiles: []
        }
      }
    }

    if (explicitUrl !== undefined && explicitUrl !== '') {
      if (!fetchRemote) {
        return {
          configured: true,
          ...(cached === undefined ? {} : { layer: cached.document, remoteSyncedAt: cached.syncedAt }),
          diagnostics: [],
          dropInFiles: []
        }
      }
      try {
        const fetched = await this.fetchRemotePolicy(explicitUrl, pubkey, cached?.etag, envToken, 'os-managed')
        const now = new Date().toISOString()
        if (fetched.status === 'not-modified' && cached !== undefined) {
          const updatedCache: CachedLayerRecord = { ...cached, syncedAt: now }
          return { configured: true, layer: cached.document, updatedCache, remoteSyncedAt: now, diagnostics: [], dropInFiles: [] }
        }
        if (fetched.status === 'updated') {
          const updatedCache: CachedLayerRecord = {
            document: fetched.document,
            syncedAt: now,
            ...(fetched.etag === undefined ? {} : { etag: fetched.etag })
          }
          return { configured: true, layer: fetched.document, updatedCache, remoteSyncedAt: now, diagnostics: fetched.diagnostics, dropInFiles: [] }
        }
        throw new Error('304 Not Modified received without a cached OS policy')
      } catch (error) {
        const msg = `OS policy sync failed: ${policyErrorMessage(error, [envToken])}`
        return {
          configured: true,
          ...(cached === undefined ? {} : { layer: cached.document, stale: true, remoteSyncedAt: cached.syncedAt }),
          remoteFailed: true,
          error: msg,
          diagnostics: [{ severity: 'error', layer: 'os-managed', action: cached ? 'fallback' : 'withheld', message: msg }],
          dropInFiles: []
        }
      }
    }

    const { primary, legacyWin32 } = defaultOsPolicyPaths(this.platform, this.env)
    const diagnostics: PolicyDiagnostic[] = []
    try {
      const primaryRes = await this.readLocalPolicyFile(primary, pubkey, false, 'os-managed')
      const primaryDropIns = await this.readDropInDirectory(primary, pubkey)
      if (primaryRes !== undefined || primaryDropIns.docs.length > 0 || primaryDropIns.dropInFiles.length > 0) {
        if (primaryRes !== undefined) diagnostics.push(...primaryRes.diagnostics)
        diagnostics.push(...primaryDropIns.diagnostics)
        const docs = [...(primaryRes === undefined ? [] : [primaryRes.document]), ...primaryDropIns.docs]
        const layer = mergeOsDocuments(docs)
        return {
          configured: layer !== undefined,
          ...(layer === undefined ? {} : { layer }),
          diagnostics,
          dropInFiles: primaryDropIns.dropInFiles
        }
      }

      // Windows legacy fallback: read-only if Program Files path is completely absent.
      if (legacyWin32 !== undefined) {
        const legacyRes = await this.readLocalPolicyFile(legacyWin32, pubkey, false, 'os-managed')
        if (legacyRes !== undefined) {
          diagnostics.push({
            severity: 'warn',
            layer: 'os-managed',
            field: 'osPath',
            action: 'fallback',
            message: LEGACY_PROGRAMDATA_WARN
          })
          diagnostics.push(...legacyRes.diagnostics)
          return { configured: true, layer: legacyRes.document, diagnostics, dropInFiles: [] }
        }
      }

      return { configured: false, diagnostics, dropInFiles: [] }
    } catch (error) {
      const msg = `OS managed policy invalid: ${policyErrorMessage(error)}`
      diagnostics.push({ severity: 'error', layer: 'os-managed', action: cached ? 'fallback' : 'withheld', message: msg })
      return {
        configured: true,
        ...(cached === undefined ? {} : { layer: cached.document, stale: true }),
        error: msg,
        diagnostics,
        dropInFiles: []
      }
    }
  }

  private async resolveUserLayer(
    binding: EnterprisePolicyBinding,
    cached: CachedLayerRecord | undefined,
    fetchRemote: boolean
  ): Promise<{ document: EnterprisePolicyDocument; etag?: string; syncedAt: string; updated: boolean; diagnostics: PolicyDiagnostic[] }> {
    const now = new Date().toISOString()
    if (binding.inlinePolicy !== undefined) {
      const parsed = parseEnterprisePolicyWithDiagnostics(binding.inlinePolicy)
      if (!parsed.ok) throw new Error(parsed.error)
      return {
        document: parsed.document,
        syncedAt: binding.lastSyncedAt ?? now,
        updated: cached === undefined,
        diagnostics: parsed.diagnostics.map(d => ({ ...d, layer: 'user-subscription' as const }))
      }
    }
    if (binding.filePath !== undefined) {
      const loaded = await this.readLocalPolicyFile(binding.filePath, binding.pubkey, true, 'user-subscription')
      if (loaded === undefined) throw new Error('bound policy file not found')
      return { document: loaded.document, syncedAt: now, updated: true, diagnostics: loaded.diagnostics }
    }
    if (binding.url !== undefined) {
      if (!fetchRemote && cached !== undefined) {
        return { document: cached.document, etag: cached.etag, syncedAt: cached.syncedAt, updated: false, diagnostics: [] }
      }
      const token = binding.authToken?.trim() || this.envToken()
      const fetched = await this.fetchRemotePolicy(binding.url, binding.pubkey, binding.etag ?? cached?.etag, token, 'user-subscription')
      if (fetched.status === 'not-modified') {
        if (cached === undefined) throw new Error('policy server returned 304 Not Modified without a cached document')
        return { document: cached.document, etag: cached.etag, syncedAt: now, updated: true, diagnostics: [] }
      }
      return {
        document: fetched.document,
        ...(fetched.etag === undefined ? {} : { etag: fetched.etag }),
        syncedAt: now,
        updated: true,
        diagnostics: fetched.diagnostics
      }
    }
    throw new Error('policy binding has no target')
  }

  private async readLocalPolicyFile(
    filePath: string,
    pubkey: string | undefined,
    required: boolean,
    layer: PolicyLayerOrigin
  ): Promise<{ document: EnterprisePolicyDocument; diagnostics: PolicyDiagnostic[] } | undefined> {
    let rawText: string
    try {
      rawText = await readFile(filePath, 'utf8')
    } catch (error) {
      if (!required && (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
      throw error
    }
    if (Buffer.byteLength(rawText, 'utf8') > MAX_POLICY_BYTES) {
      throw new Error(`policy file exceeds ${MAX_POLICY_BYTES} bytes`)
    }
    const parsedJson = JSON.parse(rawText) as unknown
    return verifyAndExtractDocumentWithDiagnostics(rawText, parsedJson, pubkey, layer, async () => {
      try {
        return await readFile(`${filePath}.sig`, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
        throw error
      }
    })
  }

  private async fetchRemotePolicy(
    rawUrl: string,
    pubkey: string | undefined,
    etag: string | undefined,
    authToken: string | undefined,
    layer: PolicyLayerOrigin
  ): Promise<{ status: 'not-modified' } | { status: 'updated'; document: EnterprisePolicyDocument; etag?: string; diagnostics: PolicyDiagnostic[] }> {
    const target = validateRemotePolicyUrl(rawUrl)
    const headers: Record<string, string> = {
      accept: 'application/json',
      'cache-control': 'no-cache'
    }
    if (etag !== undefined && etag !== '') headers['if-none-match'] = etag
    if (authToken !== undefined && authToken !== '') headers['authorization'] = `Bearer ${authToken}`
    const response = await fetch(target.href, {
      headers,
      signal: AbortSignal.timeout(this.fetchTimeoutMs),
      redirect: 'follow'
    })
    if (response.status === 304) return { status: 'not-modified' }
    if (!response.ok) throw new Error(`HTTP ${response.status} fetching policy`)
    const rawText = await readLimitedResponseText(response)
    const parsedJson = JSON.parse(rawText) as unknown
    const extracted = await verifyAndExtractDocumentWithDiagnostics(rawText, parsedJson, pubkey, layer, async () => {
      const sigTarget = new URL(`${target.href}.sig`)
      const sigHeaders: Record<string, string> = { 'cache-control': 'no-cache' }
      if (authToken !== undefined && authToken !== '' && sigTarget.origin === target.origin) {
        sigHeaders['authorization'] = `Bearer ${authToken}`
      }
      const sigRes = await fetch(sigTarget.href, {
        headers: sigHeaders,
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
        redirect: 'follow'
      })
      if (sigRes.status === 404) return undefined
      if (!sigRes.ok) throw new Error(`HTTP ${sigRes.status} fetching policy signature`)
      return readLimitedResponseText(sigRes)
    })
    const nextEtag = response.headers.get('etag')?.trim()
    return { status: 'updated', document: extracted.document, diagnostics: extracted.diagnostics, ...(nextEtag ? { etag: nextEtag } : {}) }
  }

  private async readWorkspaceLayer(): Promise<{ document?: EnterprisePolicyDocument; error?: string; diagnostics: PolicyDiagnostic[] }> {
    const workspaceFile = join(this.cwd, '.dsh', 'workspace-policy.json')
    try {
      const raw = await readJsonFile(workspaceFile)
      if (raw === undefined) return { diagnostics: [] }
      const parsed = parseEnterprisePolicyWithDiagnostics(raw)
      const diagnostics = parsed.diagnostics.map(d => ({ ...d, layer: 'workspace' as const }))
      if (!parsed.ok) return { error: `Workspace policy invalid: ${parsed.error}`, diagnostics }
      return { document: parsed.document, diagnostics }
    } catch (error) {
      const msg = `Workspace policy unreadable: ${policyErrorMessage(error)}`
      return { error: msg, diagnostics: [{ severity: 'error', layer: 'workspace', action: 'withheld', message: msg }] }
    }
  }

  private async readBinding(): Promise<EnterprisePolicyBinding | undefined> {
    try {
      return parseBindingRecord(await readJsonFile(this.bindingPath()))
    } catch {
      return undefined
    }
  }

  private async writeBinding(binding: EnterprisePolicyBinding): Promise<void> {
    const path = this.bindingPath()
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    await withFileLock(path, () => writeJsonDocument(path, binding))
  }

  private async readCache(): Promise<PolicyCacheDocument> {
    try {
      return parseCacheDocument(await readJsonFile(this.cachePath()))
    } catch {
      return { version: 1 }
    }
  }

  private async writeCache(cache: PolicyCacheDocument): Promise<void> {
    const path = this.cachePath()
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    await withFileLock(path, () => writeJsonDocument(path, cache))
  }

  private async readApproval(): Promise<PolicyApprovalDocument | undefined> {
    try {
      return parseApprovalDocument(await readJsonFile(this.approvalPath()))
    } catch {
      return undefined
    }
  }

  private async writeApproval(approval: PolicyApprovalDocument): Promise<void> {
    const path = this.approvalPath()
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    await withFileLock(path, () => writeJsonDocument(path, approval))
  }

  private async removeBindingAndUserCache(): Promise<void> {
    const bPath = this.bindingPath()
    const cPath = this.cachePath()
    const aPath = this.approvalPath()
    await mkdir(dirname(bPath), { recursive: true, mode: 0o700 })
    await withFileLock(bPath, () => rm(bPath, { force: true }))
    await withFileLock(aPath, () => rm(aPath, { force: true }))
    const cache = await this.readCache()
    if (cache.userSubscription !== undefined) {
      const next: PolicyCacheDocument = { version: 1, ...(cache.osManaged === undefined ? {} : { osManaged: cache.osManaged }) }
      await withFileLock(cPath, () => writeJsonDocument(cPath, next))
    }
  }
}
