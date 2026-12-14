/**
 * Three-layer GPO enterprise policy loader:
 *   Layer 0 (os-managed): DSH_PLUGINS_POLICY_PATH / DSH_PLUGINS_POLICY_URL / OS standard path
 *   Layer 1 (user-subscription): persisted `enterprise-policy-binding.json` in dataRoot
 *   Layer 2 (workspace): `<cwd>/.dsh/workspace-policy.json`
 *
 * Persists binding and last-known-good verified cache atomically via `writeJsonDocument`
 * and `withFileLock`. Fails closed on invalid documents or Ed25519 signature failures,
 * retaining the last-known-good verified cache with redacted diagnostics.
 */
import { createPublicKey, verify, type KeyObject } from 'node:crypto'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { withFileLock } from '@deepseek-ai/dsh-atomic-write'
import { readJsonFile, writeJsonDocument } from './json-file.js'
import { expandHome } from '../scanning/paths.js'
import { redactErrorMessage, redactFilePaths, redactUrl } from '../../../market-contracts/src/redaction.js'
import {
  createPolicyEvaluator,
  DEFAULT_ENTERPRISE_GOVERNANCE,
  mergeEnterprisePolicies,
  parseEnterprisePolicyDocument,
  type EnterprisePolicyBindInput,
  type EnterprisePolicyBinding,
  type EnterprisePolicyDocument,
  type EnterprisePolicyOverview,
  type PolicyEvaluator,
  type PolicyLayerEntry,
  type PolicyLayerOrigin
} from '../../../market-contracts/src/contracts/policy.js'

const BINDING_FILE = 'enterprise-policy-binding.json'
const CACHE_FILE = 'enterprise-policy-cache.json'
const MAX_POLICY_BYTES = 2 * 1024 * 1024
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
}

function defaultOsPolicyPath(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string {
  if (platform === 'darwin') return '/Library/Application Support/dsh-agent-plugins/managed-policy.json'
  if (platform === 'win32') return join(env['ProgramData'] ?? 'C:\\ProgramData', 'dsh-agent-plugins', 'managed-policy.json')
  return '/etc/dsh-agent-plugins/managed-policy.json'
}

function policyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return redactFilePaths(redactErrorMessage(raw))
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

async function verifyAndExtractDocument(
  rawText: string,
  parsedJson: unknown,
  pubkeyRaw: string | undefined,
  fetchDetachedSig: () => Promise<string | undefined>
): Promise<EnterprisePolicyDocument> {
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

  const result = parseEnterprisePolicyDocument(candidate)
  if (!result.ok) throw new Error(result.error)
  return result.document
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
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('policy URL must not contain embedded credentials')
  }
  return parsed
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
    const parsed = parseEnterprisePolicyDocument(record['inlinePolicy'])
    if (parsed.ok) binding.inlinePolicy = parsed.document
  }
  if (typeof record['pubkey'] === 'string' && record['pubkey'].trim() !== '') binding.pubkey = record['pubkey'].trim()
  if (typeof record['etag'] === 'string' && record['etag'].trim() !== '') binding.etag = record['etag'].trim()
  if (typeof record['lastSyncedAt'] === 'string' && record['lastSyncedAt'].trim() !== '') binding.lastSyncedAt = record['lastSyncedAt'].trim()
  if (binding.url === undefined && binding.filePath === undefined && binding.inlinePolicy === undefined) return undefined
  return binding
}

function parseCachedLayer(raw: unknown): CachedLayerRecord | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const record = raw as Record<string, unknown>
  const parsed = parseEnterprisePolicyDocument(record['document'])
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

export class PolicyLoader {
  private readonly dataRoot: string
  private readonly cwd: string
  private readonly env: NodeJS.ProcessEnv
  private readonly platform: NodeJS.Platform
  private readonly fetchTimeoutMs: number
  private state: PolicyLoadState = {
    effectivePolicy: undefined,
    layers: [],
    osManaged: false,
    binding: undefined,
    lastSyncedAt: undefined,
    lastSyncError: undefined,
    staleCache: false
  }

  constructor(options: PolicyLoaderOptions) {
    this.dataRoot = options.dataRoot
    this.cwd = options.cwd ?? process.cwd()
    this.env = options.env ?? process.env
    this.platform = options.platform ?? process.platform
    this.fetchTimeoutMs = options.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS
  }

  private bindingPath(): string {
    return join(this.dataRoot, BINDING_FILE)
  }

  private cachePath(): string {
    return join(this.dataRoot, CACHE_FILE)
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
    const [binding, cache] = await Promise.all([this.readBinding(), this.readCache()])
    return this.evaluateLayers({ binding, cache, fetchRemote: false })
  }

  /** Synchronize remote/local layers, verify signatures, update cache, and merge. */
  async sync(): Promise<PolicyLoadState> {
    const [binding, cache] = await Promise.all([this.readBinding(), this.readCache()])
    return this.evaluateLayers({ binding, cache, fetchRemote: true })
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

    const nextBinding: EnterprisePolicyBinding = { ...(pubkey === undefined ? {} : { pubkey }) }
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

    const previousBinding = await this.readBinding()
    const cache = await this.readCache()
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
      return await this.evaluateLayers({ binding: nextBinding, cache: nextCache, fetchRemote: false })
    } catch (error) {
      if (previousBinding !== undefined) await this.writeBinding(previousBinding)
      throw error
    }
  }

  /** Remove the user subscription binding and cache; refused when OS-managed policy is active. */
  async unbind(): Promise<PolicyLoadState> {
    const current = await this.loadCached()
    if (current.osManaged) {
      throw new Error('Cannot unbind enterprise policy while an OS-managed policy is active.')
    }
    await this.removeBindingAndUserCache()
    return this.evaluateLayers({ binding: undefined, cache: await this.readCache(), fetchRemote: false })
  }

  /** Build the redacted overview payload for UI and API consumers. */
  overview(): EnterprisePolicyOverview {
    const { effectivePolicy, layers, osManaged, binding, lastSyncedAt, lastSyncError, staleCache } = this.state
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
              ...(binding.etag === undefined ? {} : { etag: binding.etag }),
              ...(binding.lastSyncedAt === undefined ? {} : { lastSyncedAt: binding.lastSyncedAt })
            }
          }),
      ...(lastSyncedAt === undefined ? {} : { lastSyncedAt }),
      ...(lastSyncError === undefined ? {} : { lastSyncError }),
      ...(staleCache ? { staleCache: true } : {})
    }
  }

  private async evaluateLayers(opts: { binding: EnterprisePolicyBinding | undefined; cache: PolicyCacheDocument; fetchRemote: boolean }): Promise<PolicyLoadState> {
    const layers: PolicyLayerEntry[] = []
    let nextCache: PolicyCacheDocument = { ...opts.cache }
    let nextBinding = opts.binding
    let cacheDirty = false
    let bindingDirty = false
    let staleCache = false
    let lastSyncedAt = opts.binding?.lastSyncedAt ?? opts.cache.userSubscription?.syncedAt ?? opts.cache.osManaged?.syncedAt
    const errors: string[] = []

    // Layer 0: OS-managed
    const osResult = await this.loadOsManagedLayer(opts.cache.osManaged, opts.fetchRemote)
    if (osResult.layer !== undefined) {
      layers.push({ origin: 'os-managed', document: osResult.layer })
    }
    if (osResult.updatedCache !== undefined) {
      nextCache = { ...nextCache, osManaged: osResult.updatedCache }
      cacheDirty = true
      lastSyncedAt = osResult.updatedCache.syncedAt
    }
    if (osResult.stale) staleCache = true
    if (osResult.error !== undefined) errors.push(osResult.error)

    // Layer 1: User subscription
    if (nextBinding !== undefined) {
      if (opts.fetchRemote || nextBinding.url === undefined) {
        try {
          const resolved = await this.resolveUserLayer(nextBinding, opts.cache.userSubscription, opts.fetchRemote)
          const now = resolved.syncedAt
          layers.push({ origin: 'user-subscription', document: resolved.document })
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
          errors.push(policyErrorMessage(error))
          if (opts.cache.userSubscription !== undefined) {
            layers.push({ origin: 'user-subscription', document: opts.cache.userSubscription.document })
            staleCache = true
          }
        }
      } else if (opts.cache.userSubscription !== undefined) {
        layers.push({ origin: 'user-subscription', document: opts.cache.userSubscription.document })
      }
    }

    // Layer 2: Workspace `.dsh/workspace-policy.json`
    const workspaceLayer = await this.readWorkspaceLayer()
    if (workspaceLayer.document !== undefined) {
      layers.push({ origin: 'workspace', document: workspaceLayer.document })
    }
    if (workspaceLayer.error !== undefined) {
      errors.push(workspaceLayer.error)
    }

    if (cacheDirty) await this.writeCache(nextCache)
    if (bindingDirty && nextBinding !== undefined) await this.writeBinding(nextBinding)

    const effectivePolicy = mergeEnterprisePolicies(layers)
    this.state = {
      effectivePolicy,
      layers,
      osManaged: layers.some(layer => layer.origin === 'os-managed') || osResult.configured,
      binding: nextBinding,
      lastSyncedAt,
      lastSyncError: errors.length === 0 ? undefined : errors.join('; '),
      staleCache
    }
    return this.state
  }

  private async loadOsManagedLayer(
    cached: CachedLayerRecord | undefined,
    fetchRemote: boolean
  ): Promise<{ configured: boolean; layer?: EnterprisePolicyDocument; updatedCache?: CachedLayerRecord; stale?: boolean; error?: string }> {
    const explicitPath = this.env['DSH_PLUGINS_POLICY_PATH']?.trim()
    const explicitUrl = this.env['DSH_PLUGINS_POLICY_URL']?.trim()
    const pubkey = this.env['DSH_PLUGINS_POLICY_PUBKEY']?.trim() || undefined

    if (explicitPath !== undefined && explicitPath !== '') {
      try {
        const doc = await this.readLocalPolicyFile(expandHome(explicitPath), pubkey, true)
        return { configured: true, ...(doc === undefined ? {} : { layer: doc }) }
      } catch (error) {
        return {
          configured: true,
          ...(cached === undefined ? {} : { layer: cached.document, stale: true }),
          error: `OS policy path error: ${policyErrorMessage(error)}`
        }
      }
    }

    if (explicitUrl !== undefined && explicitUrl !== '') {
      if (!fetchRemote) {
        return { configured: true, ...(cached === undefined ? {} : { layer: cached.document }) }
      }
      try {
        const fetched = await this.fetchRemotePolicy(explicitUrl, pubkey, cached?.etag)
        const now = new Date().toISOString()
        if (fetched.status === 'not-modified' && cached !== undefined) {
          const updatedCache: CachedLayerRecord = { ...cached, syncedAt: now }
          return { configured: true, layer: cached.document, updatedCache }
        }
        if (fetched.status === 'updated') {
          const updatedCache: CachedLayerRecord = {
            document: fetched.document,
            syncedAt: now,
            ...(fetched.etag === undefined ? {} : { etag: fetched.etag })
          }
          return { configured: true, layer: fetched.document, updatedCache }
        }
        throw new Error('304 Not Modified received without a cached OS policy')
      } catch (error) {
        return {
          configured: true,
          ...(cached === undefined ? {} : { layer: cached.document, stale: true }),
          error: `OS policy sync failed: ${policyErrorMessage(error)}`
        }
      }
    }

    const stdPath = defaultOsPolicyPath(this.platform, this.env)
    try {
      const doc = await this.readLocalPolicyFile(stdPath, pubkey, false)
      return { configured: doc !== undefined, ...(doc === undefined ? {} : { layer: doc }) }
    } catch (error) {
      return {
        configured: true,
        ...(cached === undefined ? {} : { layer: cached.document, stale: true }),
        error: `OS managed policy invalid: ${policyErrorMessage(error)}`
      }
    }
  }

  private async resolveUserLayer(
    binding: EnterprisePolicyBinding,
    cached: CachedLayerRecord | undefined,
    fetchRemote: boolean
  ): Promise<{ document: EnterprisePolicyDocument; etag?: string; syncedAt: string; updated: boolean }> {
    const now = new Date().toISOString()
    if (binding.inlinePolicy !== undefined) {
      const parsed = parseEnterprisePolicyDocument(binding.inlinePolicy)
      if (!parsed.ok) throw new Error(parsed.error)
      return { document: parsed.document, syncedAt: binding.lastSyncedAt ?? now, updated: cached === undefined }
    }
    if (binding.filePath !== undefined) {
      const doc = await this.readLocalPolicyFile(binding.filePath, binding.pubkey, true)
      if (doc === undefined) throw new Error('bound policy file not found')
      return { document: doc, syncedAt: now, updated: true }
    }
    if (binding.url !== undefined) {
      if (!fetchRemote && cached !== undefined) {
        return { document: cached.document, etag: cached.etag, syncedAt: cached.syncedAt, updated: false }
      }
      const fetched = await this.fetchRemotePolicy(binding.url, binding.pubkey, binding.etag ?? cached?.etag)
      if (fetched.status === 'not-modified') {
        if (cached === undefined) throw new Error('policy server returned 304 Not Modified without a cached document')
        return { document: cached.document, etag: cached.etag, syncedAt: now, updated: true }
      }
      return { document: fetched.document, ...(fetched.etag === undefined ? {} : { etag: fetched.etag }), syncedAt: now, updated: true }
    }
    throw new Error('policy binding has no target')
  }

  private async readLocalPolicyFile(filePath: string, pubkey: string | undefined, required: boolean): Promise<EnterprisePolicyDocument | undefined> {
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
    return verifyAndExtractDocument(rawText, parsedJson, pubkey, async () => {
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
    etag: string | undefined
  ): Promise<{ status: 'not-modified' } | { status: 'updated'; document: EnterprisePolicyDocument; etag?: string }> {
    const target = validateRemotePolicyUrl(rawUrl)
    const headers: Record<string, string> = { accept: 'application/json' }
    if (etag !== undefined && etag !== '') headers['if-none-match'] = etag
    const response = await fetch(target.href, {
      headers,
      signal: AbortSignal.timeout(this.fetchTimeoutMs),
      redirect: 'follow'
    })
    if (response.status === 304) return { status: 'not-modified' }
    if (!response.ok) throw new Error(`HTTP ${response.status} fetching policy`)
    const rawText = await readLimitedResponseText(response)
    const parsedJson = JSON.parse(rawText) as unknown
    const document = await verifyAndExtractDocument(rawText, parsedJson, pubkey, async () => {
      const sigRes = await fetch(`${target.href}.sig`, {
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
        redirect: 'follow'
      })
      if (sigRes.status === 404) return undefined
      if (!sigRes.ok) throw new Error(`HTTP ${sigRes.status} fetching policy signature`)
      return readLimitedResponseText(sigRes)
    })
    const nextEtag = response.headers.get('etag')?.trim()
    return { status: 'updated', document, ...(nextEtag ? { etag: nextEtag } : {}) }
  }

  private async readWorkspaceLayer(): Promise<{ document?: EnterprisePolicyDocument; error?: string }> {
    const workspaceFile = join(this.cwd, '.dsh', 'workspace-policy.json')
    try {
      const raw = await readJsonFile(workspaceFile)
      if (raw === undefined) return {}
      const parsed = parseEnterprisePolicyDocument(raw)
      if (!parsed.ok) return { error: `Workspace policy invalid: ${parsed.error}` }
      return { document: parsed.document }
    } catch (error) {
      return { error: `Workspace policy unreadable: ${policyErrorMessage(error)}` }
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

  private async removeBindingAndUserCache(): Promise<void> {
    const bPath = this.bindingPath()
    const cPath = this.cachePath()
    await mkdir(dirname(bPath), { recursive: true, mode: 0o700 })
    await withFileLock(bPath, () => rm(bPath, { force: true }))
    const cache = await this.readCache()
    if (cache.userSubscription !== undefined) {
      const next: PolicyCacheDocument = { version: 1, ...(cache.osManaged === undefined ? {} : { osManaged: cache.osManaged }) }
      await withFileLock(cPath, () => writeJsonDocument(cPath, next))
    }
  }
}
