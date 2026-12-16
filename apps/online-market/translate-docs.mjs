#!/usr/bin/env node
/**
 * Markdown-safe machine translation & content-hash cache engine for DSH Online Market.
 *
 * Reuses the two keyless public endpoints from `packages/market-translation/src/runtime/host/machine-translator.ts`:
 *   1. Primary : Microsoft Consumer Endpoint (`https://edge.microsoft.com/translate/translatetext`)
 *   2. Fallback: Google Public Endpoint (`https://translate-pa.googleapis.com/v1/translateHtml`)
 *
 * Uses `curl` via `execFile` when proxy env vars (`HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY`) are set
 * because Node's native `fetch()` ignores proxy env vars, and falls back to `fetch()` cleanly
 * when no proxy is configured or `curl` is unavailable.
 *
 * Usage:
 *   node apps/online-market/translate-docs.mjs --self-test
 *   node apps/online-market/translate-docs.mjs --first-party
 */
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FIRST_PARTY_TRANSLATIONS_PATH, redactSecrets, scanFirstPartyPlugin, sha256Hex } from './build.mjs'

export const MS_TRANSLATE_ENDPOINT = 'https://edge.microsoft.com/translate/translatetext?to=zh-Hans&isEnterpriseClient=false'
export const GOOGLE_TRANSLATE_ENDPOINT = 'https://translate-pa.googleapis.com/v1/translateHtml'
const GOOGLE_API_KEY = 'AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520'

export const DEFAULT_README_TRANSLATE_MAX_BYTES = 24 * 1024
export const README_TRUNCATION_NOTE = '[... README 后半部分请点「原文」或 GitHub 查看完整内容]'

const MAX_BATCH_ITEMS = 15
const MAX_BATCH_CHARS = 3500
const DEFAULT_CONCURRENCY = 2
const DEFAULT_TIMEOUT_MS = 20000
const ERROR_BODY_LIMIT = 200
const FIRST_PARTY_PLUGIN_IDS = ['plugin-dev', 'toolkit', 'engineering']

const PLACEHOLDER_RE = /⟦[A-Z]\d+⟧/
const PLACEHOLDER_GLOBAL_RE = /⟦[A-Z]\d+⟧/g
const PLACEHOLDER_SPLIT_RE = /(⟦L\d+⟧)/g
const PLACEHOLDER_TOKEN_RE = /^⟦L\d+⟧$/
const MULTILINE_SENTINEL_RE = /⟪M\d+⟫/
const CJK_RE = /[\u4e00-\u9fff]/g

/**
 * Ordered masking rules: widest spans first so multi-line code sentinels, inline code,
 * `<...>` autolinks/tags, Markdown link targets `(...)`, and URLs are protected before
 * shell variables (`$1`, `$ARGUMENTS`, `${VAR}`), CLI flags, stray `<>&`, and acronyms.
 */
const BASE_MASK_PATTERNS = [
  /⟪M\d+⟫/g,
  /(`+)[^\r\n]*?\1/g,
  /<[^>\r\n]{0,200}>/g,
  /(?<=\])\((?:[^()\r\n]|\([^()\r\n]*\)){1,300}\)/g,
  /https?:\/\/[^\s)>\]]+(?:\([^\s()]*\)[^\s)>\]]*)*/g,
  /(?<![A-Za-z0-9_\\])\$(?:\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Za-z_][A-Za-z0-9_]*|\d+)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_-])--[A-Za-z0-9][A-Za-z0-9-]*(?![A-Za-z0-9_-])/g,
  /[<>&]/g
]
const ACRONYM_MASK_PATTERN = /\b(?:MCP|LSP|DSH|CLI|API|JSON|HTTP|URL|SDK|YAML|SHA-256|Markdown|GitHub|Git)\b/g
const URL_RULE_INDEX = 4

export function hasLeakedPlaceholder(text) {
  return typeof text === 'string' && (PLACEHOLDER_RE.test(text) || MULTILINE_SENTINEL_RE.test(text))
}

function getCacheValue(cache, key) {
  if (!cache || !key) return undefined
  if (cache instanceof Map) return cache.get(key)
  if (typeof cache === 'object' && Object.prototype.hasOwnProperty.call(cache, key)) {
    return cache[key]
  }
  return undefined
}

function setCacheValue(cache, key, value) {
  if (!cache || !key || typeof value !== 'string') return
  if (cache instanceof Map) {
    cache.set(key, value)
  } else if (typeof cache === 'object') {
    cache[key] = value
  }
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

export function hasProxyEnv() {
  return Boolean(process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || process.env.ALL_PROXY || process.env.all_proxy)
}

function buildCurlHeaderConfig(headers) {
  const lines = []
  for (const [k, v] of Object.entries(headers ?? {})) {
    const key = String(k)
    const val = String(v ?? '')
    if (/[\r\n]/.test(key) || /[\r\n]/.test(val)) {
      throw new Error(`Invalid HTTP header containing CR/LF: ${redactSecrets(key)}`)
    }
    const escaped = `${key}: ${val}`.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    lines.push(`header = "${escaped}"`)
  }
  return lines.join('\n')
}

/**
 * Execute an HTTP request via `curl`, passing headers via `-K -` (stdin) and any request body
 * via a `0600` temp file so secrets never appear in CLI args and temp files always clean up.
 */
export function execCurlRequest(
  url,
  { method = 'GET', headers = {}, body = undefined, timeoutMs = DEFAULT_TIMEOUT_MS, noproxy = false, http11ForBody = false, compressed = false, maxBuffer = 16 * 1024 * 1024 } = {}
) {
  const configText = buildCurlHeaderConfig(headers)
  let tmpBodyPath = ''
  let cleaned = false
  const cleanup = () => {
    if (cleaned || !tmpBodyPath) return
    cleaned = true
    try {
      unlinkSync(tmpBodyPath)
    } catch {
      // ignore temp cleanup errors
    }
    tmpBodyPath = ''
  }

  return new Promise((resolvePromise, rejectPromise) => {
    try {
      const args = ['-sS', '-X', method, '--max-time', String(Math.max(1, Math.ceil(timeoutMs / 1000))), '-w', '\n%{http_code}', '-K', '-']
      if (compressed) args.unshift('--compressed')
      if (noproxy) args.unshift('--noproxy', '*')
      if (body !== undefined) {
        if (http11ForBody) args.unshift('--http1.1')
        tmpBodyPath = join(os.tmpdir(), `dsh-curl-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)
        writeFileSync(tmpBodyPath, body, { encoding: 'utf8', mode: 0o600 })
        args.push('--data-binary', `@${tmpBodyPath}`)
      }
      args.push(url)

      const child = execFile('curl', args, { encoding: 'utf8', maxBuffer }, (err, stdout, stderr) => {
        cleanup()
        if (err) {
          const safeDetail = redactSecrets(stderr?.trim() || err.message)
          const wrapped = new Error(`curl failed: ${safeDetail}`)
          wrapped.code = err.code
          rejectPromise(wrapped)
          return
        }
        const lastNl = stdout.lastIndexOf('\n')
        const statusStr = lastNl === -1 ? stdout.trim() : stdout.slice(lastNl + 1).trim()
        const text = lastNl === -1 ? '' : stdout.slice(0, lastNl)
        const status = Number(statusStr) || 0
        resolvePromise({
          ok: status >= 200 && status < 300,
          status,
          statusText: status ? `HTTP ${status}` : 'curl error',
          text
        })
      })
      child.stdin?.end(configText ? `${configText}\n` : '')
    } catch (syncErr) {
      cleanup()
      const safeMsg = redactSecrets(syncErr?.message ?? syncErr)
      const wrapped = new Error(`curl setup failed: ${safeMsg}`)
      wrapped.code = syncErr?.code
      rejectPromise(wrapped)
    }
  })
}

async function fetchPostJson(url, headers, body, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal
    })
    const text = await res.text()
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${redactSecrets(text.slice(0, ERROR_BODY_LIMIT))}`)
    }
    return JSON.parse(text)
  } finally {
    clearTimeout(timer)
  }
}

async function postJsonWithProxy(provider, url, headers, bodyObj, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const body = JSON.stringify(bodyObj)
  if (hasProxyEnv()) {
    try {
      const res = await execCurlRequest(url, { method: 'POST', headers, body, timeoutMs })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status || 'unknown'}: ${redactSecrets(res.text.slice(0, ERROR_BODY_LIMIT))}`)
      }
      return JSON.parse(res.text)
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        throw new Error(`${provider} translate: ${redactSecrets(err?.message ?? err)}`)
      }
    }
  }
  try {
    return await fetchPostJson(url, headers, body, timeoutMs)
  } catch (err) {
    throw new Error(`${provider} translate: ${redactSecrets(err?.message ?? err)}`)
  }
}

function requireBatch(provider, value, expected) {
  if (!Array.isArray(value)) {
    throw new Error(`${provider} translate: expected ${expected} results, got non-array`)
  }
  if (value.length !== expected) {
    throw new Error(`${provider} translate: expected ${expected} results, got ${value.length}`)
  }
  const invalid = value.filter(item => typeof item !== 'string').length
  if (invalid > 0) {
    throw new Error(`${provider} translate: ${invalid} item(s) carried no text`)
  }
  return value
}

export async function microsoftTranslateBatch(texts, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  if (texts.length === 0) return []
  const payload = await postJsonWithProxy('microsoft', MS_TRANSLATE_ENDPOINT, { 'content-type': 'application/json' }, texts, timeoutMs)
  const translated = Array.isArray(payload) ? payload.map(entry => entry?.translations?.[0]?.text) : payload
  return requireBatch('microsoft', translated, texts.length)
}

export async function googleTranslateBatch(texts, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  if (texts.length === 0) return []
  const payload = await postJsonWithProxy(
    'google',
    GOOGLE_TRANSLATE_ENDPOINT,
    {
      'content-type': 'application/json+protobuf',
      'x-goog-api-key': GOOGLE_API_KEY
    },
    [[texts, 'auto', 'zh'], 'wt_lib'],
    timeoutMs
  )
  const batch = Array.isArray(payload) ? payload[0] : undefined
  return requireBatch('google', batch, texts.length)
}

function sleep(ms) {
  return new Promise(resolvePromise => setTimeout(resolvePromise, ms))
}

async function translateRawBatchWithRetry(texts, { translator, timeoutMs = DEFAULT_TIMEOUT_MS, stats, forceProvider = '' } = {}) {
  if (texts.length === 0) return { texts: [], provider: forceProvider || 'none' }

  if (typeof translator === 'function') {
    try {
      const res = await translator(texts, { provider: forceProvider || 'primary' })
      if (stats) stats.providerHits = (stats.providerHits || 0) + 1
      return { texts: requireBatch('custom', res, texts.length), provider: forceProvider || 'custom' }
    } catch {
      await sleep(150)
      try {
        const res = await translator(texts, { provider: forceProvider || 'primary' })
        if (stats) stats.providerHits = (stats.providerHits || 0) + 1
        return { texts: requireBatch('custom', res, texts.length), provider: forceProvider || 'custom' }
      } catch {
        if (stats) stats.failures = (stats.failures || 0) + 1
        return { texts: texts.slice(), provider: 'none' }
      }
    }
  }

  const order = forceProvider === 'google' ? ['google', 'microsoft'] : forceProvider === 'microsoft' ? ['microsoft'] : ['microsoft', 'google']
  for (const prov of order) {
    const fn = prov === 'google' ? googleTranslateBatch : microsoftTranslateBatch
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const out = await fn(texts, { timeoutMs })
        if (stats) {
          if (prov === 'microsoft') stats.msHits = (stats.msHits || 0) + 1
          else stats.googleFallbacks = (stats.googleFallbacks || 0) + 1
        }
        return { texts: out, provider: prov }
      } catch {
        if (attempt === 0) await sleep(prov === 'google' ? 500 : 350)
      }
    }
  }

  if (stats) stats.failures = (stats.failures || 0) + 1
  return { texts: texts.slice(), provider: 'none' }
}

function buildBatches(uniqueTexts, maxItems = MAX_BATCH_ITEMS, maxChars = MAX_BATCH_CHARS) {
  const batches = []
  let current = []
  let currentChars = 0

  for (const text of uniqueTexts) {
    const len = text.length
    if (current.length > 0 && (current.length >= maxItems || currentChars + len > maxChars)) {
      batches.push(current)
      current = []
      currentChars = 0
    }
    current.push(text)
    currentChars += len
  }
  if (current.length > 0) {
    batches.push(current)
  }
  return batches
}

async function translateUniqueMaskedStrings(maskedStrings, opts = {}) {
  const concurrency = Math.max(1, Math.min(4, Number(opts.concurrency || DEFAULT_CONCURRENCY)))
  const segmentCache = !opts.forceProvider && opts.segmentCache instanceof Map ? opts.segmentCache : null
  const resultMap = new Map()
  const providerMap = new Map()
  const missing = []

  for (const str of maskedStrings) {
    if (resultMap.has(str)) continue
    if (segmentCache && segmentCache.has(str)) {
      resultMap.set(str, segmentCache.get(str))
      providerMap.set(str, 'cache')
      if (opts.stats) opts.stats.segmentCacheHits = (opts.stats.segmentCacheHits || 0) + 1
      continue
    }
    resultMap.set(str, str)
    providerMap.set(str, 'none')
    missing.push(str)
  }

  if (missing.length === 0) return { resultMap, providerMap }

  const batches = buildBatches(missing)
  await mapWithConcurrency(batches, concurrency, async batch => {
    const { texts: translated, provider } = await translateRawBatchWithRetry(batch, opts)
    for (let i = 0; i < batch.length; i += 1) {
      const src = batch[i]
      const dst = typeof translated[i] === 'string' ? translated[i] : src
      resultMap.set(src, dst)
      providerMap.set(src, provider)
      if (segmentCache && provider !== 'none') segmentCache.set(src, dst)
    }
  })

  return { resultMap, providerMap }
}

/**
 * Mask inline code, `<...>` fragments, Markdown link targets `(...)`, URLs, shell variables
 * (`$1`, `$ARGUMENTS`, `${VAR}`), `--flags`, `<>&`, and optional acronyms with `⟦L1⟧`, `⟦L2⟧`, ...
 */
export function maskText(input, { includeAcronyms = true } = {}) {
  const placeholders = new Map()
  let text = String(input ?? '')
  let index = 0
  const patterns = includeAcronyms ? [...BASE_MASK_PATTERNS, ACRONYM_MASK_PATTERN] : BASE_MASK_PATTERNS

  patterns.forEach((pattern, ruleIdx) => {
    text = text
      .split(PLACEHOLDER_SPLIT_RE)
      .map(part => {
        if (PLACEHOLDER_TOKEN_RE.test(part)) return part
        return part.replace(pattern, match => {
          // For URLs (pattern index 4), leave trailing sentence punctuation outside placeholder
          let span = match
          let trailing = ''
          if (ruleIdx === URL_RULE_INDEX && (span.startsWith('http://') || span.startsWith('https://'))) {
            const trailMatch = /^([\s\S]*?)([.,;:!?]+)$/.exec(span)
            if (trailMatch && trailMatch[1].length > 8) {
              span = trailMatch[1]
              trailing = trailMatch[2]
            }
          }
          index += 1
          const placeholder = `⟦L${index}⟧`
          placeholders.set(placeholder, span)
          return `${placeholder}${trailing}`
        })
      })
      .join('')
  })
  return { text, placeholders }
}

/**
 * Restore placeholders strictly 1:1. If any placeholder is missing, duplicated, or invented,
 * return `undefined` so the caller can retry or fall back to untouched English.
 */
export function unmaskText(masked, placeholders) {
  if (typeof masked !== 'string') return undefined
  const seen = new Map()
  for (const token of masked.match(PLACEHOLDER_GLOBAL_RE) ?? []) {
    seen.set(token, (seen.get(token) ?? 0) + 1)
  }
  if (seen.size !== placeholders.size) return undefined
  for (const [token, count] of seen) {
    if (count !== 1 || !placeholders.has(token)) return undefined
  }
  let restored = masked.replace(/\]\s+(⟦L\d+⟧)/g, (m, tok) => (placeholders.get(tok)?.startsWith('(') ? `]${tok}` : m))
  for (const [placeholder, original] of placeholders) {
    restored = restored.split(placeholder).join(original)
  }
  if (PLACEHOLDER_RE.test(restored)) return undefined
  return restored
}

function hasUnmatchedBackticks(maskedText) {
  return typeof maskedText === 'string' && maskedText.includes('`')
}

/**
 * Split a GFM table body (between outer pipes) into cells while ignoring `|` inside
 * inline backtick spans (e.g. `` `Write|Edit` ``) or backslash-escaped `\|`.
 */
export function splitTableRow(innerBody) {
  const str = String(innerBody ?? '')
  const cells = []
  let start = 0
  let i = 0
  let tickRun = 0

  while (i < str.length) {
    const ch = str[i]
    if (ch === '\\' && tickRun === 0 && i + 1 < str.length) {
      i += 2
      continue
    }
    if (ch === '`') {
      let run = 1
      while (i + run < str.length && str[i + run] === '`') run += 1
      if (tickRun === 0) {
        tickRun = run
      } else if (run === tickRun) {
        tickRun = 0
      }
      i += run
      continue
    }
    if (ch === '|' && tickRun === 0) {
      cells.push(str.slice(start, i))
      start = i + 1
    }
    i += 1
  }
  cells.push(str.slice(start))
  return cells
}

function splitLinesKeepEol(text) {
  const lines = []
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') {
      lines.push(text.slice(start, i + 1))
      start = i + 1
    }
  }
  if (start < text.length) {
    lines.push(text.slice(start))
  }
  return lines
}

function splitMarkdownBlocks(markdown) {
  const lines = splitLinesKeepEol(String(markdown ?? ''))
  const blocks = []
  let fence = null
  let currentKind = null
  let currentLines = []
  let prevBlankOrStart = true
  let inIndentedCode = false

  const flush = () => {
    if (currentLines.length === 0) return
    blocks.push({ kind: currentKind, text: currentLines.join('') })
    currentKind = null
    currentLines = []
  }

  for (const rawLine of lines) {
    const line = rawLine.replace(/\r?\n$/, '')
    if (fence) {
      currentLines.push(rawLine)
      const closeMatch = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)
      if (closeMatch && closeMatch[1][0] === fence.char && closeMatch[1].length >= fence.len) {
        flush()
        fence = null
      }
      prevBlankOrStart = false
      inIndentedCode = false
      continue
    }

    const openMatch = /^[ ]{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    const isBacktickWithInnerTicks = openMatch && openMatch[1][0] === '`' && openMatch[2].includes('`')
    if (openMatch && !isBacktickWithInnerTicks) {
      flush()
      fence = { char: openMatch[1][0], len: openMatch[1].length }
      currentKind = 'code'
      currentLines.push(rawLine)
      prevBlankOrStart = false
      inIndentedCode = false
      continue
    }

    if (line.trim() === '') {
      if (currentKind !== 'prose') flush()
      currentKind = 'prose'
      currentLines.push(rawLine)
      prevBlankOrStart = true
      continue
    }

    // Per CommonMark: indented code blocks (>=4 spaces / tab, non-list) only start after start-of-doc,
    // a blank line, or inside an already active indented code block; never right after prose/list lines.
    const isIndentedLine = /^(?:\t| {4})(?!\s*(?:[-*+]|\d+[.)])\s)/.test(line)
    if (isIndentedLine && (inIndentedCode || prevBlankOrStart)) {
      if (currentKind !== 'code') flush()
      currentKind = 'code'
      currentLines.push(rawLine)
      inIndentedCode = true
      prevBlankOrStart = false
      continue
    }

    inIndentedCode = false
    prevBlankOrStart = false
    if (currentKind !== 'prose') flush()
    currentKind = 'prose'
    currentLines.push(rawLine)
  }
  flush()
  return blocks
}

/**
 * Return true if plain prose (outside fenced/indented code, inline code, and URLs)
 * already contains >= 30% CJK characters (`\u4e00-\u9fff`).
 */
export function isMostlyCjk(text) {
  if (typeof text !== 'string' || !text.trim()) return false
  const proseParts = splitMarkdownBlocks(text)
    .filter(b => b.kind === 'prose')
    .map(b => b.text)
    .join('\n')
  const stripped = proseParts
    .split(/\r?\n[ \t]*\r?\n/)
    .map(para => para.replace(/(`+)[\s\S]*?\1/g, ' '))
    .join('\n')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]{0,200}>/g, ' ')
  const alnumOrCjk = stripped.match(/[\u4e00-\u9fffA-Za-z0-9]/g) ?? []
  if (alnumOrCjk.length === 0) return false
  const cjk = stripped.match(CJK_RE) ?? []
  return cjk.length / alnumOrCjk.length >= 0.3
}

function isTranslatableSegment(text) {
  if (typeof text !== 'string') return false
  const trimmed = text.trim()
  if (!trimmed) return false
  if (PLACEHOLDER_RE.test(trimmed)) return false
  // Pure Markdown image/badge line without external prose
  if (/^(?:\[?!\[[^\]]*\]\([^)]+\)(?:\]\([^)]+\))?\s*)+$/.test(trimmed)) return false
  const { text: masked } = maskText(trimmed)
  if (hasUnmatchedBackticks(masked)) return false
  const withoutPathsAndTokens = masked
    .replace(PLACEHOLDER_GLOBAL_RE, ' ')
    .replace(/⟪M\d+⟫/g, ' ')
    .replace(/(?<![A-Za-z0-9_.-])(?:[A-Za-z0-9_.-]*\/)+[A-Za-z0-9_.-]+/g, ' ')
  return /[A-Za-z]{2,}/.test(withoutPathsAndTokens)
}

function splitMarkdownLinePrefix(line) {
  let idx = 0
  const bqMatch = /^([ ]{0,3}(?:>\s*)+)/.exec(line)
  if (bqMatch) idx += bqMatch[1].length
  const restAfterBq = line.slice(idx)
  const subMatch = /^(#{1,6}[ \t]+|[ ]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?|[ \t]+)/.exec(restAfterBq)
  if (subMatch) idx += subMatch[1].length
  const prefix = line.slice(0, idx)
  const bodyWithTrail = line.slice(idx)
  const trailMatch = /^([\s\S]*?)([ \t]*)$/.exec(bodyWithTrail)
  return {
    prefix,
    content: trailMatch ? trailMatch[1] : bodyWithTrail,
    suffix: trailMatch ? trailMatch[2] : ''
  }
}

function isNonTranslatableStructuralLine(line) {
  const trimmed = line.trim()
  if (!trimmed) return true
  if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) return true
  if (/^\|?(?:\s*:?-{3,}:?\s*\|)+\s*(?:\s*:?-{3,}:?\s*\|?)?$/.test(trimmed)) return true
  if (/^\[[^\]]+\]:\s*\S+/.test(trimmed)) return true
  if (/^(?:<\/?[a-zA-Z][^>]*>\s*)+$/.test(trimmed)) return true
  return false
}

/**
 * Mask multi-line inline code spans within each paragraph of a prose block (skipping HTML comments)
 * using internal sentinels `⟪M<n>⟫` so soft-wrapped code spans never break across line splits.
 */
function maskMultilineBackticksInProse(proseText) {
  const sentinels = new Map()
  let counter = 0
  let inComment = false
  const chunks = proseText.split(/(\r?\n[ \t]*\r?\n)/)
  const maskedText = chunks
    .map((chunk, idx) => {
      if (idx % 2 === 1) return chunk
      // Skip HTML comment regions inside paragraph
      const commentParts = chunk.split(/(<!--[\s\S]*?-->)/g)
      return commentParts
        .map(part => {
          if (part.startsWith('<!--') && part.endsWith('-->')) return part
          if (part.includes('<!--') && !part.includes('-->')) inComment = true
          if (inComment) {
            if (part.includes('-->')) inComment = false
            return part
          }
          return part.replace(/(`+)([\s\S]*?)\1/g, match => {
            if (!/\r?\n/.test(match)) return match
            counter += 1
            const token = `⟪M${counter}⟫`
            sentinels.set(token, match)
            return token
          })
        })
        .join('')
    })
    .join('')
  return { text: maskedText, sentinels }
}

function restoreMultilineSentinels(text, sentinels) {
  if (sentinels.size === 0) return text
  const seen = new Map()
  for (const tok of text.match(/⟪M\d+⟫/g) ?? []) {
    seen.set(tok, (seen.get(tok) ?? 0) + 1)
  }
  if (seen.size !== sentinels.size) return undefined
  for (const [tok, count] of seen) {
    if (count !== 1 || !sentinels.has(tok)) return undefined
  }
  let out = text
  for (const [tok, original] of sentinels) {
    out = out.split(tok).join(original)
  }
  if (MULTILINE_SENTINEL_RE.test(out)) return undefined
  return out
}

/**
 * Translate queued tasks `{ src, masked, placeholders }` with two-step placeholder mismatch recovery:
 * 1) Opposite provider fallback (`google` <-> `microsoft`, or `custom` retry)
 * 2) Retry without optional acronym masks (`MCP|LSP|...`) while keeping code/URL/var/link masks
 */
async function translateTasksWithFallback(tasks, opts = {}) {
  if (tasks.length === 0) return

  const uniqueMasked = [...new Set(tasks.map(t => t.masked))]
  const { resultMap, providerMap } = await translateUniqueMaskedStrings(uniqueMasked, opts)

  const failedByProvider = new Map()
  const stillFailed = []

  for (const task of tasks) {
    const rawTranslated = resultMap.get(task.masked)
    const restored = rawTranslated ? unmaskText(rawTranslated, task.placeholders) : undefined
    if (restored && restored.trim() && !PLACEHOLDER_RE.test(restored)) {
      task.translated = restored
      if (opts.stats) opts.stats.translatedSegments = (opts.stats.translatedSegments || 0) + 1
    } else {
      const usedProv = providerMap.get(task.masked) || 'microsoft'
      const fallbackProv = typeof opts.translator === 'function' ? 'fallback' : usedProv === 'google' ? 'microsoft' : 'google'
      if (!failedByProvider.has(fallbackProv)) failedByProvider.set(fallbackProv, [])
      failedByProvider.get(fallbackProv).push(task)
    }
  }

  // Step 1: retry failed masked strings via the alternate provider
  for (const [fallbackProv, group] of failedByProvider) {
    const retryUnique = [...new Set(group.map(t => t.masked))]
    const { resultMap: retryMap } = await translateUniqueMaskedStrings(retryUnique, {
      ...opts,
      forceProvider: fallbackProv
    })
    for (const task of group) {
      const rawRetry = retryMap.get(task.masked)
      const restored = rawRetry ? unmaskText(rawRetry, task.placeholders) : undefined
      if (restored && restored.trim() && !PLACEHOLDER_RE.test(restored)) {
        task.translated = restored
        if (opts.stats) opts.stats.translatedSegments = (opts.stats.translatedSegments || 0) + 1
      } else {
        stillFailed.push(task)
      }
    }
  }

  // Step 2: retry remaining failures without optional acronym masks (if acronym masks were used)
  if (stillFailed.length > 0) {
    const noAcronymTasks = []
    for (const task of stillFailed) {
      const noAcr = maskText(task.src, { includeAcronyms: false })
      if (noAcr.text !== task.masked) {
        noAcronymTasks.push({ task, noAcr })
      } else {
        task.translated = task.src
        if (opts.stats) opts.stats.rejectedSegments = (opts.stats.rejectedSegments || 0) + 1
      }
    }

    if (noAcronymTasks.length > 0) {
      const uniqueNoAcr = [...new Set(noAcronymTasks.map(x => x.noAcr.text))]
      const { resultMap: noAcrMap } = await translateUniqueMaskedStrings(uniqueNoAcr, {
        ...opts,
        forceProvider: typeof opts.translator === 'function' ? 'no-acronym' : ''
      })
      for (const { task, noAcr } of noAcronymTasks) {
        const raw = noAcrMap.get(noAcr.text)
        const restored = raw ? unmaskText(raw, noAcr.placeholders) : undefined
        if (restored && restored.trim() && !PLACEHOLDER_RE.test(restored)) {
          task.translated = restored
          if (opts.stats) opts.stats.translatedSegments = (opts.stats.translatedSegments || 0) + 1
        } else {
          task.translated = task.src
          if (opts.stats) opts.stats.rejectedSegments = (opts.stats.rejectedSegments || 0) + 1
        }
      }
    }
  }
}

/**
 * Slice a large Markdown document to at most `maxBytes` UTF-8 bytes on paragraph / code-fence
 * boundaries without ever splitting mid-word or leaving an unclosed code fence.
 */
export function sliceMarkdownToByteLimit(markdown, maxBytes = DEFAULT_README_TRANSLATE_MAX_BYTES) {
  if (typeof markdown !== 'string' || !markdown) return { text: '', truncated: false }
  if (Buffer.byteLength(markdown, 'utf8') <= maxBytes) {
    return { text: markdown, truncated: false }
  }

  const blocks = splitMarkdownBlocks(markdown)
  const units = []
  for (const block of blocks) {
    if (block.kind === 'code') {
      units.push({ kind: 'code', text: block.text })
    } else {
      const paras = block.text.split(/(\r?\n[ \t]*\r?\n)/)
      for (let i = 0; i < paras.length; i += 2) {
        const piece = paras[i] + (paras[i + 1] ?? '')
        if (piece) units.push({ kind: 'prose', text: piece })
      }
    }
  }

  let acc = ''
  for (const unit of units) {
    const candidate = acc + unit.text
    if (Buffer.byteLength(candidate, 'utf8') <= maxBytes) {
      acc = candidate
      continue
    }
    if (!acc) {
      const lines = splitLinesKeepEol(unit.text)
      for (const l of lines) {
        if (Buffer.byteLength(acc + l, 'utf8') <= maxBytes - 16) {
          acc += l
        } else {
          break
        }
      }
      if (unit.kind === 'code') {
        const firstLine = lines[0] ?? ''
        const fenceMatch = /^[ ]{0,3}(`{3,}|~{3,})/.exec(firstLine)
        if (fenceMatch) {
          acc = `${acc.trimEnd()}\n${fenceMatch[1]}\n`
        }
      }
    }
    break
  }

  return { text: acc.trimEnd(), truncated: true }
}

/**
 * Translate an array of plain/inline-markdown texts (e.g. component descriptions, sub-plugin descriptions)
 * to Simplified Chinese with masking, 1:1 placeholder validation, fallback retry, and SHA-256 caching.
 */
export async function translateTextsBatch(texts, opts = {}) {
  const input = Array.isArray(texts) ? texts : []
  const out = new Array(input.length)
  const pending = []

  for (let i = 0; i < input.length; i += 1) {
    const src = input[i]
    if (typeof src !== 'string' || !src.trim()) {
      out[i] = typeof src === 'string' ? src : ''
      continue
    }
    const hash = sha256Hex(src)
    const cached = getCacheValue(opts.cache, hash)
    if (typeof cached === 'string' && cached.trim() && !hasLeakedPlaceholder(cached)) {
      out[i] = cached
      if (opts.stats) opts.stats.cacheHits = (opts.stats.cacheHits || 0) + 1
      continue
    }
    if (isMostlyCjk(src) || !isTranslatableSegment(src)) {
      out[i] = src
      if (opts.stats) opts.stats.skipped = (opts.stats.skipped || 0) + 1
      continue
    }
    const { text: masked, placeholders } = maskText(src)
    out[i] = src
    pending.push({ idx: i, src, hash, masked, placeholders, translated: src })
  }

  if (pending.length === 0) return out

  await translateTasksWithFallback(pending, opts)

  for (const item of pending) {
    if (item.translated && item.translated.trim() && !hasLeakedPlaceholder(item.translated)) {
      out[item.idx] = item.translated
      if (item.translated !== item.src) {
        setCacheValue(opts.cache, item.hash, item.translated)
      }
    } else {
      out[item.idx] = item.src
    }
  }

  return out
}

/**
 * Translate Markdown to Simplified Chinese while preserving fenced/indented code blocks,
 * headings, lists, blockquotes, GFM tables (including `|` inside inline code), multi-line
 * backtick spans, URLs, shell vars (`$1`, `$ARGUMENTS`, `${VAR}`), flags, and acronyms.
 */
export async function translateMarkdownToZh(markdown, opts = {}) {
  if (typeof markdown !== 'string' || !markdown.trim()) {
    return typeof markdown === 'string' ? markdown : ''
  }

  const hash = sha256Hex(markdown)
  const cached = getCacheValue(opts.cache, hash)
  if (typeof cached === 'string' && cached.trim() && !hasLeakedPlaceholder(cached)) {
    if (opts.stats) opts.stats.cacheHits = (opts.stats.cacheHits || 0) + 1
    return cached
  }

  if (isMostlyCjk(markdown)) {
    if (opts.stats) opts.stats.skippedCjk = (opts.stats.skippedCjk || 0) + 1
    return markdown
  }

  const blocks = splitMarkdownBlocks(markdown)
  const tasks = []

  const outputBlocks = blocks.map(block => {
    if (block.kind === 'code') {
      return { kind: 'code', text: block.text }
    }

    const { text: proseMasked, sentinels } = maskMultilineBackticksInProse(block.text)
    const rawLines = splitLinesKeepEol(proseMasked)
    let inHtmlComment = false
    const lineEntries = rawLines.map(rawLine => {
      const eolMatch = /(\r?\n)$/.exec(rawLine)
      const eol = eolMatch ? eolMatch[1] : ''
      const line = eol ? rawLine.slice(0, -eol.length) : rawLine

      if (inHtmlComment) {
        if (line.includes('-->')) inHtmlComment = false
        return { kind: 'verbatim', raw: rawLine }
      }
      if (line.trimStart().startsWith('<!--')) {
        if (!line.includes('-->')) inHtmlComment = true
        return { kind: 'verbatim', raw: rawLine }
      }
      if (isNonTranslatableStructuralLine(line)) {
        return { kind: 'verbatim', raw: rawLine }
      }

      // GFM table data row: `| col1 | col2 |` (backtick-aware pipe splitting)
      const tableMatch = /^(\s*\|)([\s\S]*)(\|\s*)$/.exec(line)
      if (tableMatch && !line.trimStart().startsWith('```')) {
        const cells = splitTableRow(tableMatch[2])
        const cellEntries = cells.map(cell => {
          const cellMatch = /^(\s*)([\s\S]*?)(\s*)$/.exec(cell)
          const lead = cellMatch ? cellMatch[1] : ''
          const inner = cellMatch ? cellMatch[2] : cell
          const trail = cellMatch ? cellMatch[3] : ''
          if (!isTranslatableSegment(inner) || isMostlyCjk(inner)) {
            return { lead, inner, trail, task: null }
          }
          const { text: masked, placeholders } = maskText(inner)
          const task = { src: inner, masked, placeholders, translated: inner }
          tasks.push(task)
          return { lead, inner, trail, task }
        })
        return {
          kind: 'table',
          leadPipe: tableMatch[1],
          trailPipe: tableMatch[3],
          eol,
          cells: cellEntries
        }
      }

      // Regular prose / heading / list / blockquote / indented-continuation line
      const { prefix, content, suffix } = splitMarkdownLinePrefix(line)
      if (!isTranslatableSegment(content) || isMostlyCjk(content)) {
        return { kind: 'verbatim', raw: rawLine }
      }
      const { text: masked, placeholders } = maskText(content)
      if (hasUnmatchedBackticks(masked)) {
        return { kind: 'verbatim', raw: rawLine }
      }
      const task = { src: content, masked, placeholders, translated: content }
      tasks.push(task)
      return { kind: 'line', prefix, suffix, eol, task }
    })

    return { kind: 'prose', originalText: block.text, sentinels, lineEntries }
  })

  await translateTasksWithFallback(tasks, opts)

  const rebuilt = outputBlocks
    .map(block => {
      if (block.kind === 'code') return block.text
      const joined = block.lineEntries
        .map(entry => {
          if (entry.kind === 'verbatim') return entry.raw
          if (entry.kind === 'table') {
            const joinedCells = entry.cells.map(c => `${c.lead}${c.task ? c.task.translated : c.inner}${c.trail}`).join('|')
            return `${entry.leadPipe}${joinedCells}${entry.trailPipe}${entry.eol}`
          }
          return `${entry.prefix}${entry.task.translated}${entry.suffix}${entry.eol}`
        })
        .join('')
      const restored = restoreMultilineSentinels(joined, block.sentinels)
      return restored !== undefined ? restored : block.originalText
    })
    .join('')

  if (hasLeakedPlaceholder(rebuilt)) {
    if (opts.stats) opts.stats.rejectedDocuments = (opts.stats.rejectedDocuments || 0) + 1
    return markdown
  }

  setCacheValue(opts.cache, hash, rebuilt)
  return rebuilt
}

export async function translateFirstPartyPlugins({ outPath = FIRST_PARTY_TRANSLATIONS_PATH, translator, concurrency = DEFAULT_CONCURRENCY } = {}) {
  const existingItems = {}
  if (existsSync(outPath)) {
    try {
      const parsed = JSON.parse(readFileSync(outPath, 'utf8'))
      if (parsed?.items && typeof parsed.items === 'object' && !Array.isArray(parsed.items)) {
        Object.assign(existingItems, parsed.items)
      }
    } catch {
      // ignore corrupt cache file
    }
  }

  const cache = { ...existingItems }
  const segmentCache = new Map()
  const stats = {}
  const activeHashes = new Set()
  const descriptions = []

  const plugins = FIRST_PARTY_PLUGIN_IDS.map(id => ({ id, scanned: scanFirstPartyPlugin(id) }))

  for (const { scanned } of plugins) {
    if (scanned.readmeMarkdown) {
      activeHashes.add(sha256Hex(scanned.readmeMarkdown))
    }
    for (const items of Object.values(scanned.components ?? {})) {
      for (const item of items) {
        if (item?.description) {
          descriptions.push(item.description)
          activeHashes.add(sha256Hex(item.description))
        }
        if (item?.bodyMarkdown) {
          activeHashes.add(sha256Hex(item.bodyMarkdown))
        }
      }
    }
  }

  await translateTextsBatch([...new Set(descriptions)], { cache, segmentCache, translator, concurrency, stats })

  for (const { id, scanned } of plugins) {
    if (scanned.readmeMarkdown) {
      await translateMarkdownToZh(scanned.readmeMarkdown, { cache, segmentCache, translator, concurrency, stats })
    }
    const bodyList = []
    for (const items of Object.values(scanned.components ?? {})) {
      for (const item of items) {
        if (item?.bodyMarkdown) bodyList.push(item.bodyMarkdown)
      }
    }
    const uniqueBodies = [...new Set(bodyList)]
    for (const body of uniqueBodies) {
      await translateMarkdownToZh(body, { cache, segmentCache, translator, concurrency, stats })
    }
    console.log(`  [first-party] ${id}: processed ${uniqueBodies.length} unique bodyMarkdown doc(s)`)
  }

  const activeItems = {}
  for (const hash of [...activeHashes].sort()) {
    const val = cache[hash]
    if (typeof val === 'string' && val.trim() && !hasLeakedPlaceholder(val)) {
      activeItems[hash] = val
    }
  }

  const payload = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    items: activeItems
  }
  const jsonText = `${JSON.stringify(payload, null, 2)}\n`
  writeFileSync(outPath, jsonText, 'utf8')
  const bytes = Buffer.byteLength(jsonText, 'utf8')
  console.log(`Wrote ${outPath} (${Object.keys(activeItems).length} entries, ${bytes} bytes) | stats=${JSON.stringify(stats)}`)
  return { outPath, count: Object.keys(activeItems).length, bytes, stats }
}

export async function runSelfTest() {
  let networkCalls = 0
  const mockTranslator = async (batch, meta = {}) => {
    networkCalls += 1
    return batch.map(text => {
      if (text.includes('CORRUPT_DROP')) {
        return text.replace(/⟦L\d+⟧/g, '') + ' 已损坏'
      }
      if (text.includes('CORRUPT_INVENT')) {
        return `${text} ⟦L99⟧ 编造`
      }
      if (text.includes('FALLBACK_PROVIDER_RECOVER')) {
        if (meta.provider === 'fallback') {
          return text.replace('Pass', '传递').replace('FALLBACK_PROVIDER_RECOVER', '备选通道恢复')
        }
        return text.replace(/⟦L\d+⟧/g, '') + ' 主通道丢位'
      }
      if (text.includes('ACRONYM_RETRY_RECOVER')) {
        if (meta.provider === 'no-acronym') {
          return text.replace('Use', '使用').replace('ACRONYM_RETRY_RECOVER', '去缩写重试恢复')
        }
        return text.replace(/⟦L\d+⟧/g, '') + ' 缩写丢位'
      }
      return text
        .replace(/^Use (.*) with (.*) and (.*) on (.*) via (.*) \((.*) and (.*)\)\.$/, '使用 $1 配合 $2 和 $3 在 $4 通过 $5 ($6 和 $7)。')
        .replace('Install the plugin via ⟦L1⟧', '通过 ⟦L1⟧ 安装插件')
        .replace('with additional details here', '包含更多详细信息')
        .replace('Heading Title', '标题名称')
        .replace('First bullet item with', '第一条列表项包含')
        .replace('Quoted warning about', '引用警告关于')
        .replace('How it works', '运作方式')
        .replace('Tool', '工具')
        .replace('Purpose', '用途')
        .replace('Runs local checks', '运行本地检查')
        .replace('Allow writing files', '允许写入文件')
        .replace('Pass', '传递')
        .replace('to', '给')
        .replace('and', '和')
        .replace('in the terminal.', '在终端中。')
        .replace('Cached English sentence.', '缓存英文句子。')
        .replace('Run', '运行')
    })
  }

  // 1. Fenced code blocks (``` and ```` and ~~~) & CommonMark indented code remain byte-identical
  const codeSample = [
    '# Heading Title',
    '',
    'Install the plugin via CLI',
    '',
    '```ts',
    'const mcp = "Install the plugin via CLI"',
    'export function run() { return 42 }',
    '```',
    '',
    '````markdown',
    '```bash',
    'echo "nested fence untouched"',
    '```',
    '````',
    '',
    '~~~yaml',
    'key: value',
    '~~~',
    '',
    '    const indentedCode = "untouched"'
  ].join('\n')
  const outCode = await translateMarkdownToZh(codeSample, { translator: mockTranslator })

  // 2. Inline code, URLs, flags, env vars, <...> & acronyms preserved 1:1
  const techLine = 'Use `npm test` with --dry-run and ${GITHUB_TOKEN} on GitHub via MCP (<https://example.com/a> and https://docs.example.com/b).'
  const outTech = await translateMarkdownToZh(techLine, { translator: mockTranslator })

  // 3. Corrupted placeholder answer falls back cleanly with zero ⟦...⟧ leak; provider/acronym fallback recovers
  const corruptMd = [
    'Use `safe` with CORRUPT_DROP here.',
    'Use `safe` with CORRUPT_INVENT here.',
    'Pass `x` FALLBACK_PROVIDER_RECOVER',
    'Use MCP ACRONYM_RETRY_RECOVER',
    'Install the plugin via CLI'
  ].join('\n')
  const outCorrupt = await translateMarkdownToZh(corruptMd, { translator: mockTranslator })

  // 4. Headings, lists, 4-space indented list continuation, blockquotes & GFM tables (incl. `Write|Edit`)
  const structMd = [
    '## Heading Title',
    '',
    '- Install the plugin via CLI',
    '    with additional details here',
    '1. First bullet item with `item`',
    '> Quoted warning about `API`',
    '- [How it works](#how-it-works)',
    '',
    '| Tool | Purpose |',
    '| --- | :---: |',
    '| `dsh` | Runs local checks |',
    '| `Write|Edit` | Allow writing files |'
  ].join('\n')
  const outStruct = await translateMarkdownToZh(structMd, { translator: mockTranslator })

  // 5. Already CJK text skipped cleanly without calling translator
  const callsBeforeCjk = networkCalls
  const cjkMd = '# 中文文档\n\n这是一个已经用中文编写的说明文档，包含 `CLI` 和 MCP 配置示例。'
  const outCjk = await translateMarkdownToZh(cjkMd, { translator: mockTranslator })
  const cjkCallsDelta = networkCalls - callsBeforeCjk

  // 6. SHA-256 cache hit skips network completely
  const cache = {}
  const cacheTarget = 'Cached English sentence.'
  const callsBeforeMiss = networkCalls
  const firstRun = await translateMarkdownToZh(cacheTarget, { translator: mockTranslator, cache })
  const callsAfterMiss = networkCalls - callsBeforeMiss
  const callsBeforeHit = networkCalls
  const secondRun = await translateMarkdownToZh(cacheTarget, { translator: mockTranslator, cache })
  const callsAfterHit = networkCalls - callsBeforeHit

  // 7. Slicing > 24 KiB README preserves fence boundaries
  const bigFence = `\`\`\`js\n${'const x = 1;\n'.repeat(100)}\`\`\`\n`
  const bigMd = `# Title\n\n${'Paragraph line for testing chunk boundary.\n\n'.repeat(30)}${bigFence}${'Tail paragraph.\n\n'.repeat(30)}`
  const sliced = sliceMarkdownToByteLimit(bigMd, 1500)

  // 8. translateTextsBatch masks technical spans & uses cache
  const batchBefore = networkCalls
  const batchRes = await translateTextsBatch(['Install the plugin via CLI', 'Install the plugin via CLI'], { translator: mockTranslator, cache })
  const batchAfter = networkCalls - batchBefore

  // 9. [P0] Positional & bare shell variables ($1, $2, $3, $ARGUMENTS, $DSH_HOME, ${CLAUDE_PLUGIN_ROOT}) never become 美元
  const shellVarsMd = 'Pass $1, $2, and $3 to $ARGUMENTS with $DSH_HOME and ${CLAUDE_PLUGIN_ROOT}.'
  const outVars = await translateMarkdownToZh(shellVarsMd, { translator: mockTranslator })

  // 10. [P1] Multi-line inline backticks (`tmux -L\nname`) remain intact across line wraps
  const multiBacktickMd = 'Run `tmux -L\nname` in the terminal.'
  const outMultiTick = await translateMarkdownToZh(multiBacktickMd, { translator: mockTranslator })

  // 11. [P1] Secret redaction & CR/LF header rejection
  const redacted = redactSecrets('Authorization: Bearer tb_0123456789abcdef0123 x-goog-api-key: AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520')
  let crlfRejected = false
  try {
    buildCurlHeaderConfig({ 'x-bad': 'val\r\nInjected: yes' })
  } catch {
    crlfRejected = true
  }

  const checks = [
    outCode.includes('# 标题名称') &&
      outCode.includes('通过 CLI 安装插件') &&
      outCode.includes('```ts\nconst mcp = "Install the plugin via CLI"\nexport function run() { return 42 }\n```') &&
      outCode.includes('````markdown\n```bash\necho "nested fence untouched"\n```\n````') &&
      outCode.includes('~~~yaml\nkey: value\n~~~') &&
      outCode.includes('    const indentedCode = "untouched"'),
    outTech.includes('使用 `npm test` 配合 --dry-run 和 ${GITHUB_TOKEN} 在 GitHub 通过 MCP (<https://example.com/a> 和 https://docs.example.com/b)。') &&
      !hasLeakedPlaceholder(outTech),
    outCorrupt.includes('Use `safe` with CORRUPT_DROP here.') &&
      outCorrupt.includes('Use `safe` with CORRUPT_INVENT here.') &&
      outCorrupt.includes('传递 `x` 备选通道恢复') &&
      outCorrupt.includes('使用 MCP 去缩写重试恢复') &&
      outCorrupt.includes('通过 CLI 安装插件') &&
      !hasLeakedPlaceholder(outCorrupt),
    outStruct.includes('## 标题名称') &&
      outStruct.includes('- 通过 CLI 安装插件\n    包含更多详细信息') &&
      outStruct.includes('1. 第一条列表项包含 `item`') &&
      outStruct.includes('> 引用警告关于 `API`') &&
      outStruct.includes('- [运作方式](#how-it-works)') &&
      outStruct.includes('| 工具 | 用途 |') &&
      outStruct.includes('| --- | :---: |') &&
      outStruct.includes('| `dsh` | 运行本地检查 |') &&
      outStruct.includes('| `Write|Edit` | 允许写入文件 |'),
    outCjk === cjkMd && cjkCallsDelta === 0,
    firstRun === '缓存英文句子。' && secondRun === '缓存英文句子。' && callsAfterMiss === 1 && callsAfterHit === 0 && cache[sha256Hex(cacheTarget)] === '缓存英文句子。',
    sliced.truncated === true && Buffer.byteLength(sliced.text, 'utf8') <= 1500 && !sliced.text.includes('```js\nconst'),
    batchRes.length === 2 && batchRes[0] === '通过 CLI 安装插件' && batchRes[1] === '通过 CLI 安装插件' && batchAfter === 1,
    outVars.includes('$1') &&
      outVars.includes('$2') &&
      outVars.includes('$3') &&
      outVars.includes('$ARGUMENTS') &&
      outVars.includes('$DSH_HOME') &&
      outVars.includes('${CLAUDE_PLUGIN_ROOT}') &&
      !outVars.includes('美元'),
    outMultiTick.includes('`tmux -L\nname`') && outMultiTick.includes('运行 `tmux -L\nname` 在终端中。') && !hasLeakedPlaceholder(outMultiTick),
    !redacted.includes('tb_0123456789abcdef0123') && !redacted.includes('AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520') && crlfRejected
  ]

  if (!checks.every(Boolean)) {
    console.error('translate-docs.mjs self-test failed:', checks)
    process.exit(1)
  }
  console.log(`translate-docs.mjs self-test: ok (${checks.length} assertions, mock calls=${networkCalls})`)
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--self-test')) {
    await runSelfTest()
    return
  }
  if (argv.includes('--first-party')) {
    await translateFirstPartyPlugins()
    return
  }
  console.error('Usage: node apps/online-market/translate-docs.mjs [--self-test] [--first-party]')
  process.exit(2)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (err) {
    console.error('translate-docs failed:', redactSecrets(err?.message ?? err))
    process.exit(1)
  }
}
