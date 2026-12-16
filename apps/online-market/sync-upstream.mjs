#!/usr/bin/env node
/**
 * Real Upstream GitHub Sync & ToolBay Persistent Tables Engine for DSH Online Market.
 *
 * Splits lightweight metadata/index (`catalog_entries`) from heavy Markdown bodies (`catalog_docs`):
 *   - `upstream_sources` : upstream repo & first-party sync targets (key: `sourceId`)
 *   - `catalog_entries`  : slim ~3-5 KB/row metadata + component index (key: `entryId`)
 *   - `catalog_docs`     : full README, subPlugins & component `bodyMarkdown` (key: `entryId`)
 *   - `catalog_stacks`   : curated extension stacks with token totals (key: `stackId`)
 *
 * Supports:
 *   --bootstrap       Additively seed missing `upstream_sources` & `catalog_stacks` from sources.json (never overwrites admin edits)
 *   --sync            Sync enabled sources (first-party local disk + live GitHub REST/raw APIs)
 *   --push-toolbay    Upsert synced rows to ToolBay tables + write `market_config` & slim `catalog` KV
 *   --out <path>      Write synced output JSON to disk
 *   --dry-run         Perform sync without mutating ToolBay tables/KV
 *   --only <ids>      Comma-separated entry IDs to sync (merges onto full catalog without dropping other entries)
 *   --self-test       Run offline unit tests
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  COMPONENT_KINDS,
  PLACEHOLDER_LEAK_RE,
  SOURCES_PATH,
  buildComponentsIndex,
  computeComponentCost,
  computeDistribution,
  computeRiskTier,
  countReferencedExtraFiles,
  estimateExternalContextTokens,
  extractProseParagraphs,
  loadFirstPartyTranslations,
  normalizeEntryType,
  normalizePluginSelector,
  parseFrontmatter,
  parseHookEntries,
  parseLspEntries,
  parseMcpEntries,
  redactSecrets,
  sanitizeTerminology,
  sanitizeValue,
  scanFirstPartyPlugin,
  sha256Hex,
  stripFrontmatter,
  truncateUtf8Bytes
} from './build.mjs'
import { classifyTreePaths, parseHttpsGitRepo } from './ingest.mjs'
import {
  DEFAULT_README_TRANSLATE_MAX_BYTES,
  README_TRUNCATION_NOTE,
  execCurlRequest,
  hasLeakedPlaceholder,
  hasProxyEnv,
  sliceMarkdownToByteLimit,
  translateMarkdownToZh,
  translateTextsBatch
} from './translate-docs.mjs'

const TRANSLATION_MASK_VERSION = 2

const DEFAULT_SERVER = 'https://toolbay.kapukapu.cn'
const DEFAULT_SLUG = 'agent-plugins-market'
const ADMIN_USER_IDS = ['lnaez5cxnacd861']
const ADMIN_EMAILS = ['zifanuu@gmail.com']

const COMPONENT_FULL_FETCH_THRESHOLD = 40
const INLINE_DOCS_SOFT_LIMIT_BYTES = 750 * 1024
const TOOLBAY_ROW_HARD_LIMIT_BYTES = 1400 * 1024
const README_MAX_BYTES = 80 * 1024
const MEGA_REPO_MAX_INDEXED_PER_SURFACE = 200
const MEGA_REPO_MAX_SUBPLUGINS = 200
const MAX_DOC_KV_KEYS = 150
const COMPONENTS_INDEX_KV_HARD_LIMIT_BYTES = 1480 * 1024

function canonicalJson(val) {
  if (Array.isArray(val)) return `[${val.map(canonicalJson).join(',')}]`
  if (val && typeof val === 'object') {
    const keys = Object.keys(val).sort()
    return `{${keys
      .filter(k => val[k] !== undefined)
      .map(k => `${JSON.stringify(k)}:${canonicalJson(val[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(val)
}

const MARKETPLACE_MANIFEST_RE = /^(?:(?:\.claude-plugin|\.cursor-plugin|\.codex-plugin|\.kimi-plugin|\.plugin|\.agents\/plugins|\.github\/plugin)\/)?marketplace\.json$/i
const PLUGIN_MANIFEST_RE = /^(?:.*\/)?(?:(?:\.claude-plugin|\.codex-plugin|\.cursor-plugin|\.kimi-plugin|\.plugin|\.zcode-plugin|\.qoder-plugin)\/)?plugin\.json$/i

function option(argv, name) {
  const idx = argv.indexOf(`--${name}`)
  return idx === -1 || argv[idx + 1] === undefined ? undefined : argv[idx + 1]
}

function encodePathSegments(filePath) {
  return String(filePath)
    .split('/')
    .filter(Boolean)
    .map(seg => encodeURIComponent(seg))
    .join('/')
}

export { truncateUtf8Bytes }

export function resolveGitHubToken() {
  const fromEnv = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim()
  if (fromEnv) return fromEnv
  try {
    return execFileSync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return ''
  }
}

export function resolveToolBayConfig() {
  const candidates = [
    process.env.TOOLBAY_CONFIG_PATH ? resolve(process.env.TOOLBAY_CONFIG_PATH) : '',
    join(os.homedir(), '.config', 'toolbay', 'config.json'),
    join(os.homedir(), '.toolbay', 'config.json')
  ].filter(Boolean)

  let stored = {}
  for (const cfgPath of candidates) {
    if (!existsSync(cfgPath)) continue
    try {
      stored = JSON.parse(readFileSync(cfgPath, 'utf8'))
      break
    } catch {
      stored = {}
    }
  }
  const server = String(process.env.TOOLBAY_SERVER || stored.server || DEFAULT_SERVER)
    .trim()
    .replace(/\/+$/, '')
  const token = String(process.env.TOOLBAY_TOKEN || stored.token || '').trim()
  return { server: server || DEFAULT_SERVER, token, user: stored.user || null }
}

async function fetchWithRetry(url, init = {}, retries = 4, timeoutMs = 120000) {
  let lastError = null
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const res = await fetch(url, { ...init, signal: controller.signal })
        const text = await res.text()
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
          await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
          continue
        }
        return { ok: res.ok, status: res.status, statusText: res.statusText, headers: res.headers, text }
      } finally {
        clearTimeout(timer)
      }
    } catch (err) {
      lastError = err
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
      }
    }
  }
  const causeMsg = lastError?.cause?.code || lastError?.cause?.message || ''
  if (lastError && causeMsg) {
    throw new Error(`${lastError.message} (${causeMsg})`)
  }
  throw lastError ?? new Error(`Fetch failed for ${url}`)
}

async function githubRequest(urlPath, token) {
  const url = urlPath.startsWith('https://') ? urlPath : `https://api.github.com${urlPath}`
  const headers = {
    'user-agent': 'dsh-online-market-sync',
    accept: 'application/vnd.github+json'
  }
  if (token) {
    headers.authorization = `Bearer ${token}`
  }
  const res = await fetchWithRetry(url, { headers })
  let data = null
  try {
    data = JSON.parse(res.text)
  } catch {
    data = res.text
  }
  if (!res.ok) {
    const remaining = res.headers.get('x-ratelimit-remaining')
    const reset = res.headers.get('x-ratelimit-reset')
    const msg = (data && typeof data === 'object' && data.message) || res.statusText || `GitHub HTTP ${res.status}`
    const rateNote = remaining === '0' && reset ? ` (rate limit resets at ${new Date(Number(reset) * 1000).toISOString()})` : ''
    const err = new Error(`GitHub API ${res.status}: ${msg}${rateNote}`)
    err.status = res.status
    throw err
  }
  return data
}

async function fetchRawRepoFile(owner, repo, ref, filePath, token) {
  const encodedPath = encodePathSegments(filePath)
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(ref)}/${encodedPath}`
  try {
    const rawRes = await fetchWithRetry(rawUrl, {
      headers: { 'user-agent': 'dsh-online-market-sync' }
    })
    if (rawRes.ok) {
      return rawRes.text
    }
  } catch {
    // Fall back to authenticated GitHub Contents API
  }
  const contents = await githubRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`, token)
  if (contents && typeof contents === 'object' && typeof contents.content === 'string') {
    return Buffer.from(contents.content.replace(/\r?\n/g, ''), 'base64').toString('utf8')
  }
  throw new Error(`Unable to read file ${filePath} from ${owner}/${repo}@${ref}`)
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length)
  let nextIdx = 0
  const runners = Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx
      nextIdx += 1
      results[idx] = await worker(items[idx], idx)
    }
  })
  await Promise.all(runners)
  return results
}

function shouldSkipDiscoveredPath(p) {
  const lower = p.toLowerCase()
  return (
    lower.includes('node_modules/') ||
    lower.startsWith('.git/') ||
    lower.includes('/.git/') ||
    lower.includes('/fixtures/') ||
    lower.includes('/evals/') ||
    lower.includes('/testdata/')
  )
}

export function discoverRepoFiles(paths) {
  const normalized = paths.map(p => String(p).replace(/^\/+/, '')).filter(Boolean)
  const skills = []
  const seenSkillPaths = new Set()
  const commands = []
  const seenCmdPaths = new Set()
  const agents = []
  const seenAgentPaths = new Set()
  const outputStyles = []
  const seenStylePaths = new Set()
  const mcpConfigs = []
  const hookConfigs = []
  const lspConfigs = []
  const marketplaceManifests = []
  const pluginManifests = []

  for (const p of normalized) {
    if (shouldSkipDiscoveredPath(p)) continue
    const skillMatch = /^(?:.*\/)?skills\/([^/]+)\/SKILL\.md$/i.exec(p)
    if (skillMatch && !seenSkillPaths.has(p)) {
      seenSkillPaths.add(p)
      skills.push({ name: skillMatch[1], sourcePath: p })
      continue
    }
    const cmdMatch = /^(?:.*\/)?commands\/([^/]+)\.md$/i.exec(p)
    if (cmdMatch && !/^(?:readme|index)$/i.test(cmdMatch[1]) && !seenCmdPaths.has(p)) {
      seenCmdPaths.add(p)
      commands.push({ name: cmdMatch[1], sourcePath: p })
      continue
    }
    const agentMatch = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
    if (agentMatch && !/^(?:readme|index)$/i.test(agentMatch[1]) && !seenAgentPaths.has(p)) {
      seenAgentPaths.add(p)
      agents.push({ name: agentMatch[1], sourcePath: p })
      continue
    }
    const styleMatch = /^(?:.*\/)?output-styles\/(?:.*\/)?([^/]+)\.md$/i.exec(p)
    if (styleMatch && !/^(?:readme|index)$/i.test(styleMatch[1]) && !seenStylePaths.has(p)) {
      seenStylePaths.add(p)
      outputStyles.push({ name: styleMatch[1], sourcePath: p })
      continue
    }
    if (/^(?:.*\/)?\.?mcp\.json$/i.test(p)) {
      mcpConfigs.push(p)
    } else if (/^(?:.*\/)?(?:hooks\/hooks|hooks|qoder-hooks)\.json$/i.test(p)) {
      hookConfigs.push(p)
    } else if (/^(?:.*\/)?\.?lsp\.json$/i.test(p)) {
      lspConfigs.push(p)
    } else if (MARKETPLACE_MANIFEST_RE.test(p)) {
      marketplaceManifests.push(p)
    } else if (PLUGIN_MANIFEST_RE.test(p)) {
      pluginManifests.push(p)
    }
  }

  // Fallback for skill collections that place `<skill>/SKILL.md` outside a `skills/` parent
  for (const p of normalized) {
    if (shouldSkipDiscoveredPath(p) || seenSkillPaths.has(p)) continue
    const flatMatch = /^(?:.*\/)?([^/]+)\/SKILL\.md$/i.exec(p)
    if (flatMatch) {
      seenSkillPaths.add(p)
      skills.push({ name: flatMatch[1], sourcePath: p })
    }
  }

  const byPath = (a, b) => a.sourcePath.localeCompare(b.sourcePath)
  skills.sort(byPath)
  commands.sort(byPath)
  agents.sort(byPath)
  outputStyles.sort(byPath)

  return {
    skills,
    commands,
    agents,
    outputStyles,
    mcpConfigs: mcpConfigs.sort(),
    hookConfigs: hookConfigs.sort(),
    lspConfigs: lspConfigs.sort(),
    marketplaceManifests: marketplaceManifests.sort(),
    pluginManifests: pluginManifests.sort()
  }
}

export function buildGitHubBlobUrl(owner, repo, branch, sourcePath) {
  return `https://github.com/${owner}/${repo}/blob/${encodeURIComponent(branch)}/${encodePathSegments(sourcePath)}`
}

export function parseUpstreamComponentMarkdown(surface, fallbackName, sourcePath, fileUrl, rawMarkdown, { extraFilesCount = 0 } = {}) {
  const fm = parseFrontmatter(rawMarkdown)
  const paragraphs = extractProseParagraphs(rawMarkdown)
  const firstParagraph = paragraphs[0] || ''
  const description = fm.description || firstParagraph || fallbackName
  const bodyMarkdown = stripFrontmatter(rawMarkdown).trim()
  const baseName = fm.name || fallbackName
  const extraCount = Math.max(Number(extraFilesCount) || 0, countReferencedExtraFiles(bodyMarkdown))

  if (surface === 'commands') {
    const rawCmd = String(baseName).replace(/^\//, '')
    const item = {
      name: `/${rawCmd}`,
      description,
      argumentHint: fm['argument-hint'] || '',
      bodyMarkdown,
      sourcePath,
      fileUrl
    }
    return { ...item, ...computeComponentCost(item, { extraFilesCount: extraCount }) }
  }
  if (surface === 'agents') {
    const item = {
      name: baseName,
      description,
      model: fm.model || '',
      bodyMarkdown,
      sourcePath,
      fileUrl
    }
    return { ...item, ...computeComponentCost(item, { extraFilesCount: extraCount }) }
  }
  const item = {
    name: baseName,
    description,
    bodyMarkdown,
    sourcePath,
    fileUrl
  }
  return { ...item, ...computeComponentCost(item, { extraFilesCount: extraCount }) }
}

export function parseMarketplaceManifest(rawJson) {
  if (!rawJson) return []
  let parsed
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return []
  }
  const rawPlugins = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.plugins) ? parsed.plugins : []
  return rawPlugins
    .filter(p => p && typeof p === 'object' && (p.name || p.source))
    .slice(0, MEGA_REPO_MAX_SUBPLUGINS)
    .map(p => ({
      name: String(p.name || p.source || ''),
      description: String(p.description || ''),
      ...(p.version ? { version: String(p.version) } : {}),
      ...(p.category ? { category: String(p.category) } : {}),
      ...(typeof p.source === 'string' ? { source: p.source } : {}),
      ...(Array.isArray(p.tags) ? { tags: p.tags.map(t => String(t)) } : {})
    }))
}

/**
 * Guarantee a `catalog_docs` JSON payload stays safely below ToolBay's 2 MiB row limit.
 */
export function enforceRowBudget(docRecord, maxBytes = TOOLBAY_ROW_HARD_LIMIT_BYTES) {
  const clone = structuredClone(docRecord)
  const byteSize = obj => Buffer.byteLength(JSON.stringify(obj), 'utf8')
  if (byteSize(clone) <= maxBytes) return clone

  const surfaces = ['skills', 'commands', 'agents', 'outputStyles']
  const candidates = []
  for (const s of surfaces) {
    const list = clone.components?.[s]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (item && typeof item.bodyMarkdown === 'string' && item.bodyMarkdown.length > 0) {
        candidates.push({ item, len: item.bodyMarkdown.length })
      }
    }
  }
  candidates.sort((a, b) => b.len - a.len)
  for (const c of candidates) {
    delete c.item.bodyMarkdown
    delete c.item.bodyMarkdownZh
    c.item.lazyBody = true
    if (byteSize(clone) <= maxBytes) return clone
  }

  if (Array.isArray(clone.subPlugins) && clone.subPlugins.length > 50) {
    clone.subPlugins = clone.subPlugins.slice(0, 50)
    if (byteSize(clone) <= maxBytes) return clone
  }

  if (typeof clone.readmeMarkdown === 'string' && clone.readmeMarkdown.length > 16 * 1024) {
    const trimmed = truncateUtf8Bytes(clone.readmeMarkdown, 16 * 1024)
    clone.readmeMarkdown = trimmed.text
    if (typeof clone.readmeMarkdownZh === 'string' && clone.readmeMarkdownZh.length > 16 * 1024) {
      clone.readmeMarkdownZh = truncateUtf8Bytes(clone.readmeMarkdownZh, 16 * 1024).text
    }
    clone.readmeTruncated = true
    if (byteSize(clone) <= maxBytes) return clone
  }

  for (const s of surfaces) {
    const list = clone.components?.[s]
    if (Array.isArray(list) && list.length > 80) {
      clone.components[s] = list.slice(0, 80)
      if (byteSize(clone) <= maxBytes) return clone
    }
  }

  return clone
}

function clipIndexDescription(text, maxChars = 120) {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`
}

/**
 * Strip heavy Markdown bodies and cap preview component arrays so `catalog_entries`
 * stays ~3-5 KB/row (< 180 KB total across 37 rows). Full lists live in `catalog_docs`.
 */
export function buildSlimComponentIndex(components, { maxPerSurface = 6, maxTotalItems = 14 } = {}) {
  const src = components && typeof components === 'object' ? components : {}
  let remaining = maxTotalItems
  let truncated = false

  const takeSlice = items => {
    const arr = Array.isArray(items) ? items : []
    const cap = Math.min(arr.length, maxPerSurface, remaining)
    if (arr.length > cap) truncated = true
    remaining -= cap
    return arr.slice(0, cap)
  }

  const mapMarkdownSurface = (items, extraFields) =>
    takeSlice(items).map(item => {
      const cost = computeComponentCost(item)
      const out = {
        name: item.name,
        description: clipIndexDescription(item.description || ''),
        ...(item.descriptionZh ? { descriptionZh: clipIndexDescription(item.descriptionZh) } : {}),
        ...(item.sourcePath ? { sourcePath: item.sourcePath } : {}),
        ...(item.fileUrl ? { fileUrl: item.fileUrl } : {}),
        alwaysTokens: cost.alwaysTokens,
        invokeTokens: cost.invokeTokens,
        extraFilesCount: cost.extraFilesCount,
        hasBody: typeof item.bodyMarkdown === 'string' && item.bodyMarkdown.length > 0,
        lazyBody: Boolean(item.lazyBody)
      }
      for (const key of extraFields) {
        if (item[key]) out[key] = item[key]
      }
      return out
    })

  const mapConfigSurface = items =>
    takeSlice(items).map(item => {
      const cost = computeComponentCost(item)
      return {
        name: item.name,
        description: clipIndexDescription(item.description || ''),
        ...(item.descriptionZh ? { descriptionZh: clipIndexDescription(item.descriptionZh) } : {}),
        ...(item.sourcePath ? { sourcePath: item.sourcePath } : {}),
        ...(item.fileUrl ? { fileUrl: item.fileUrl } : {}),
        alwaysTokens: cost.alwaysTokens,
        invokeTokens: cost.invokeTokens,
        extraFilesCount: cost.extraFilesCount
      }
    })

  const index = {
    skills: mapMarkdownSurface(src.skills, []),
    commands: mapMarkdownSurface(src.commands, ['argumentHint']),
    agents: mapMarkdownSurface(src.agents, ['model']),
    outputStyles: mapMarkdownSurface(src.outputStyles, []),
    mcp: mapConfigSurface(src.mcp),
    hooks: mapConfigSurface(src.hooks),
    lsp: mapConfigSurface(src.lsp)
  }
  return { index, truncated }
}

export function buildCatalogDocsRecord({ entryId, repoUrl, updatedAt, lastCommitSha, liveData, existingDoc }) {
  if (!liveData) {
    if (existingDoc) return enforceRowBudget({ ...existingDoc, entryId })
    return {
      entryId,
      repoUrl: repoUrl || '',
      updatedAt: updatedAt || '',
      lastCommitSha: lastCommitSha || '',
      readmeMarkdown: '',
      readmeTruncated: false,
      readmeUrl: '',
      subPlugins: [],
      components: { skills: [], commands: [], agents: [], outputStyles: [], mcp: [], hooks: [], lsp: [] }
    }
  }
  return enforceRowBudget({
    entryId,
    repoUrl: repoUrl || '',
    updatedAt: liveData.updatedAt || updatedAt || '',
    lastCommitSha: liveData.lastCommitSha || lastCommitSha || '',
    readmeMarkdown: liveData.readmeMarkdown || '',
    ...(liveData.readmeMarkdownZh ? { readmeMarkdownZh: liveData.readmeMarkdownZh } : {}),
    readmeTruncated: Boolean(liveData.readmeTruncated),
    readmeUrl: liveData.readmeUrl || '',
    subPlugins: Array.isArray(liveData.subPlugins) ? liveData.subPlugins : [],
    components: liveData.components ?? { skills: [], commands: [], agents: [], outputStyles: [], mcp: [], hooks: [], lsp: [] },
    ...(liveData.translationHashes ? { translationHashes: liveData.translationHashes } : {})
  })
}

export function mergeCatalogEntry({ source, liveData, existingEntry, syncError = '', nowIso = new Date().toISOString() }) {
  const base = sanitizeValue(source)
  const id = String(base.entryId || base.id || base.sourceId)
  const entryType = normalizeEntryType(base.entryType)
  const pluginSelector = normalizePluginSelector({ ...base, id }, entryType)
  const sourceEnabled = source.enabled !== false

  if (syncError) {
    if (existingEntry) {
      const updated = {
        ...existingEntry,
        entryId: id,
        id,
        syncStatus: 'error',
        syncError,
        lastSyncedAt: nowIso
      }
      if (existingEntry.adminEdited !== true) {
        updated.enabled = sourceEnabled
      }
      delete updated.readmeMarkdown
      delete updated.readmeMarkdownZh
      delete updated.readmeTruncated
      delete updated.subPlugins
      delete updated.translationHashes
      return updated
    }
    const caps = base.capabilities ?? { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 }
    return {
      ...base,
      id,
      entryId: id,
      entryType,
      pluginSelector,
      enabled: sourceEnabled,
      stars: base.stars ?? 0,
      lastCommitSha: base.lastCommitSha ?? '',
      license: base.license ?? '',
      capabilities: caps,
      contextTokens: typeof base.contextTokens === 'number' ? base.contextTokens : estimateExternalContextTokens({ ...base, capabilities: caps }),
      riskTier: computeRiskTier(caps),
      distribution: computeDistribution(base),
      hasReadme: false,
      readmeUrl: base.readmeUrl || '',
      syncStatus: 'error',
      syncError,
      lastSyncedAt: nowIso
    }
  }

  const capabilities = liveData.capabilities ?? base.capabilities ?? { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 }
  const riskTier = computeRiskTier(capabilities)
  const distribution = computeDistribution(base)
  const contextTokens = typeof liveData.contextTokens === 'number' ? liveData.contextTokens : estimateExternalContextTokens({ ...base, capabilities })
  const { index: slimComponents, truncated: componentsTruncated } = buildSlimComponentIndex(liveData.components)

  const liveFields = {
    stars: liveData.stars ?? 0,
    lastCommitSha: liveData.lastCommitSha ?? '',
    updatedAt: liveData.updatedAt ?? base.updatedAt ?? nowIso.slice(0, 10),
    license: liveData.license || base.license || '',
    ...(liveData.version ? { version: liveData.version } : {}),
    ...(liveData.topics?.length ? { topics: liveData.topics } : {}),
    capabilities,
    components: slimComponents,
    ...(componentsTruncated ? { componentsTruncated: true } : {}),
    hasReadme: Boolean(liveData.readmeMarkdown),
    ...(liveData.readmeUrl ? { readmeUrl: liveData.readmeUrl } : {}),
    contextTokens,
    riskTier,
    distribution,
    syncStatus: 'ok',
    syncError: '',
    lastSyncedAt: nowIso
  }

  if (existingEntry && existingEntry.adminEdited === true) {
    const adminMerged = {
      ...existingEntry,
      ...liveFields,
      id,
      entryId: id,
      adminEdited: true,
      summary: existingEntry.summary,
      description: existingEntry.description,
      featured: existingEntry.featured,
      categories: existingEntry.categories,
      enabled: existingEntry.enabled !== false,
      tags: existingEntry.tags
    }
    delete adminMerged.readmeMarkdown
    delete adminMerged.readmeMarkdownZh
    delete adminMerged.readmeTruncated
    delete adminMerged.subPlugins
    delete adminMerged.translationHashes
    return adminMerged
  }

  const fallbackDesc = sanitizeTerminology(liveData.repoDescription || `${base.name || id}`)
  const summary = base.summary && base.summary.en ? base.summary : { zh: fallbackDesc, en: fallbackDesc }
  const description = base.description && base.description.en ? base.description : { zh: fallbackDesc, en: fallbackDesc }
  const mergedTags = [...new Set([...(Array.isArray(base.tags) ? base.tags : []), ...(Array.isArray(liveData.keywords) ? liveData.keywords : [])])]

  const out = {
    ...base,
    id,
    entryId: id,
    entryType,
    pluginSelector,
    enabled: sourceEnabled,
    dialect: liveData.dialect || base.dialect || 'skill-collection',
    dialects: Array.isArray(base.dialects) && base.dialects.length > 0 ? base.dialects : [liveData.dialect || 'skill-collection'],
    summary,
    description,
    highlights: base.highlights ?? { zh: [], en: [] },
    tags: mergedTags,
    ...liveFields
  }
  delete out.readmeMarkdown
  delete out.readmeMarkdownZh
  delete out.readmeTruncated
  delete out.subPlugins
  delete out.translationHashes
  return out
}

/**
 * Merge partial `--only` synced entries onto the full `catalog_entries` row map
 * so `--only` never drops entries from `catalog` KV or `catalog_stacks` token sums.
 */
export function mergeFullEntryMap(existingEntries, updatedEntries) {
  const fullMap = new Map()
  for (const e of existingEntries) {
    const id = e?.entryId || e?.id
    if (id) fullMap.set(String(id), e)
  }
  for (const e of updatedEntries) {
    const id = e?.entryId || e?.id
    if (id) fullMap.set(String(id), e)
  }
  return fullMap
}

async function fetchRepoMetadataAndSha(owner, repo, branchHint, token) {
  const repoMeta = await githubRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, token)
  const branch = branchHint || repoMeta.default_branch || 'main'
  let lastCommitSha = ''
  try {
    const commits = await githubRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=1`, token)
    if (Array.isArray(commits) && commits[0]?.sha) {
      lastCommitSha = String(commits[0].sha)
    } else if (commits && typeof commits === 'object' && commits.sha) {
      lastCommitSha = String(commits.sha)
    }
  } catch {
    // Non-fatal if branch commit listing fails
  }
  return {
    stars: Number(repoMeta.stargazers_count) || 0,
    license: repoMeta.license?.spdx_id && repoMeta.license.spdx_id !== 'NOASSERTION' ? String(repoMeta.license.spdx_id) : '',
    updatedAt: String(repoMeta.pushed_at || repoMeta.updated_at || new Date().toISOString()).slice(0, 10),
    branch,
    repoDescription: String(repoMeta.description || ''),
    topics: Array.isArray(repoMeta.topics) ? repoMeta.topics.slice(0, 8) : [],
    lastCommitSha
  }
}

async function syncUpstreamGitHubRepo(source, token) {
  const parsed = parseHttpsGitRepo(source.repoUrl || source.sourceUrl)
  if (!parsed) {
    throw new Error(`Invalid GitHub HTTPS URL for source "${source.sourceId || source.id}": ${source.repoUrl || source.sourceUrl}`)
  }
  const { owner, repo } = parsed
  const meta = await fetchRepoMetadataAndSha(owner, repo, source.branch, token)

  // Fetch README.md (raw markdown preserved, capped cleanly at 80 KiB)
  let readmeMarkdown = ''
  let readmeTruncated = false
  let readmeUrl = ''
  try {
    const readmeInfo = await githubRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme?ref=${encodeURIComponent(meta.branch)}`, token)
    if (readmeInfo && typeof readmeInfo.content === 'string') {
      const decoded = Buffer.from(readmeInfo.content.replace(/\r?\n/g, ''), 'base64').toString('utf8').trim()
      const capped = truncateUtf8Bytes(decoded, README_MAX_BYTES)
      readmeMarkdown = capped.text
      readmeTruncated = capped.truncated
      readmeUrl = readmeInfo.html_url || buildGitHubBlobUrl(owner, repo, meta.branch, readmeInfo.path || 'README.md')
    }
  } catch (err) {
    if (err?.status !== 404) {
      readmeMarkdown = ''
    }
  }

  // Fetch recursive git tree
  const treeResp = await githubRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(meta.branch)}?recursive=1`, token)
  const treeNodes = Array.isArray(treeResp?.tree) ? treeResp.tree : []
  const blobPaths = treeNodes
    .filter(n => !n.type || n.type === 'blob')
    .map(n => n.path)
    .filter(Boolean)
  const classified = classifyTreePaths(blobPaths)
  const discovered = discoverRepoFiles(blobPaths)

  // Parse marketplace manifests if present
  let subPlugins = []
  for (const mpPath of discovered.marketplaceManifests.slice(0, 3)) {
    try {
      const raw = await fetchRawRepoFile(owner, repo, meta.branch, mpPath, token)
      subPlugins = subPlugins.concat(parseMarketplaceManifest(raw))
    } catch {
      // ignore malformed or unreadable marketplace manifest
    }
  }
  if (subPlugins.length > MEGA_REPO_MAX_SUBPLUGINS) {
    subPlugins = subPlugins.slice(0, MEGA_REPO_MAX_SUBPLUGINS)
  }

  // Parse MCP / hooks / LSP configs when present
  const mcpItems = []
  for (const mcpPath of discovered.mcpConfigs.slice(0, 8)) {
    try {
      const raw = await fetchRawRepoFile(owner, repo, meta.branch, mcpPath, token)
      const fileUrl = buildGitHubBlobUrl(owner, repo, meta.branch, mcpPath)
      mcpItems.push(...parseMcpEntries(raw, { sourcePath: mcpPath, fileUrl }))
    } catch {
      // ignore invalid JSON
    }
  }
  const hookItems = []
  for (const hookPath of discovered.hookConfigs.slice(0, 8)) {
    try {
      const raw = await fetchRawRepoFile(owner, repo, meta.branch, hookPath, token)
      const fileUrl = buildGitHubBlobUrl(owner, repo, meta.branch, hookPath)
      hookItems.push(...parseHookEntries(raw, { sourcePath: hookPath, fileUrl }))
    } catch {
      // ignore invalid JSON
    }
  }
  const lspItems = []
  for (const lspPath of discovered.lspConfigs.slice(0, 8)) {
    try {
      const raw = await fetchRawRepoFile(owner, repo, meta.branch, lspPath, token)
      const fileUrl = buildGitHubBlobUrl(owner, repo, meta.branch, lspPath)
      lspItems.push(...parseLspEntries(raw, { sourcePath: lspPath, fileUrl }))
    } catch {
      // ignore invalid JSON
    }
  }

  // Inline MCP / LSP / outputStyles declared in root or `plugins/*/.claude-plugin/plugin.json` manifests
  const candidatePluginManifests = discovered.pluginManifests
    .filter(p => !p.includes('/') || p.startsWith('.') || /^plugins\/[^/]+\/\.claude-plugin\/plugin\.json$/i.test(p))
    .slice(0, 10)
  const manifestStyleDiscovered = []
  const inlineOutputStyleItems = []
  const seenDiscoveredStyles = new Set(discovered.outputStyles.map(s => s.sourcePath))
  const resolveManifestRoot = pmPath => {
    const parts = pmPath.split('/')
    parts.pop()
    if (parts.length > 0 && /^\.(?:claude|codex|cursor|kimi|zcode|qoder)?-?plugin$/i.test(parts[parts.length - 1])) {
      parts.pop()
    }
    return parts.join('/')
  }
  const joinRelPosix = (baseDir, rel) => {
    const cleanRel = String(rel || '')
      .trim()
      .replace(/^\.\//, '')
      .replace(/^\/+/, '')
    if (!cleanRel || cleanRel.includes('..')) return ''
    return baseDir ? `${baseDir}/${cleanRel}` : cleanRel
  }
  for (const pmPath of candidatePluginManifests) {
    try {
      const raw = await fetchRawRepoFile(owner, repo, meta.branch, pmPath, token)
      const pmJson = JSON.parse(raw)
      const fileUrl = buildGitHubBlobUrl(owner, repo, meta.branch, pmPath)
      if (pmJson?.mcpServers && typeof pmJson.mcpServers === 'object') {
        mcpItems.push(...parseMcpEntries(JSON.stringify({ mcpServers: pmJson.mcpServers }), { sourcePath: pmPath, fileUrl }))
      }
      if (pmJson?.lspServers && typeof pmJson.lspServers === 'object') {
        lspItems.push(...parseLspEntries(JSON.stringify({ lspServers: pmJson.lspServers }), { sourcePath: pmPath, fileUrl }))
      }
      const declaredStyles = pmJson?.outputStyles ?? pmJson?.extensions?.['com.deepseek.harness']?.outputStyles
      if (declaredStyles !== undefined) {
        const pluginRoot = resolveManifestRoot(pmPath)
        const declList = Array.isArray(declaredStyles) ? declaredStyles : [declaredStyles]
        for (const decl of declList) {
          if (typeof decl === 'string') {
            const targetRel = joinRelPosix(pluginRoot, decl)
            if (!targetRel) continue
            for (const bp of blobPaths) {
              if (shouldSkipDiscoveredPath(bp) || seenDiscoveredStyles.has(bp)) continue
              if ((bp === targetRel || bp.startsWith(`${targetRel}/`)) && /\.md$/i.test(bp)) {
                const stem = bp.split('/').pop().slice(0, -3)
                if (!/^(?:readme|index)$/i.test(stem)) {
                  seenDiscoveredStyles.add(bp)
                  manifestStyleDiscovered.push({ name: stem, sourcePath: bp })
                }
              }
            }
          } else if (decl && typeof decl === 'object' && !Array.isArray(decl)) {
            for (const [styleName, spec] of Object.entries(decl)) {
              if (!spec || typeof spec !== 'object') continue
              if (typeof spec.source === 'string') {
                const srcRel = joinRelPosix(pluginRoot, spec.source)
                if (srcRel && !seenDiscoveredStyles.has(srcRel) && blobPaths.includes(srcRel)) {
                  seenDiscoveredStyles.add(srcRel)
                  manifestStyleDiscovered.push({ name: styleName, sourcePath: srcRel })
                }
              } else if (typeof spec.content === 'string' && spec.content.trim()) {
                const bodyMarkdown = spec.content.trim()
                const item = {
                  name: styleName,
                  description: String(spec.description || styleName),
                  bodyMarkdown,
                  sourcePath: pmPath,
                  fileUrl
                }
                inlineOutputStyleItems.push({
                  ...item,
                  ...computeComponentCost(item, { extraFilesCount: countReferencedExtraFiles(bodyMarkdown) })
                })
              }
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }
  const allOutputStylesList = [...discovered.outputStyles, ...manifestStyleDiscovered].sort((a, b) => a.sourcePath.localeCompare(b.sourcePath))

  const countTreeExtraFiles = (surface, sourcePath) => {
    if (surface !== 'skills' || !sourcePath) return 0
    const slashIdx = sourcePath.lastIndexOf('/')
    if (slashIdx <= 0) return 0
    const skillDirPrefix = `${sourcePath.slice(0, slashIdx)}/`
    let count = 0
    for (const bp of blobPaths) {
      if (!bp.startsWith(skillDirPrefix) || bp === sourcePath) continue
      const base = bp.slice(skillDirPrefix.length)
      if (/^(?:readme\.md|license(?:\.txt|\.md)?)$/i.test(base) || base.split('/').some(seg => seg.startsWith('.'))) continue
      count += 1
    }
    return count
  }

  const totalMdCount = discovered.skills.length + discovered.commands.length + discovered.agents.length + allOutputStylesList.length
  const isMegaRepo = totalMdCount > COMPONENT_FULL_FETCH_THRESHOLD
  const subPluginDescMap = new Map(subPlugins.filter(sp => sp.description).map(sp => [sp.name.toLowerCase(), sp.description]))

  const buildComponentSurface = async (surface, list) => {
    if (list.length === 0) return []
    if (isMegaRepo) {
      return list.slice(0, MEGA_REPO_MAX_INDEXED_PER_SURFACE).map(item => {
        const baseItem = {
          name: surface === 'commands' ? `/${item.name.replace(/^\//, '')}` : item.name,
          description: subPluginDescMap.get(item.name.toLowerCase()) || item.name,
          sourcePath: item.sourcePath,
          fileUrl: buildGitHubBlobUrl(owner, repo, meta.branch, item.sourcePath),
          lazyBody: true
        }
        return {
          ...baseItem,
          ...computeComponentCost(baseItem, { extraFilesCount: countTreeExtraFiles(surface, item.sourcePath) })
        }
      })
    }
    return mapWithConcurrency(list, 6, async item => {
      const fileUrl = buildGitHubBlobUrl(owner, repo, meta.branch, item.sourcePath)
      const treeExtra = countTreeExtraFiles(surface, item.sourcePath)
      try {
        const rawMd = await fetchRawRepoFile(owner, repo, meta.branch, item.sourcePath, token)
        return parseUpstreamComponentMarkdown(surface, item.name, item.sourcePath, fileUrl, rawMd, { extraFilesCount: treeExtra })
      } catch {
        const baseItem = {
          name: surface === 'commands' ? `/${item.name.replace(/^\//, '')}` : item.name,
          description: subPluginDescMap.get(item.name.toLowerCase()) || item.name,
          sourcePath: item.sourcePath,
          fileUrl,
          lazyBody: true
        }
        return { ...baseItem, ...computeComponentCost(baseItem, { extraFilesCount: treeExtra }) }
      }
    })
  }

  const [skills, commands, agents, scannedOutputStylesList] = await Promise.all([
    buildComponentSurface('skills', discovered.skills),
    buildComponentSurface('commands', discovered.commands),
    buildComponentSurface('agents', discovered.agents),
    buildComponentSurface('outputStyles', allOutputStylesList)
  ])
  const outputStyles = [...scannedOutputStylesList, ...inlineOutputStyleItems]

  const components = { skills, commands, agents, outputStyles, mcp: mcpItems, lsp: lspItems, hooks: hookItems }

  if (!isMegaRepo) {
    let estimatedBytes = Buffer.byteLength(JSON.stringify({ readmeMarkdown, components, subPlugins }), 'utf8')
    if (estimatedBytes > INLINE_DOCS_SOFT_LIMIT_BYTES) {
      const allMd = [...skills, ...commands, ...agents, ...outputStyles].filter(c => typeof c.bodyMarkdown === 'string')
      allMd.sort((a, b) => b.bodyMarkdown.length - a.bodyMarkdown.length)
      for (const comp of allMd) {
        if (estimatedBytes <= INLINE_DOCS_SOFT_LIMIT_BYTES) break
        estimatedBytes -= Buffer.byteLength(comp.bodyMarkdown, 'utf8')
        delete comp.bodyMarkdown
        comp.lazyBody = true
      }
    }
  }

  const scannedSkills = Math.max(classified.capabilities.skills, discovered.skills.length)
  const scannedCommands = Math.max(classified.capabilities.commands, discovered.commands.length)
  const scannedAgents = Math.max(classified.capabilities.agents, discovered.agents.length)
  const scannedOutputStyles = Math.max(allOutputStylesList.length + inlineOutputStyleItems.length, outputStyles.length)
  const scannedMcp = Math.max(classified.capabilities.mcp, mcpItems.length)
  const scannedLsp = Math.max(classified.capabilities.lsp, lspItems.length)
  const scannedHooks = Math.max(classified.capabilities.hooks, hookItems.length)
  const scannedTotal = scannedSkills + scannedCommands + scannedAgents + scannedOutputStyles + scannedMcp + scannedLsp + scannedHooks
  const seedCaps = source.capabilities ?? {}

  const capabilities =
    source.entryType === 'directory' && scannedTotal === 0
      ? {
          skills: Number(seedCaps.skills) || 0,
          commands: Number(seedCaps.commands) || 0,
          agents: Number(seedCaps.agents) || 0,
          outputStyles: Number(seedCaps.outputStyles) || 0,
          mcp: Number(seedCaps.mcp) || 0,
          lsp: Number(seedCaps.lsp) || 0,
          hooks: Number(seedCaps.hooks) || 0
        }
      : {
          skills: scannedSkills,
          commands: scannedCommands,
          agents: scannedAgents,
          outputStyles: scannedOutputStyles,
          mcp:
            scannedMcp > 0
              ? scannedMcp
              : (source.dialect === 'mcp' || (Array.isArray(source.dialects) && source.dialects.includes('mcp'))) && Number(seedCaps.mcp) > 0
                ? Number(seedCaps.mcp)
                : 0,
          lsp: scannedLsp,
          hooks: scannedHooks
        }

  return {
    stars: meta.stars,
    lastCommitSha: meta.lastCommitSha,
    updatedAt: meta.updatedAt,
    license: meta.license,
    repoDescription: meta.repoDescription,
    topics: meta.topics,
    dialect: classified.dialect,
    capabilities,
    readmeMarkdown,
    readmeTruncated,
    readmeUrl,
    components,
    subPlugins
  }
}

async function toolbayRequestWithRetry(url, { method = 'GET', headers = {}, body = undefined } = {}, retries = 4, timeoutMs = 120000) {
  if (!hasProxyEnv()) {
    return fetchWithRetry(url, { method, headers, ...(body !== undefined ? { body } : {}) }, retries, timeoutMs)
  }
  let lastError = null
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await execCurlRequest(url, {
        method,
        headers,
        body,
        timeoutMs,
        noproxy: true,
        http11ForBody: true,
        compressed: true,
        maxBuffer: 64 * 1024 * 1024
      })
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
        continue
      }
      return res
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return fetchWithRetry(url, { method, headers, ...(body !== undefined ? { body } : {}) }, retries, timeoutMs)
      }
      lastError = new Error(redactSecrets(err?.message ?? err))
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
      }
    }
  }
  throw lastError ?? new Error(`ToolBay request failed for ${redactSecrets(url)}`)
}

class ToolBayRestClient {
  constructor({ server, token, slug }) {
    this.server = server.replace(/\/+$/, '')
    this.token = token
    this.slug = slug
  }

  async request(apiPath, init = {}) {
    const headersObj = {}
    if (init.headers) {
      for (const [k, v] of new Headers(init.headers).entries()) {
        headersObj[k] = v
      }
    }
    if (this.token && !Object.keys(headersObj).some(k => k.toLowerCase() === 'authorization')) {
      headersObj.Authorization = `Bearer ${this.token}`
    }
    if (init.body && !(init.body instanceof FormData) && !Object.keys(headersObj).some(k => k.toLowerCase() === 'content-type')) {
      headersObj['Content-Type'] = 'application/json'
    }
    const res = await toolbayRequestWithRetry(
      `${this.server}${apiPath}`,
      {
        method: init.method || 'GET',
        headers: headersObj,
        body: typeof init.body === 'string' ? init.body : undefined
      },
      init.retries ?? 3,
      init.timeoutMs ?? 180000
    )
    let parsed = null
    try {
      parsed = JSON.parse(res.text)
    } catch {
      parsed = res.text
    }
    if (!res.ok) {
      const msg = (parsed && typeof parsed === 'object' && (parsed.message || parsed.error)) || res.statusText || `HTTP ${res.status}`
      const err = new Error(`ToolBay API ${res.status} (${apiPath}): ${msg}`)
      err.status = res.status
      throw err
    }
    return parsed
  }

  dataSummary() {
    return this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/summary`)
  }

  async listRowsWhere(table, whereExpr, pageSize = 100) {
    const res = await this.request(
      `/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}?where=${encodeURIComponent(whereExpr)}&limit=${pageSize}&offset=0`
    )
    return Array.isArray(res) ? res : Array.isArray(res?.rows) ? res.rows : Array.isArray(res?.items) ? res.items : []
  }

  async listAllRows(table, pageSize = 100, { concurrency = 1, logProgress = false } = {}) {
    let first
    try {
      first = await this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}?limit=${pageSize}&offset=0`)
    } catch (err) {
      if (pageSize > 1) {
        console.warn(`  [toolbay] ${table}: limit=${pageSize} failed (${err.message}); retrying with pageSize=1...`)
        return this.listAllRows(table, 1, { concurrency: 1, logProgress: true })
      }
      throw err
    }
    const firstRows = Array.isArray(first) ? first : Array.isArray(first?.rows) ? first.rows : Array.isArray(first?.items) ? first.items : []
    const total = typeof first?.total === 'number' ? first.total : firstRows.length
    if (firstRows.length < pageSize || firstRows.length >= total) {
      return firstRows
    }
    const offsets = []
    for (let off = firstRows.length; off < total; off += pageSize) {
      offsets.push(off)
    }
    let loaded = firstRows.length
    const pages = await mapWithConcurrency(offsets, concurrency, async off => {
      const res = await this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}?limit=${pageSize}&offset=${off}`)
      const rows = Array.isArray(res) ? res : Array.isArray(res?.rows) ? res.rows : Array.isArray(res?.items) ? res.items : []
      loaded += rows.length
      if (logProgress && (loaded % 5 === 0 || loaded >= total)) {
        console.log(`  [toolbay] ${table}: loaded ${loaded}/${total} rows...`)
      }
      return rows
    })
    return [firstRows, ...pages].flat()
  }

  addRow(table, data) {
    return this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}`, {
      method: 'POST',
      body: JSON.stringify({ data })
    })
  }

  updateRow(table, rowId, data) {
    return this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}/${encodeURIComponent(rowId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ data, replace: true })
    })
  }

  deleteRow(table, rowId) {
    return this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/tables/${encodeURIComponent(table)}/${encodeURIComponent(rowId)}`, {
      method: 'DELETE'
    })
  }

  setKV(key, value) {
    return this.request(`/api/toolbay/tools/${encodeURIComponent(this.slug)}/data/kv/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value })
    })
  }

  async upsertByKey(table, keyField, records, existingRows = null, { pageSize = 100, cachedIdMap = null, concurrency = 2 } = {}) {
    const idMap = {}
    const duplicateIds = []
    if (cachedIdMap && typeof cachedIdMap === 'object') {
      for (const [k, v] of Object.entries(cachedIdMap)) {
        if (v) idMap[k] = String(v)
      }
    }
    const existing = existingRows ?? (Object.keys(idMap).length > 0 ? [] : await this.listAllRows(table, pageSize))
    for (const row of existing) {
      const k = row?.data?.[keyField]
      if (k !== undefined && k !== null) {
        if (!idMap[String(k)]) {
          idMap[String(k)] = String(row.id)
        } else if (idMap[String(k)] !== String(row.id)) {
          duplicateIds.push(String(row.id))
        }
      }
    }
    for (const dupId of duplicateIds) {
      await this.deleteRow(table, dupId)
    }
    if (duplicateIds.length > 0) {
      console.log(`  [toolbay] ${table}: removed ${duplicateIds.length} duplicate row(s)`)
    }

    let created = 0
    let updated = 0
    let done = 0
    await mapWithConcurrency(records, concurrency, async record => {
      const key = String(record[keyField])
      const existingId = idMap[key]
      if (existingId) {
        try {
          await this.updateRow(table, existingId, record)
          updated += 1
        } catch (err) {
          if (err?.status === 404) {
            const added = await this.addRow(table, record)
            if (added?.id) idMap[key] = String(added.id)
            created += 1
          } else {
            throw err
          }
        }
      } else {
        const added = await this.addRow(table, record)
        if (added?.id) idMap[key] = String(added.id)
        created += 1
      }
      done += 1
      const step = concurrency === 1 ? 2 : 10
      if (records.length > 10 && (done % step === 0 || done === records.length)) {
        console.log(`  [toolbay] ${table}: upserted ${done}/${records.length}...`)
      }
    })
    console.log(`  [toolbay] ${table}: +${created} created, ~${updated} updated`)
    return { totalExisting: Object.keys(idMap).length, created, updated, idMap }
  }
}

function seedSourcesFromDisk() {
  const sourcesJson = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'))
  const sourceRows = (Array.isArray(sourcesJson.entries) ? sourcesJson.entries : []).map(raw => {
    const entry = sanitizeValue(raw)
    return {
      ...entry,
      sourceId: entry.id,
      enabled: entry.enabled !== false,
      syncStatus: 'idle',
      syncError: '',
      lastSyncedAt: '',
      lastCommitSha: ''
    }
  })
  const stackRows = (Array.isArray(sourcesJson.stacks) ? sourcesJson.stacks : []).map(raw => {
    const stack = sanitizeValue(raw)
    return {
      ...stack,
      stackId: stack.id
    }
  })
  return { sourceRows, stackRows }
}

function buildSlimCatalogForKv(entries, stacks, nowIso) {
  const slimEntries = entries
    .filter(e => e.enabled !== false)
    .map(e => {
      const copy = { ...e }
      delete copy.readmeMarkdown
      delete copy.readmeMarkdownZh
      delete copy.readmeTruncated
      delete copy.subPlugins
      delete copy.translationHashes
      copy.components = buildSlimComponentIndex(copy.components).index
      return copy
    })
  return {
    schemaVersion: '3.0.0',
    generatedAt: nowIso.slice(0, 10),
    totalEntries: slimEntries.length,
    stacks,
    entries: slimEntries
  }
}

function seedTranslationCache(existingDocMap, firstPartyItems, { forceTranslate = false } = {}) {
  const cache = new Map()
  if (firstPartyItems && typeof firstPartyItems === 'object') {
    for (const [h, zh] of Object.entries(firstPartyItems)) {
      if (typeof zh === 'string' && zh.trim() && !hasLeakedPlaceholder(zh)) {
        cache.set(h, zh)
      }
    }
  }
  if (forceTranslate) return cache
  const hasBrokenLinkParens = text => typeof text === 'string' && /\]（/.test(text)
  for (const doc of existingDocMap.values()) {
    if (!doc || typeof doc !== 'object') continue
    if (doc?.translationHashes?.maskVersion !== TRANSLATION_MASK_VERSION) continue
    if (
      typeof doc.readmeMarkdown === 'string' &&
      doc.readmeMarkdown.trim() &&
      typeof doc.readmeMarkdownZh === 'string' &&
      doc.readmeMarkdownZh.trim() &&
      !hasLeakedPlaceholder(doc.readmeMarkdownZh) &&
      !hasBrokenLinkParens(doc.readmeMarkdownZh) &&
      Buffer.byteLength(doc.readmeMarkdown, 'utf8') <= DEFAULT_README_TRANSLATE_MAX_BYTES
    ) {
      cache.set(sha256Hex(doc.readmeMarkdown), doc.readmeMarkdownZh)
    }
    for (const items of Object.values(doc.components ?? {})) {
      if (!Array.isArray(items)) continue
      for (const item of items) {
        if (
          typeof item?.description === 'string' &&
          item.description.trim() &&
          typeof item?.descriptionZh === 'string' &&
          item.descriptionZh.trim() &&
          !hasLeakedPlaceholder(item.descriptionZh)
        ) {
          cache.set(sha256Hex(item.description), item.descriptionZh)
        }
        if (
          typeof item?.bodyMarkdown === 'string' &&
          item.bodyMarkdown.trim() &&
          typeof item?.bodyMarkdownZh === 'string' &&
          item.bodyMarkdownZh.trim() &&
          !hasLeakedPlaceholder(item.bodyMarkdownZh) &&
          !hasBrokenLinkParens(item.bodyMarkdownZh)
        ) {
          cache.set(sha256Hex(item.bodyMarkdown), item.bodyMarkdownZh)
        }
      }
    }
    for (const sp of Array.isArray(doc.subPlugins) ? doc.subPlugins : []) {
      if (
        typeof sp?.description === 'string' &&
        sp.description.trim() &&
        typeof sp?.descriptionZh === 'string' &&
        sp.descriptionZh.trim() &&
        !hasLeakedPlaceholder(sp.descriptionZh)
      ) {
        cache.set(sha256Hex(sp.description), sp.descriptionZh)
      }
    }
  }
  return cache
}

export async function translateLiveData(liveData, { existingDoc = null, translationCache, segmentCache, translator, stats, forceTranslate = false } = {}) {
  if (!liveData || typeof liveData !== 'object') return liveData
  const cache = translationCache ?? new Map()
  const segCache = segmentCache ?? new Map()
  const canReuseExistingDoc = !forceTranslate && existingDoc?.translationHashes?.maskVersion === TRANSLATION_MASK_VERSION

  const readmeText = typeof liveData.readmeMarkdown === 'string' ? liveData.readmeMarkdown : ''
  const readmeHash = readmeText ? sha256Hex(readmeText) : ''
  const compHashes = {}

  const existingCompMap = new Map()
  for (const [surface, items] of Object.entries(existingDoc?.components ?? {})) {
    if (!Array.isArray(items)) continue
    for (const item of items) {
      if (item?.name) existingCompMap.set(`${surface}:${item.name}`, item)
    }
  }

  let readmeMarkdownZh = ''
  if (readmeText) {
    if (
      canReuseExistingDoc &&
      existingDoc?.translationHashes?.readmeHash === readmeHash &&
      typeof existingDoc.readmeMarkdownZh === 'string' &&
      existingDoc.readmeMarkdownZh.trim() &&
      !hasLeakedPlaceholder(existingDoc.readmeMarkdownZh) &&
      !/\]（/.test(existingDoc.readmeMarkdownZh)
    ) {
      readmeMarkdownZh = existingDoc.readmeMarkdownZh
      if (stats) stats.docReuseHits = (stats.docReuseHits || 0) + 1
    } else {
      const sliced = sliceMarkdownToByteLimit(readmeText, DEFAULT_README_TRANSLATE_MAX_BYTES)
      const translatedReadme = await translateMarkdownToZh(sliced.text, {
        cache,
        segmentCache: segCache,
        translator,
        stats
      })
      if (translatedReadme && translatedReadme.trim() && !hasLeakedPlaceholder(translatedReadme) && translatedReadme !== sliced.text) {
        readmeMarkdownZh = sanitizeTerminology(sliced.truncated ? `${translatedReadme}\n\n${README_TRUNCATION_NOTE}` : translatedReadme)
      }
    }
    if (readmeMarkdownZh) readmeMarkdownZh = sanitizeTerminology(readmeMarkdownZh)
  }

  // Batch-translate unique non-trivial component descriptions
  const allComponents = liveData.components ?? {}
  const descInputs = []
  for (const items of Object.values(allComponents)) {
    if (!Array.isArray(items)) continue
    for (const item of items) {
      const desc = typeof item?.description === 'string' ? item.description.trim() : ''
      const cleanName = String(item?.name ?? '')
        .replace(/^\//, '')
        .trim()
      if (desc && desc !== item?.name?.trim() && desc !== cleanName) {
        descInputs.push(desc)
      }
    }
  }
  const uniqueDescs = [...new Set(descInputs)]
  const translatedDescs = uniqueDescs.length > 0 ? await translateTextsBatch(uniqueDescs, { cache, segmentCache: segCache, translator, stats }) : []
  const descMap = new Map(uniqueDescs.map((d, i) => [d, translatedDescs[i]]))

  // Translate non-lazy component bodyMarkdown & attach descriptions
  const translatedComponents = {}
  for (const [surface, items] of Object.entries(allComponents)) {
    if (!Array.isArray(items)) {
      translatedComponents[surface] = []
      continue
    }
    const outItems = []
    for (const item of items) {
      const desc = typeof item?.description === 'string' ? item.description.trim() : ''
      const descZh = desc ? descMap.get(desc) : ''
      const cleanDescZh = typeof descZh === 'string' && descZh.trim() && descZh !== desc && !hasLeakedPlaceholder(descZh) ? sanitizeTerminology(descZh) : ''

      let bodyMarkdownZh = ''
      if (typeof item?.bodyMarkdown === 'string' && item.bodyMarkdown.trim() && !item.lazyBody) {
        const compKey = `${surface}:${item.name}`
        const bodyHash = sha256Hex(item.bodyMarkdown)
        compHashes[compKey] = bodyHash
        const prevComp = existingCompMap.get(compKey)
        if (
          canReuseExistingDoc &&
          existingDoc?.translationHashes?.compHashes?.[compKey] === bodyHash &&
          typeof prevComp?.bodyMarkdownZh === 'string' &&
          prevComp.bodyMarkdownZh.trim() &&
          !hasLeakedPlaceholder(prevComp.bodyMarkdownZh) &&
          !/\]（/.test(prevComp.bodyMarkdownZh)
        ) {
          bodyMarkdownZh = prevComp.bodyMarkdownZh
          if (stats) stats.docReuseHits = (stats.docReuseHits || 0) + 1
        } else {
          const zhBody = await translateMarkdownToZh(item.bodyMarkdown, {
            cache,
            segmentCache: segCache,
            translator,
            stats
          })
          if (zhBody && zhBody.trim() && zhBody !== item.bodyMarkdown && !hasLeakedPlaceholder(zhBody)) {
            bodyMarkdownZh = zhBody
          }
        }
      }

      outItems.push({
        ...item,
        ...(cleanDescZh ? { descriptionZh: cleanDescZh } : {}),
        ...(bodyMarkdownZh ? { bodyMarkdownZh: sanitizeTerminology(bodyMarkdownZh) } : {})
      })
    }
    translatedComponents[surface] = outItems
  }

  // Batch-translate unique non-trivial subPlugins[].description
  const subPlugins = Array.isArray(liveData.subPlugins) ? liveData.subPlugins : []
  const spDescs = []
  for (const sp of subPlugins) {
    const desc = typeof sp?.description === 'string' ? sp.description.trim() : ''
    if (desc && desc !== String(sp?.name ?? '').trim()) {
      spDescs.push(desc)
    }
  }
  const uniqueSpDescs = [...new Set(spDescs)]
  const translatedSpDescs = uniqueSpDescs.length > 0 ? await translateTextsBatch(uniqueSpDescs, { cache, segmentCache: segCache, translator, stats }) : []
  const spDescMap = new Map(uniqueSpDescs.map((d, i) => [d, translatedSpDescs[i]]))
  const translatedSubPlugins = subPlugins.map(sp => {
    const desc = typeof sp?.description === 'string' ? sp.description.trim() : ''
    const zh = desc ? spDescMap.get(desc) : ''
    const cleanZh = typeof zh === 'string' && zh.trim() && zh !== desc && !hasLeakedPlaceholder(zh) ? sanitizeTerminology(zh) : ''
    return {
      ...sp,
      ...(cleanZh ? { descriptionZh: cleanZh } : {})
    }
  })

  return {
    ...liveData,
    ...(readmeMarkdownZh ? { readmeMarkdownZh } : {}),
    components: translatedComponents,
    subPlugins: translatedSubPlugins,
    translationHashes: {
      maskVersion: TRANSLATION_MASK_VERSION,
      readmeHash,
      compHashes
    }
  }
}

/**
 * Prepare `doc_<entryId>` KV payloads capped at `maxDocKvKeys` (150) total keys
 * and safely below ToolBay's 2 MiB per-key JSON limit.
 */
export function buildDocKvEntries(docs, existingDocKvKeys = [], maxDocKvKeys = MAX_DOC_KV_KEYS) {
  const knownKeys = new Set(existingDocKvKeys.filter(k => typeof k === 'string' && k.startsWith('doc_')))
  const pairs = []
  for (const doc of docs) {
    if (!doc || !doc.entryId) continue
    const key = `doc_${doc.entryId}`
    if (!knownKeys.has(key) && knownKeys.size >= maxDocKvKeys) continue
    knownKeys.add(key)
    pairs.push({ key, value: enforceRowBudget(doc, TOOLBAY_ROW_HARD_LIMIT_BYTES) })
  }
  return pairs
}

async function runSync({ bootstrap, pushToolbay, outPath, dryRun, onlyIds, slug, concurrency, translate, forceTranslate }) {
  const ghToken = resolveGitHubToken()
  const seed = seedSourcesFromDisk()
  let client = null
  let existingSourcesRows = []
  let existingEntriesRows = []
  let existingDocsRows = []
  let existingStacksRows = []
  let existingSummaryKv = []
  let cachedDocRowIds = null
  let existingDocKvKeys = []

  if (pushToolbay) {
    const tbCfg = resolveToolBayConfig()
    if (!tbCfg.token) {
      throw new Error('Missing ToolBay token (set TOOLBAY_TOKEN or log in via `toolbay login`)')
    }
    client = new ToolBayRestClient({ server: tbCfg.server, token: tbCfg.token, slug })
    const summary = await client.dataSummary()
    existingSummaryKv = Array.isArray(summary?.kv) ? summary.kv : []
    const tableCounts = new Map((summary?.tables ?? []).map(t => [t.name, Number(t.row_count) || 0]))
    const marketCfgKv = existingSummaryKv.find(k => k.key === 'market_config')?.value
    existingDocKvKeys = existingSummaryKv.map(k => k.key).filter(k => typeof k === 'string' && k.startsWith('doc_'))
    const kvDocRowIds = marketCfgKv?.catalogDocRowIds
    const docsCount = tableCounts.get('catalog_docs') ?? 0

    // `catalog_entries` is slim (<180 KB total), so read all rows reliably in one paginated call
    ;[existingSourcesRows, existingEntriesRows, existingStacksRows] = await Promise.all([
      (tableCounts.get('upstream_sources') ?? 0) > 0 ? client.listAllRows('upstream_sources', 100) : [],
      (tableCounts.get('catalog_entries') ?? 0) > 0 ? client.listAllRows('catalog_entries', 100) : [],
      (tableCounts.get('catalog_stacks') ?? 0) > 0 ? client.listAllRows('catalog_stacks', 100) : []
    ])

    if (docsCount === 0) {
      existingDocsRows = []
    } else if (kvDocRowIds && typeof kvDocRowIds === 'object' && Object.keys(kvDocRowIds).length === docsCount) {
      cachedDocRowIds = kvDocRowIds
      existingDocsRows = []
    } else {
      console.log(`Loading existing catalog_docs (${docsCount} rows, 1 per page) to build row ID index...`)
      existingDocsRows = await client.listAllRows('catalog_docs', 1, { concurrency: 1, logProgress: true })
    }

    if (bootstrap && !dryRun) {
      const existingSourceIds = new Set(existingSourcesRows.map(r => String(r?.data?.sourceId || r?.data?.id || '')).filter(Boolean))
      const missingSources = seed.sourceRows.filter(s => !existingSourceIds.has(String(s.sourceId)))
      if (missingSources.length > 0) {
        console.log(`Bootstrapping ${missingSources.length} missing upstream_sources seed(s) (preserving ${existingSourcesRows.length} existing)...`)
        await client.upsertByKey('upstream_sources', 'sourceId', missingSources, existingSourcesRows)
        existingSourcesRows = await client.listAllRows('upstream_sources', 100)
      } else {
        console.log(`upstream_sources has all ${seed.sourceRows.length} seed(s) (${existingSourcesRows.length} total); preserving existing rows.`)
      }

      // Sync non-admin-edited URL relocation for composiohq-agent-skills if stale 404 URL is stored
      const composioRow = existingSourcesRows.find(r => r?.data?.sourceId === 'composiohq-agent-skills')
      const composioSeed = seed.sourceRows.find(s => s.sourceId === 'composiohq-agent-skills')
      if (composioRow && composioSeed && composioRow.data?.adminEdited !== true && composioRow.data?.repoUrl === 'https://github.com/ComposioHQ/agent-skills') {
        console.log('Updating moved repository URL for composiohq-agent-skills -> ComposioHQ/awesome-claude-skills...')
        const updatedRow = {
          ...composioRow.data,
          name: composioSeed.name,
          repoUrl: composioSeed.repoUrl,
          sourceUrl: composioSeed.sourceUrl,
          syncStatus: 'idle',
          syncError: ''
        }
        await client.updateRow('upstream_sources', composioRow.id, updatedRow)
        composioRow.data = updatedRow
      }

      const existingStackIds = new Set(existingStacksRows.map(r => String(r?.data?.stackId || r?.data?.id || '')).filter(Boolean))
      const missingStacks = seed.stackRows.filter(s => !existingStackIds.has(String(s.stackId)))
      if (missingStacks.length > 0) {
        console.log(`Bootstrapping ${missingStacks.length} missing catalog_stacks seed(s) (preserving ${existingStacksRows.length} existing)...`)
        await client.upsertByKey('catalog_stacks', 'stackId', missingStacks, existingStacksRows)
        existingStacksRows = await client.listAllRows('catalog_stacks', 100)
      } else {
        console.log(`catalog_stacks has all ${seed.stackRows.length} seed(s) (${existingStacksRows.length} total); preserving existing rows.`)
      }
    }
  }

  const sourceList = existingSourcesRows.length > 0 ? existingSourcesRows.map(r => r.data).filter(Boolean) : seed.sourceRows

  const existingEntryMap = new Map()
  for (const row of existingEntriesRows) {
    const key = row?.data?.entryId || row?.data?.id
    if (key) existingEntryMap.set(String(key), row.data)
  }
  const existingDocMap = new Map()
  for (const row of existingDocsRows) {
    const key = row?.data?.entryId
    if (key) existingDocMap.set(String(key), row.data)
  }
  for (const kvItem of existingSummaryKv) {
    if (typeof kvItem?.key === 'string' && kvItem.key.startsWith('doc_') && kvItem.value && typeof kvItem.value === 'object') {
      const key = kvItem.key.slice(4)
      if (key && !existingDocMap.has(key)) existingDocMap.set(key, kvItem.value)
    }
  }

  const firstPartyItems = translate ? loadFirstPartyTranslations() : {}
  const translationCache = translate ? seedTranslationCache(existingDocMap, firstPartyItems, { forceTranslate }) : new Map()
  const translationSegmentCache = new Map()
  const translationStats = {}

  const targetSources = sourceList.filter(s => {
    const sid = String(s.sourceId || s.id)
    if (onlyIds && onlyIds.size > 0 && !onlyIds.has(sid)) return false
    return true
  })

  const enabledSources = targetSources.filter(s => s.enabled !== false)
  const disabledSources = targetSources.filter(s => s.enabled === false)

  let firstPartyRepoMetaPromise = null
  const getFirstPartyRepoMeta = () => {
    if (!firstPartyRepoMetaPromise) {
      firstPartyRepoMetaPromise = fetchRepoMetadataAndSha('Sivan757', 'dsh-agent-plugins-market', 'main', ghToken).catch(() => ({
        stars: 0,
        lastCommitSha: '',
        updatedAt: new Date().toISOString().slice(0, 10),
        license: 'MIT',
        topics: []
      }))
    }
    return firstPartyRepoMetaPromise
  }

  const nowIso = new Date().toISOString()
  console.log(
    `Syncing ${enabledSources.length} enabled source(s)${disabledSources.length ? ` (+${disabledSources.length} disabled propagated)` : ''} (GitHub token: ${ghToken ? 'present' : 'unauthenticated'}, translate: ${translate ? `on [seeded ${translationCache.size} cache entries]` : 'off'})...`
  )

  const syncedPairs = await mapWithConcurrency(enabledSources, concurrency, async source => {
    const sourceId = String(source.sourceId || source.id)
    const existingEntry = existingEntryMap.get(sourceId)
    const existingDoc = existingDocMap.get(sourceId)
    try {
      let liveData
      if (source.firstParty) {
        const [scanned, fpMeta] = await Promise.all([scanFirstPartyPlugin(sourceId), getFirstPartyRepoMeta()])
        liveData = {
          stars: fpMeta.stars,
          lastCommitSha: fpMeta.lastCommitSha,
          updatedAt: fpMeta.updatedAt,
          license: scanned.license,
          version: scanned.version,
          keywords: scanned.keywords,
          ...(scanned.readmeMarkdown ? { readmeMarkdown: scanned.readmeMarkdown, readmeTruncated: false } : {}),
          capabilities: scanned.capabilities,
          components: scanned.components,
          contextTokens: scanned.contextTokens
        }
      } else {
        liveData = await syncUpstreamGitHubRepo(source, ghToken)
      }

      if (translate) {
        liveData = await translateLiveData(liveData, {
          existingDoc: existingDoc,
          translationCache,
          segmentCache: translationSegmentCache,
          stats: translationStats,
          forceTranslate
        })
      }

      const entry = mergeCatalogEntry({ source, liveData, existingEntry, syncError: '', nowIso })
      const docRecord = buildCatalogDocsRecord({
        entryId: sourceId,
        repoUrl: entry.repoUrl,
        updatedAt: entry.updatedAt,
        lastCommitSha: entry.lastCommitSha,
        liveData,
        existingDoc
      })
      const updatedSource = {
        ...source,
        sourceId,
        syncStatus: 'ok',
        syncError: '',
        lastSyncedAt: nowIso,
        lastCommitSha: liveData.lastCommitSha || source.lastCommitSha || ''
      }
      const c = entry.capabilities
      const compTotal =
        (entry.components?.skills?.length ?? 0) +
        (entry.components?.commands?.length ?? 0) +
        (entry.components?.agents?.length ?? 0) +
        (entry.components?.outputStyles?.length ?? 0)
      console.log(
        `  [ok] ${sourceId}: stars=${entry.stars}, sha=${(entry.lastCommitSha || '').slice(0, 7) || '-'}, skills=${c.skills}, cmd=${c.commands}, ag=${c.agents}, styles=${c.outputStyles ?? 0}, mcp=${c.mcp}, indexed=${compTotal}`
      )
      return { source: updatedSource, entry, docRecord, ok: true }
    } catch (err) {
      const msg = redactSecrets(err?.message ?? err)
      console.warn(`  [error] ${sourceId}: ${msg}`)
      const entry = mergeCatalogEntry({ source, liveData: null, existingEntry, syncError: msg, nowIso })
      const docRecord = existingDoc
        ? null
        : buildCatalogDocsRecord({ entryId: sourceId, repoUrl: entry.repoUrl, updatedAt: entry.updatedAt, lastCommitSha: entry.lastCommitSha, liveData: null })
      const updatedSource = {
        ...source,
        sourceId,
        syncStatus: 'error',
        syncError: msg,
        lastSyncedAt: nowIso
      }
      return { source: updatedSource, entry, docRecord, ok: false }
    }
  })

  // Propagate `enabled: false` from disabled upstream_sources onto `catalog_entries` (unless adminEdited)
  const disabledEntries = []
  for (const src of disabledSources) {
    const sid = String(src.sourceId || src.id)
    const existingEntry = existingEntryMap.get(sid)
    if (existingEntry && existingEntry.adminEdited !== true && existingEntry.enabled !== false) {
      disabledEntries.push({
        ...existingEntry,
        enabled: false,
        lastSyncedAt: nowIso
      })
    }
  }

  const syncedSources = syncedPairs.map(p => p.source)
  const syncedEntries = [...syncedPairs.map(p => p.entry), ...disabledEntries]
  const syncedDocs = syncedPairs.map(p => p.docRecord).filter(Boolean)

  // Always merge onto the full existing catalog map so `--only` never truncates catalog KV or stacks
  const fullEntryMap = mergeFullEntryMap(Array.from(existingEntryMap.values()), syncedEntries)
  const fullEntriesList = Array.from(fullEntryMap.values())

  const baseStacks = existingStacksRows.length > 0 ? existingStacksRows.map(r => r.data).filter(Boolean) : seed.stackRows
  const updatedStacks = baseStacks.map(st => {
    const stackId = String(st.stackId || st.id)
    const pluginIds = Array.isArray(st.pluginIds) ? st.pluginIds : []
    const totalTokens = pluginIds.reduce((sum, pid) => sum + (fullEntryMap.get(pid)?.contextTokens ?? 0), 0)
    return {
      ...st,
      id: stackId,
      stackId,
      totalTokens
    }
  })

  // Build full cross-repo deduplicated components_index across all 7 component kinds
  const fullDocMap = new Map(existingDocMap)
  for (const doc of syncedDocs) {
    if (doc?.entryId) fullDocMap.set(String(doc.entryId), doc)
  }
  const componentsIndex = buildComponentsIndex(fullEntriesList, fullDocMap, {
    generatedAt: nowIso.slice(0, 10),
    maxBytes: COMPONENTS_INDEX_KV_HARD_LIMIT_BYTES,
    omitBodies: false
  })
  const componentsIndexBytes = Buffer.byteLength(JSON.stringify(componentsIndex), 'utf8')
  if (componentsIndexBytes >= 1.5 * 1024 * 1024) {
    throw new Error(`components_index KV exceeded 1.5 MiB hard budget (${componentsIndexBytes} bytes)`)
  }
  console.log(`Built components_index: ${componentsIndex.totalComponents} unique components (${JSON.stringify(componentsIndex.counts)}, ${componentsIndexBytes} bytes)`)

  if (outPath) {
    const payload = {
      schemaVersion: '3.0.0',
      generatedAt: nowIso,
      totalEntries: fullEntriesList.length,
      sources: syncedSources,
      stacks: updatedStacks,
      entries: fullEntriesList,
      docs: syncedDocs,
      componentsIndex
    }
    writeFileSync(resolve(outPath), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    console.log(`Wrote sync output to ${resolve(outPath)}`)
  }

  if (pushToolbay && !dryRun && client) {
    console.log(`Pushing to ToolBay (${client.server}, slug=${client.slug})...`)
    const docKvPairs = buildDocKvEntries(syncedDocs, existingDocKvKeys)
    const slimCatalog = buildSlimCatalogForKv(fullEntriesList, updatedStacks, nowIso)
    if (PLACEHOLDER_LEAK_RE.test(JSON.stringify(slimCatalog))) {
      throw new Error('Refusing ToolBay push: leaked translation placeholder detected in catalog KV')
    }
    if (PLACEHOLDER_LEAK_RE.test(JSON.stringify(componentsIndex))) {
      throw new Error('Refusing ToolBay push: leaked translation placeholder detected in components_index KV')
    }
    for (const pair of docKvPairs) {
      if (PLACEHOLDER_LEAK_RE.test(JSON.stringify(pair.value))) {
        throw new Error(`Refusing ToolBay push: leaked translation placeholder detected in ${pair.key}`)
      }
    }

    const srcRes = await client.upsertByKey('upstream_sources', 'sourceId', syncedSources, existingSourcesRows)
    const entRes = await client.upsertByKey('catalog_entries', 'entryId', syncedEntries, existingEntriesRows)
    const stkRes = await client.upsertByKey('catalog_stacks', 'stackId', updatedStacks, existingStacksRows)

    // Write `doc_<entryId>` KV before `catalog_docs` table upsert so translations are cached immediately
    let docKvDone = 0
    let docKvSkipped = 0
    await mapWithConcurrency(docKvPairs, 3, async ({ key, value }) => {
      const prevDoc = existingDocMap.get(value.entryId)
      if (prevDoc && canonicalJson(prevDoc) === canonicalJson(value)) {
        docKvSkipped += 1
      } else {
        await client.setKV(key, value)
      }
      docKvDone += 1
      if (docKvPairs.length > 10 && (docKvDone % 5 === 0 || docKvDone === docKvPairs.length)) {
        console.log(`  [toolbay] kv doc_*: processed ${docKvDone}/${docKvPairs.length} (${docKvSkipped} unchanged)...`)
      }
    })

    await client.setKV('catalog', slimCatalog)
    await client.setKV('components_index', componentsIndex)
    console.log(`  [toolbay] kv catalog & components_index (${componentsIndexBytes} bytes) updated.`)

    const docRes = await client.upsertByKey('catalog_docs', 'entryId', syncedDocs, existingDocsRows.length > 0 ? existingDocsRows : null, {
      cachedIdMap: cachedDocRowIds,
      concurrency: 2
    })

    await client.setKV('market_config', {
      schemaVersion: '3.0.0',
      adminUserIds: ADMIN_USER_IDS,
      adminEmails: ADMIN_EMAILS,
      lastUpstreamSyncAt: nowIso,
      sourceOfTruth: 'tables',
      catalogEntryRowIds: entRes.idMap,
      catalogDocRowIds: docRes.idMap
    })

    console.log(
      `ToolBay upsert complete: upstream_sources (+${srcRes.created}/~${srcRes.updated}), catalog_entries (+${entRes.created}/~${entRes.updated}), catalog_docs (+${docRes.created}/~${docRes.updated}), catalog_stacks (+${stkRes.created}/~${stkRes.updated}), KV market_config, catalog, components_index (${componentsIndexBytes} bytes) & ${docKvPairs.length} doc_* keys updated.`
    )
  }

  const okCount = syncedPairs.filter(p => p.ok).length
  const errCount = syncedPairs.length - okCount
  console.log(`Sync summary: ${okCount} ok, ${errCount} error(s)${translate ? ` | translation stats=${JSON.stringify(translationStats)}` : ''}`)
}

async function runSelfTest() {
  // 1. Frontmatter + full untruncated bodyMarkdown (> 1000 chars), preserving technical terms ("test suite")
  const longBodyLines = [
    '# Detailed Guide',
    '',
    'Run the full test suite and cipher suite verification before shipping.',
    'Intro paragraph explaining `test-suite` and https://example.com/eval-suite.',
    '',
    '| Col A | Col B |',
    '| --- | --- |',
    '| val1 | val2 |',
    '',
    '```ts',
    'export function runTestSuite() { return "suite" }',
    '```',
    '',
    ...Array.from({ length: 40 }, (_, i) => `- Bullet point ${i + 1}: detailed engineering workflow step with **markdown** formatting.`)
  ].join('\n')
  const sampleMd = `---\nname: suite-runner\ndescription: >\n  Full multi-line skill\n  description\nargument-hint: "[target]"\nmodel: sonnet\n---\n\n${longBodyLines}\n`
  const parsedSkill = parseUpstreamComponentMarkdown(
    'skills',
    'suite-runner',
    'skills/suite-runner/SKILL.md',
    'https://github.com/org/repo/blob/main/skills/suite-runner/SKILL.md',
    sampleMd
  )
  const parsedCmd = parseUpstreamComponentMarkdown(
    'commands',
    'deploy-check',
    'commands/deploy-check.md',
    'https://github.com/org/repo/blob/main/commands/deploy-check.md',
    sampleMd
  )
  const parsedAgent = parseUpstreamComponentMarkdown('agents', 'reviewer', 'agents/reviewer.md', 'https://github.com/org/repo/blob/main/agents/reviewer.md', sampleMd)

  // 2. Terminology sanitization preserves URLs, paths, multi-backtick code, indented code, and raw component names/bodies
  const mixedProse = [
    'This test suite checks eval suites and 套件 in prose,',
    'keeps https://github.com/org/my-suite, skills/test-suite/SKILL.md, ``inline `suite` code``, and:',
    '    const indentedSuite = true',
    '````js',
    'const suite = true',
    '````'
  ].join('\n')
  const sanitized = sanitizeTerminology(mixedProse)

  // 3. Manifest discovery parity (.plugin, .kimi-plugin, .agents/plugins, root marketplace.json) & excluding commands/README.md
  const megaPaths = [
    '.plugin/marketplace.json',
    '.kimi-plugin/marketplace.json',
    '.agents/plugins/marketplace.json',
    'marketplace.json',
    'plugins/foo/.claude-plugin/plugin.json',
    'commands/README.md',
    'agents/README.md',
    ...Array.from({ length: 45 }, (_, i) => `plugins/p${i}/skills/skill-${i}/SKILL.md`),
    'plugins/p0/commands/cmd-a.md',
    'plugins/p0/agents/agent-a.md',
    'plugins/p0/.mcp.json'
  ]
  const discovered = discoverRepoFiles(megaPaths)

  // 4. 2 MiB row budget guard on catalog_docs
  const giantBody = 'x'.repeat(800 * 1024)
  const oversizedDoc = {
    entryId: 'huge-repo',
    readmeMarkdown: 'r'.repeat(600 * 1024),
    components: {
      skills: [
        { name: 's1', description: 'd1', bodyMarkdown: giantBody, sourcePath: 'a', fileUrl: 'https://x/a' },
        { name: 's2', description: 'd2', bodyMarkdown: giantBody, sourcePath: 'b', fileUrl: 'https://x/b' }
      ],
      commands: [],
      agents: [],
      mcp: [],
      lsp: [],
      hooks: []
    }
  }
  const budgetedDoc = enforceRowBudget(oversizedDoc, 1200 * 1024)
  const budgetedBytes = Buffer.byteLength(JSON.stringify(budgetedDoc), 'utf8')

  // 5. Split slim `catalog_entries` vs heavy `catalog_docs` + adminEdited preservation + enabled:false propagation
  const existingAdminEntry = {
    id: 'obra-superpowers',
    entryId: 'obra-superpowers',
    adminEdited: true,
    name: 'obra/superpowers',
    summary: { zh: '管理员定制摘要', en: 'Admin custom summary' },
    description: { zh: '管理员定制描述', en: 'Admin custom description' },
    featured: false,
    categories: ['security'],
    enabled: false,
    tags: ['curated-tag']
  }
  const liveSample = {
    stars: 12345,
    lastCommitSha: 'abcdef1234567890',
    updatedAt: '2026-12-14',
    license: 'MIT',
    capabilities: { skills: 14, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 1 },
    readmeMarkdown: '# Superpowers\n\nRuns the full test suite.',
    readmeTruncated: false,
    readmeUrl: 'https://github.com/obra/superpowers/blob/main/README.md',
    subPlugins: [{ name: 'sub1', description: 'desc' }],
    components: {
      skills: [
        {
          name: 'tdd',
          description: 'TDD',
          bodyMarkdown: '# TDD\n\nUse a test suite.',
          sourcePath: 'skills/tdd/SKILL.md',
          fileUrl: 'https://github.com/obra/superpowers/blob/main/skills/tdd/SKILL.md'
        }
      ],
      commands: [],
      agents: [],
      mcp: [],
      lsp: [],
      hooks: []
    }
  }
  const mergedAdmin = mergeCatalogEntry({
    source: {
      id: 'obra-superpowers',
      sourceId: 'obra-superpowers',
      repoUrl: 'https://github.com/obra/superpowers',
      sourceUrl: 'https://github.com/obra/superpowers',
      featured: true,
      categories: ['workflow'],
      enabled: true,
      tags: ['upstream-tag'],
      summary: { zh: '上游摘要', en: 'Upstream summary' },
      description: { zh: '上游描述', en: 'Upstream desc' }
    },
    liveData: liveSample,
    existingEntry: existingAdminEntry,
    nowIso: '2026-12-15T00:00:00.000Z'
  })
  const docRecord = buildCatalogDocsRecord({
    entryId: 'obra-superpowers',
    repoUrl: 'https://github.com/obra/superpowers',
    updatedAt: mergedAdmin.updatedAt,
    lastCommitSha: mergedAdmin.lastCommitSha,
    liveData: liveSample
  })

  // 6. `--only` partial merge preserves existing catalog entries
  const fullMap = mergeFullEntryMap(
    [
      { entryId: 'a', id: 'a', stars: 10 },
      { entryId: 'b', id: 'b', stars: 20 }
    ],
    [{ entryId: 'a', id: 'a', stars: 99 }]
  )

  // 7. Error sync preserves entry with syncStatus: 'error' & propagates enabled:false when not adminEdited
  const errored = mergeCatalogEntry({
    source: { id: 'broken-repo', repoUrl: 'https://github.com/org/broken', sourceUrl: 'https://github.com/org/broken', enabled: false },
    liveData: null,
    existingEntry: { id: 'broken-repo', entryId: 'broken-repo', adminEdited: false, enabled: true, summary: { en: 'keep' } },
    syncError: 'GitHub API 404: Not Found',
    nowIso: '2026-12-15T00:00:00.000Z'
  })

  // 8. `doc_<entryId>` KV mirror enforces 150-key cap, 2 MiB budget guard, and preserves >120 char description
  const longDesc = 'Untruncated component description '.repeat(8).trim()
  const manyDocs = Array.from({ length: 160 }, (_, i) => ({
    entryId: `pkg-${i}`,
    repoUrl: `https://github.com/org/pkg-${i}`,
    readmeMarkdown: i === 0 ? 'r'.repeat(600 * 1024) : '# Readme',
    components: {
      skills: [
        {
          name: `skill-${i}`,
          description: longDesc,
          bodyMarkdown: i === 0 ? 'b'.repeat(1000 * 1024) : '# Skill body',
          sourcePath: `skills/skill-${i}/SKILL.md`,
          fileUrl: `https://github.com/org/pkg-${i}/blob/main/skills/skill-${i}/SKILL.md`
        }
      ],
      commands: [],
      agents: [],
      mcp: [],
      hooks: [],
      lsp: []
    }
  }))
  const kvDocPairs = buildDocKvEntries(manyDocs, ['doc_existing-a', 'doc_existing-b'], 150)
  const firstKvDocBytes = Buffer.byteLength(JSON.stringify(kvDocPairs[0].value), 'utf8')

  // 9. Translation integration: doc fields get Zh, slim catalog_entries keeps only clipped descriptionZh, and hash reuse skips translator
  let mockCalls = 0
  const mockTranslate = async batch => {
    mockCalls += 1
    return batch.map(t => t.replace('Superpowers', '超能力').replace('Runs the full', '运行完整').replace('TDD workflow', 'TDD 工作流').replace('Sub plugin helper', '子插件助手'))
  }
  const translatedLive = await translateLiveData(
    {
      ...liveSample,
      subPlugins: [
        { name: 'sub1', description: 'Sub plugin helper' },
        { name: 'same-name', description: 'same-name' }
      ],
      components: {
        ...liveSample.components,
        skills: [
          {
            name: 'tdd',
            description: 'TDD workflow',
            bodyMarkdown: '# TDD\n\nRuns the full checks.',
            sourcePath: 'skills/tdd/SKILL.md',
            fileUrl: 'https://github.com/obra/superpowers/blob/main/skills/tdd/SKILL.md'
          }
        ]
      }
    },
    { translator: mockTranslate }
  )
  const translatedDoc = buildCatalogDocsRecord({
    entryId: 'obra-superpowers',
    repoUrl: 'https://github.com/obra/superpowers',
    updatedAt: '2026-12-14',
    lastCommitSha: 'abcdef',
    liveData: translatedLive
  })
  const translatedEntry = mergeCatalogEntry({
    source: { id: 'obra-superpowers', repoUrl: 'https://github.com/obra/superpowers', sourceUrl: 'https://github.com/obra/superpowers' },
    liveData: translatedLive,
    nowIso: '2026-12-15T00:00:00.000Z'
  })
  const callsBeforeStale = mockCalls
  const staleDoc = { ...translatedDoc, translationHashes: { readmeHash: translatedDoc.translationHashes.readmeHash, compHashes: translatedDoc.translationHashes.compHashes } }
  const refreshedStale = await translateLiveData(
    {
      ...liveSample,
      subPlugins: [{ name: 'sub1', description: 'Sub plugin helper' }],
      components: {
        ...liveSample.components,
        skills: [
          {
            name: 'tdd',
            description: 'TDD workflow',
            bodyMarkdown: '# TDD\n\nRuns the full checks.',
            sourcePath: 'skills/tdd/SKILL.md',
            fileUrl: 'https://github.com/obra/superpowers/blob/main/skills/tdd/SKILL.md'
          }
        ]
      }
    },
    { existingDoc: staleDoc, translationCache: seedTranslationCache(new Map([['obra-superpowers', staleDoc]]), {}), translator: mockTranslate }
  )
  const staleCallsDelta = mockCalls - callsBeforeStale

  const callsBeforeReuse = mockCalls
  const reusedLive = await translateLiveData(
    {
      ...liveSample,
      subPlugins: [{ name: 'sub1', description: 'Sub plugin helper' }],
      components: {
        ...liveSample.components,
        skills: [
          {
            name: 'tdd',
            description: 'TDD workflow',
            bodyMarkdown: '# TDD\n\nRuns the full checks.',
            sourcePath: 'skills/tdd/SKILL.md',
            fileUrl: 'https://github.com/obra/superpowers/blob/main/skills/tdd/SKILL.md'
          }
        ]
      }
    },
    { existingDoc: translatedDoc, translationCache: seedTranslationCache(new Map([['obra-superpowers', translatedDoc]]), {}), translator: mockTranslate }
  )
  const reuseCallsDelta = mockCalls - callsBeforeReuse

  // 10. outputStyles discovery, 3-stage component cost & cross-repo deduplicated components_index
  const megaPathsWithStyles = [...megaPaths, 'output-styles/concise.md', 'output-styles/README.md', 'plugins/p0/output-styles/socratic.md']
  const discoveredWithStyles = discoverRepoFiles(megaPathsWithStyles)
  const parsedStyle = parseUpstreamComponentMarkdown(
    'outputStyles',
    'concise',
    'output-styles/concise.md',
    'https://github.com/org/repo/blob/main/output-styles/concise.md',
    '---\nname: concise-mentor\ndescription: Short mentor output style\n---\n\nAlways reply concisely and use scripts/check.py when verifying.',
    { extraFilesCount: 2 }
  )
  const idxEntries = [
    {
      id: 'repo-a',
      entryId: 'repo-a',
      name: 'Repo A',
      author: 'Org A',
      stars: 100,
      firstParty: false,
      enabled: true,
      repoUrl: 'https://github.com/org-a/repo-a'
    },
    {
      id: 'repo-b',
      entryId: 'repo-b',
      name: 'Repo B',
      author: 'Org B',
      stars: 500,
      firstParty: true,
      enabled: true,
      repoUrl: 'https://github.com/org-b/repo-b'
    }
  ]
  const idxDocs = new Map([
    [
      'repo-a',
      {
        entryId: 'repo-a',
        components: {
          skills: [{ name: 'tdd', description: 'TDD A', bodyMarkdown: 'Run scripts/run.py\n' + 'x'.repeat(200), sourcePath: 'skills/tdd/SKILL.md', fileUrl: 'https://x/a' }],
          agents: [],
          commands: [{ name: '/review', description: 'Code review', bodyMarkdown: '# Review', sourcePath: 'commands/review.md', fileUrl: 'https://x/cmd' }],
          mcp: [{ name: 'ctx7', description: 'Context7 MCP', bodyMarkdown: 'npx ctx7', sourcePath: '.mcp.json', fileUrl: 'https://x/mcp' }],
          hooks: [{ name: 'PreToolUse', description: 'Guard hook', bodyMarkdown: 'echo ok', sourcePath: 'hooks/hooks.json', fileUrl: 'https://x/hook' }],
          lsp: [{ name: 'ts', description: 'TypeScript LSP', bodyMarkdown: 'typescript-language-server', sourcePath: '.lsp.json', fileUrl: 'https://x/lsp' }],
          outputStyles: [parsedStyle]
        }
      }
    ],
    [
      'repo-b',
      {
        entryId: 'repo-b',
        components: {
          skills: [
            {
              name: 'TDD',
              description: 'TDD B',
              descriptionZh: '测试驱动开发',
              bodyMarkdown: '# First party TDD',
              sourcePath: 'skills/tdd/SKILL.md',
              fileUrl: 'https://x/b',
              extraFilesCount: 3
            }
          ],
          agents: [{ name: 'reviewer', description: 'Review agent', bodyMarkdown: '# Reviewer', sourcePath: 'agents/reviewer.md', fileUrl: 'https://x/ag' }],
          commands: [],
          mcp: [],
          hooks: [],
          lsp: [],
          outputStyles: []
        }
      }
    ]
  ])
  const builtIdx = buildComponentsIndex(idxEntries, idxDocs, { generatedAt: '2026-12-16', maxBytes: 120 * 1024, omitBodies: false })
  const dedupedTdd = builtIdx.items.find(it => it.kind === 'skills' && it.name === 'TDD')

  const checks = [
    parsedSkill.name === 'suite-runner' && parsedSkill.description === 'Full multi-line skill description',
    parsedSkill.bodyMarkdown.length > 1000 &&
      parsedSkill.bodyMarkdown.includes('test suite') &&
      parsedSkill.bodyMarkdown.includes('cipher suite') &&
      !parsedSkill.bodyMarkdown.startsWith('---'),
    parsedSkill.bodyMarkdown.includes('| Col A | Col B |') && parsedSkill.bodyMarkdown.includes('```ts'),
    parsedCmd.name === '/suite-runner' && parsedCmd.argumentHint === '[target]',
    parsedAgent.model === 'sonnet',
    sanitized.includes('test collection') && sanitized.includes('eval benchmark') && sanitized.includes('扩展'),
    !sanitized.includes('套件') &&
      sanitized.includes('https://github.com/org/my-suite') &&
      sanitized.includes('skills/test-suite/SKILL.md') &&
      sanitized.includes('``inline `suite` code``') &&
      sanitized.includes('    const indentedSuite = true') &&
      sanitized.includes('const suite = true'),
    discovered.marketplaceManifests.length === 4 &&
      discovered.pluginManifests.includes('plugins/foo/.claude-plugin/plugin.json') &&
      discovered.skills.length === 45 &&
      discovered.commands.length === 1 &&
      discovered.agents.length === 1 &&
      discovered.mcpConfigs.length === 1,
    budgetedBytes <= 1200 * 1024 && budgetedDoc.components.skills.some(s => s.lazyBody === true),
    mergedAdmin.adminEdited === true &&
      mergedAdmin.readmeMarkdown === undefined &&
      mergedAdmin.subPlugins === undefined &&
      mergedAdmin.components.skills[0].bodyMarkdown === undefined &&
      mergedAdmin.components.skills[0].hasBody === true &&
      mergedAdmin.hasReadme === true &&
      mergedAdmin.lastSyncedAt === '2026-12-15T00:00:00.000Z' &&
      mergedAdmin.summary.en === 'Admin custom summary' &&
      mergedAdmin.featured === false &&
      mergedAdmin.enabled === false &&
      mergedAdmin.stars === 12345 &&
      mergedAdmin.lastCommitSha === 'abcdef1234567890' &&
      mergedAdmin.capabilities.skills === 14 &&
      mergedAdmin.syncStatus === 'ok',
    docRecord.entryId === 'obra-superpowers' &&
      docRecord.readmeMarkdown.includes('test suite') &&
      docRecord.components.skills[0].bodyMarkdown.includes('test suite') &&
      docRecord.subPlugins.length === 1,
    fullMap.size === 2 && fullMap.get('a').stars === 99 && fullMap.get('b').stars === 20,
    errored.syncStatus === 'error' &&
      errored.syncError.includes('404') &&
      errored.enabled === false &&
      errored.readmeMarkdownZh === undefined &&
      errored.translationHashes === undefined,
    kvDocPairs.length === 148 &&
      kvDocPairs[0].key === 'doc_pkg-0' &&
      firstKvDocBytes <= TOOLBAY_ROW_HARD_LIMIT_BYTES &&
      kvDocPairs[1].value.components.skills[0].description === longDesc &&
      kvDocPairs[1].value.components.skills[0].description.length > 120,
    translatedDoc.readmeMarkdownZh?.includes('超能力') &&
      translatedDoc.components.skills[0].descriptionZh === 'TDD 工作流' &&
      translatedDoc.components.skills[0].bodyMarkdownZh?.includes('运行完整') &&
      translatedDoc.subPlugins[0].descriptionZh === '子插件助手' &&
      translatedDoc.subPlugins[1].descriptionZh === undefined &&
      translatedEntry.readmeMarkdownZh === undefined &&
      translatedEntry.components.skills[0].bodyMarkdownZh === undefined &&
      translatedEntry.components.skills[0].descriptionZh === 'TDD 工作流' &&
      translatedDoc.translationHashes?.maskVersion === TRANSLATION_MASK_VERSION &&
      staleCallsDelta > 0 &&
      refreshedStale.translationHashes?.maskVersion === TRANSLATION_MASK_VERSION &&
      reuseCallsDelta === 0 &&
      reusedLive.readmeMarkdownZh === translatedDoc.readmeMarkdownZh,
    discoveredWithStyles.outputStyles.length === 2 &&
      parsedStyle.name === 'concise-mentor' &&
      parsedStyle.alwaysTokens >= 8 &&
      parsedStyle.invokeTokens >= 1 &&
      parsedStyle.extraFilesCount === 2,
    COMPONENT_KINDS.length === 7 &&
      builtIdx.totalComponents === 7 &&
      builtIdx.counts.outputStyles === 1 &&
      Boolean(dedupedTdd) &&
      dedupedTdd.pluginsCount === 2 &&
      dedupedTdd.alternatives.length === 2 &&
      dedupedTdd.primaryPluginId === 'repo-b' &&
      dedupedTdd.extraFilesCount === 3 &&
      !PLACEHOLDER_LEAK_RE.test(JSON.stringify(builtIdx))
  ]

  if (!checks.every(Boolean)) {
    console.error('sync-upstream.mjs self-test failed:', checks)
    process.exit(1)
  }
  console.log(`sync-upstream.mjs self-test: ok (${checks.length} assertions)`)
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--self-test')) {
    await runSelfTest()
    return
  }

  const bootstrap = argv.includes('--bootstrap')
  const pushToolbay = argv.includes('--push-toolbay')
  const translate = argv.includes('--no-translate') ? false : argv.includes('--translate') || pushToolbay
  const forceTranslate = argv.includes('--force-translate')
  const outPath = option(argv, 'out')
  const dryRun = argv.includes('--dry-run')
  const slug = option(argv, 'slug') || DEFAULT_SLUG
  const concurrency = Math.max(1, Math.min(8, Number(option(argv, 'concurrency') || 4)))
  const onlyRaw = option(argv, 'only')
  const onlyIds = onlyRaw
    ? new Set(
        onlyRaw
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      )
    : null
  const shouldSync = argv.includes('--sync') || pushToolbay || Boolean(outPath) || bootstrap

  if (!shouldSync) {
    console.error(
      'Usage: node apps/online-market/sync-upstream.mjs [--bootstrap] [--sync] [--push-toolbay] [--translate|--no-translate] [--force-translate] [--out <file>] [--dry-run] [--self-test]'
    )
    process.exit(2)
  }

  await runSync({ bootstrap, pushToolbay, outPath, dryRun, onlyIds, slug, concurrency, translate, forceTranslate })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (err) {
    console.error('sync-upstream failed:', redactSecrets(err?.message ?? err))
    process.exit(1)
  }
}
