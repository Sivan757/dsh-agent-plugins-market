/**
 * URL schema parser and builder for 1-click source/plugin import deep links.
 *
 * Accepts `dsh://agent-plugins/import?url=...`, `#/agent-plugins/import?url=...`,
 * `#/agent-plugins/market?import=...`, `?dsh_import=...`, or a bare `https://...`
 * Git/archive URL. Fails closed on unsupported protocols, embedded credentials,
 * control characters, or path traversal in optional `branch` / `plugin` params.
 */

const IMPORT_PROTOCOL_PREFIX = 'dsh://agent-plugins/import'
const IMPORT_HASH_PREFIX = '#/agent-plugins/import'
const MAX_IMPORT_INPUT_LENGTH = 2048
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/@-]+$/
const SAFE_PLUGIN_RE = /^[A-Za-z0-9._@-]+$/
const SAFE_SHA256_RE = /^[0-9a-f]{64}$/i
const SAFE_VERSION_RE = /^[A-Za-z0-9._+-]+$/

/** Parsed 1-click import intent validated from a URL schema or raw repository URL. */
export interface MarketImportIntent {
  url: string
  kind: 'git' | 'archive'
  branch?: string
  plugin?: string
  sha256?: string
  version?: string
  origin: 'protocol' | 'hash' | 'query' | 'raw-url'
}

export type ParseImportLinkResult = { ok: true; intent: MarketImportIntent } | { ok: false; error: string }

function hasControlChars(text: string): boolean {
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    if (code < 32 || code === 127) return true
  }
  return false
}

function inferKind(url: URL, explicitKind: string | null): 'git' | 'archive' | undefined {
  if (explicitKind !== null && explicitKind !== '') {
    if (explicitKind === 'git' || explicitKind === 'archive') return explicitKind
    return undefined
  }
  const lower = url.pathname.toLowerCase()
  if (lower.endsWith('.zip') || lower.endsWith('.tar.gz') || lower.endsWith('.tgz') || lower.endsWith('.tar')) {
    return 'archive'
  }
  return 'git'
}

function validateRemoteUrl(candidate: string): URL | undefined {
  if (candidate === '' || candidate.length > MAX_IMPORT_INPUT_LENGTH || hasControlChars(candidate)) return undefined
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' || parsed.hostname === '') return undefined
  if (parsed.username !== '' || parsed.password !== '') return undefined
  const segments = parsed.pathname.split('/')
  if (segments.some(seg => seg === '..')) return undefined
  return parsed
}

function validateBranch(raw: string | null): string | undefined | null {
  if (raw === null || raw.trim() === '') return undefined
  const val = raw.trim()
  if (val.length > 128 || val.includes('..') || val.startsWith('/') || val.includes('\\') || !SAFE_BRANCH_RE.test(val)) {
    return null
  }
  return val
}

function validatePlugin(raw: string | null): string | undefined | null {
  if (raw === null || raw.trim() === '') return undefined
  const val = raw.trim()
  if (val.length > 128 || val.includes('..') || !SAFE_PLUGIN_RE.test(val)) {
    return null
  }
  return val
}

function validateSha256(raw: string | null): string | undefined | null {
  if (raw === null || raw.trim() === '') return undefined
  const val = raw.trim().toLowerCase()
  if (!SAFE_SHA256_RE.test(val)) return null
  return val
}

function validateVersion(raw: string | null): string | undefined | null {
  if (raw === null || raw.trim() === '') return undefined
  const val = raw.trim()
  if (val.length > 64 || val.includes('..') || !SAFE_VERSION_RE.test(val)) {
    return null
  }
  return val
}

function parseParamsIntent(params: URLSearchParams, origin: MarketImportIntent['origin'], urlParamKey = 'url'): ParseImportLinkResult {
  const rawUrl = (params.get(urlParamKey) ?? params.get('source') ?? '').trim()
  if (rawUrl === '') return { ok: false, error: 'Missing required "url" parameter.' }
  const parsedUrl = validateRemoteUrl(rawUrl)
  if (parsedUrl === undefined) return { ok: false, error: 'Only clean https:// URLs without credentials or path traversal are allowed.' }
  const kind = inferKind(parsedUrl, params.get('kind'))
  if (kind === undefined) return { ok: false, error: 'Unsupported "kind"; expected "git" or "archive".' }
  const branch = validateBranch(params.get('branch'))
  if (branch === null) return { ok: false, error: 'Invalid "branch" parameter.' }
  const plugin = validatePlugin(params.get('plugin') ?? params.get('name'))
  if (plugin === null) return { ok: false, error: 'Invalid "plugin" identifier.' }
  const sha256 = validateSha256(params.get('sha256'))
  if (sha256 === null) return { ok: false, error: 'Invalid "sha256" checksum; expected 64 hex characters.' }
  if (sha256 !== undefined && kind !== 'archive') {
    return { ok: false, error: '"sha256" is only supported for archive imports.' }
  }
  const version = validateVersion(params.get('version'))
  if (version === null) return { ok: false, error: 'Invalid "version" parameter.' }
  return {
    ok: true,
    intent: {
      url: parsedUrl.href,
      kind,
      ...(branch === undefined ? {} : { branch }),
      ...(plugin === undefined ? {} : { plugin }),
      ...(sha256 === undefined ? {} : { sha256 }),
      ...(version === undefined ? {} : { version }),
      origin
    }
  }
}

/**
 * Parse a `dsh://agent-plugins/import`, `#/agent-plugins/import`, `?dsh_import=`, or raw `https://` URL.
 * Returns `{ ok: false, error }` for any invalid or unsafe payload.
 */
export function parseImportLink(raw: string): ParseImportLinkResult {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: false, error: 'Enter an import URL or repository address.' }
  if (trimmed.length > MAX_IMPORT_INPUT_LENGTH || hasControlChars(trimmed)) {
    return { ok: false, error: 'Import link contains invalid control characters or exceeds length limit.' }
  }

  // 1. Custom desktop protocol: dsh://agent-plugins/import?url=...
  if (trimmed.toLowerCase().startsWith('dsh://')) {
    let proto: URL
    try {
      proto = new URL(trimmed)
    } catch {
      return { ok: false, error: 'Malformed dsh:// import URL.' }
    }
    if (proto.hostname.toLowerCase() !== 'agent-plugins' || proto.pathname.replace(/\/+$/, '') !== '/import') {
      return { ok: false, error: 'Unsupported dsh:// import path; expected dsh://agent-plugins/import.' }
    }
    return parseParamsIntent(proto.searchParams, 'protocol')
  }

  // 2. Embedded or bare hash deep link: .../settings#/agent-plugins/import?url=... or #/agent-plugins/market?import=...
  const hashAt = trimmed.indexOf('#/')
  if (hashAt !== -1) {
    const hash = trimmed.slice(hashAt)
    const [hashPath, hashQuery = ''] = hash.split('?')
    if (hashPath === IMPORT_HASH_PREFIX) {
      return parseParamsIntent(new URLSearchParams(hashQuery), 'hash')
    }
    if (hashPath === '#/agent-plugins/market') {
      const params = new URLSearchParams(hashQuery)
      if (params.has('import') || params.has('url')) {
        return parseParamsIntent(params, 'hash', params.has('import') ? 'import' : 'url')
      }
    }
    if (trimmed.startsWith('#')) {
      return { ok: false, error: 'Unsupported hash import route; expected #/agent-plugins/import?url=...' }
    }
  }

  // 3. Bare query string (?dsh_import=...) or full http(s) page URL carrying ?dsh_import=...
  if (trimmed.startsWith('?')) {
    const params = new URLSearchParams(trimmed.slice(1))
    if (!params.has('dsh_import')) return { ok: false, error: 'Missing dsh_import query parameter.' }
    return parseParamsIntent(params, 'query', 'dsh_import')
  }

  const parsedCandidate = (() => {
    try {
      return new URL(trimmed)
    } catch {
      return undefined
    }
  })()

  if (parsedCandidate !== undefined && parsedCandidate.searchParams.has('dsh_import')) {
    return parseParamsIntent(parsedCandidate.searchParams, 'query', 'dsh_import')
  }

  // 4. Bare https:// Git or archive URL
  const direct = validateRemoteUrl(trimmed)
  if (direct === undefined) {
    return { ok: false, error: 'Unsupported URL; use dsh://agent-plugins/import?url=..., #/agent-plugins/import?url=..., or https://...' }
  }
  const kind = inferKind(direct, null) ?? 'git'
  return {
    ok: true,
    intent: {
      url: direct.href,
      kind,
      origin: 'raw-url'
    }
  }
}

/** Build a canonical `dsh://` or `#/agent-plugins/import` deep link from validated fields. */
export function buildImportDeepLink(
  input: { url: string; kind?: 'git' | 'archive'; branch?: string; plugin?: string; sha256?: string; version?: string },
  format: 'protocol' | 'hash' = 'protocol'
): string {
  const params = new URLSearchParams()
  params.set('url', input.url)
  if (input.plugin !== undefined && input.plugin !== '') params.set('plugin', input.plugin)
  if (input.branch !== undefined && input.branch !== '') params.set('branch', input.branch)
  if (input.kind !== undefined && input.kind !== 'git') params.set('kind', input.kind)
  if (input.version !== undefined && input.version !== '') params.set('version', input.version)
  if (input.sha256 !== undefined && input.sha256 !== '') params.set('sha256', input.sha256.toLowerCase())
  const base = format === 'hash' ? IMPORT_HASH_PREFIX : IMPORT_PROTOCOL_PREFIX
  return `${base}?${params.toString()}`
}
