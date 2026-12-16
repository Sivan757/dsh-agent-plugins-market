/**
 * Host-side fetcher & srcdoc adapter for the official ToolBay Online Market.
 *
 * When DSH Desktop runs from `file://`, third-party sites serving
 * `Content-Security-Policy: frame-ancestors *` are blocked from direct
 * `<iframe src>` embedding by Chromium (`frame-ancestors *` excludes `file:`
 * under CSP3). Fetching the self-contained HTML through the host process and
 * loading it via `<iframe srcDoc>` (plus best-effort live KV catalog splice)
 * bypasses the `file://` scheme restriction while honoring `HTTPS_PROXY` env vars
 * and works identically over Electron IPC `fetch` and browser HTTP.
 *
 * @module platform/online-market-fetch
 */
import * as http from 'node:http'
import * as https from 'node:https'
import * as tls from 'node:tls'
import { URL } from 'node:url'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'

/** Fixed ToolBay origin (pinned — never accept arbitrary URLs to prevent SSRF). */
export const ONLINE_MARKET_ORIGIN = 'https://agent-plugins-market.app.toolbay.kapukapu.cn'

export type OnlineMarketLang = 'zh' | 'en' | 'ja'

const CACHE_TTL_MS = 5 * 60 * 1000
const HTML_TIMEOUT_MS = 15_000
const KV_TIMEOUT_MS = 5_000
const MAX_HTML_BYTES = 4 * 1024 * 1024
const MAX_KV_BYTES = 2 * 1024 * 1024

interface CacheEntry {
  html: string
  expiresAt: number
}

const cache = new Map<OnlineMarketLang, CacheEntry>()
const inflight = new Map<OnlineMarketLang, Promise<string>>()

/** Normalize requested query language parameter cleanly. */
export function normalizeOnlineMarketLang(raw: string | null | undefined): OnlineMarketLang {
  if (raw === 'en') return 'en'
  if (raw === 'ja') return 'ja'
  return 'zh'
}

/**
 * Transform ToolBay-served standalone HTML for safe `<iframe srcDoc>` execution:
 * - Drops ToolBay's `/_sdk/...` tags (they cannot resolve relative to `about:srcdoc`).
 * - Splices live ToolBay KV catalog JSON when available (escaping `</script`).
 * - Rewrites `window.location.search` so `isEmbedDsh` & `forcedLang` activate inside `about:srcdoc`.
 */
export function prepareEmbeddedOnlineMarketHtml(rawHtml: string, lang: OnlineMarketLang, liveCatalogJson?: string): string {
  let html = rawHtml.replace(/<script\b[^>]*\bsrc\s*=\s*["']\/_sdk\/[^"']*["'][^>]*>\s*<\/script>/gi, '').replace(/<link\b[^>]*\bhref\s*=\s*["']\/_sdk\/[^"']*["'][^>]*>/gi, '')

  const dataTagRe = /(<script\b[^>]*\bid\s*=\s*["']catalog-data["'][^>]*>)([\s\S]*?)(<\/script>)/i
  if (liveCatalogJson !== undefined && liveCatalogJson.trim() !== '') {
    try {
      const parsed = JSON.parse(liveCatalogJson) as unknown
      if (typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { entries?: unknown }).entries)) {
        const safeJson = JSON.stringify(parsed).replace(/</g, '\\u003c')
        html = html.replace(dataTagRe, (_match, open: string, _body: string, close: string) => `${open}\n${safeJson}\n${close}`)
      }
    } catch {
      // Keep bundled catalog JSON if live KV response is malformed.
    }
  }

  const embedQuery = JSON.stringify(`?embed=dsh&lang=${lang}`)
  const dataMatch = dataTagRe.exec(html)
  if (dataMatch === null) {
    return html.replace(/\bwindow\.location\.search\b/g, () => embedQuery)
  }
  const before = html.slice(0, dataMatch.index).replace(/\bwindow\.location\.search\b/g, () => embedQuery)
  const dataBlock = dataMatch[0]
  const after = html.slice(dataMatch.index + dataBlock.length).replace(/\bwindow\.location\.search\b/g, () => embedQuery)
  return before + dataBlock + after
}

function resolveHttpProxy(target: URL): URL | undefined {
  const noProxy = (process.env['NO_PROXY'] ?? process.env['no_proxy'] ?? '')
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
  const hostname = target.hostname.toLowerCase()
  for (const rule of noProxy) {
    if (rule === '*') return undefined
    const clean = rule.startsWith('.') ? rule.slice(1) : rule
    if (hostname === clean || hostname.endsWith('.' + clean)) return undefined
  }
  const raw =
    target.protocol === 'https:'
      ? (process.env['HTTPS_PROXY'] ?? process.env['https_proxy'] ?? process.env['HTTP_PROXY'] ?? process.env['http_proxy'])
      : (process.env['HTTP_PROXY'] ?? process.env['http_proxy'])
  if (raw === undefined || raw.trim() === '') return undefined
  try {
    const parsed = new URL(raw.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : undefined
  } catch {
    return undefined
  }
}

function readCompressedBody(response: http.IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const encoding = String(response.headers['content-encoding'] ?? '').toLowerCase()
    const stream =
      encoding === 'gzip'
        ? response.pipe(createGunzip())
        : encoding === 'deflate'
          ? response.pipe(createInflate())
          : encoding === 'br'
            ? response.pipe(createBrotliDecompress())
            : response
    const chunks: Buffer[] = []
    let bytes = 0
    stream.on('data', (chunk: Buffer) => {
      bytes += chunk.length
      if (bytes > maxBytes) {
        stream.destroy()
        response.destroy()
        reject(new Error(`online market response exceeded ${maxBytes} bytes`))
        return
      }
      chunks.push(chunk)
    })
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    stream.on('error', reject)
    response.on('error', reject)
  })
}

async function fetchViaHttpProxy(target: URL, proxy: URL, timeoutMs: number, maxBytes: number): Promise<{ status: number; body: string }> {
  return await new Promise((resolve, reject) => {
    const targetPort = target.port === '' ? 443 : Number(target.port)
    const proxyPort = proxy.port === '' ? (proxy.protocol === 'https:' ? 443 : 80) : Number(proxy.port)
    let settled = false
    const done = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
    }
    const timer = setTimeout(() => {
      connectReq.destroy()
      done(() => reject(new Error(`proxy tunnel timed out after ${timeoutMs}ms`)))
    }, timeoutMs)

    const authHeader =
      proxy.username !== '' || proxy.password !== ''
        ? { 'proxy-authorization': `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}` }
        : {}

    const connectReq = http.request({
      host: proxy.hostname,
      port: proxyPort,
      method: 'CONNECT',
      path: `${target.hostname}:${targetPort}`,
      headers: { host: `${target.hostname}:${targetPort}`, ...authHeader }
    })

    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy()
        done(() => reject(new Error(`proxy CONNECT failed with status ${res.statusCode ?? 'unknown'}`)))
        return
      }
      const tlsSocket = tls.connect({ socket, servername: target.hostname })
      const req = https.request(
        {
          host: target.hostname,
          port: targetPort,
          path: target.pathname + target.search,
          method: 'GET',
          agent: false,
          createConnection: () => tlsSocket,
          headers: {
            'accept-encoding': 'gzip, deflate, br',
            accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
            'user-agent': 'dsh-agent-plugins-market'
          }
        },
        response => {
          void readCompressedBody(response, maxBytes).then(
            body => done(() => resolve({ status: response.statusCode ?? 0, body })),
            (error: unknown) => done(() => reject(error instanceof Error ? error : new Error(String(error))))
          )
        }
      )
      req.on('error', error => {
        tlsSocket.destroy()
        done(() => reject(error))
      })
      req.end()
    })

    connectReq.on('error', error => done(() => reject(error)))
    connectReq.end()
  })
}

async function fetchOriginText(pathWithQuery: string, timeoutMs: number, maxBytes: number): Promise<string> {
  const target = new URL(pathWithQuery, ONLINE_MARKET_ORIGIN)
  if (target.origin !== ONLINE_MARKET_ORIGIN) {
    throw new Error('refused non-origin online market URL')
  }
  const proxy = resolveHttpProxy(target)
  if (proxy !== undefined) {
    const result = await fetchViaHttpProxy(target, proxy, timeoutMs, maxBytes)
    if (result.status < 200 || result.status >= 300) {
      throw new Error(`HTTP ${result.status}`)
    }
    return result.body
  }
  const response = await fetch(target.href, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { accept: 'text/html,application/json;q=0.9,*/*;q=0.8' }
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  const body = await response.text()
  if (Buffer.byteLength(body, 'utf8') > maxBytes) {
    throw new Error(`online market response exceeded ${maxBytes} bytes`)
  }
  return body
}

/**
 * Fetch and adapt the ToolBay online market page for `srcDoc` embedding.
 * Uses a 5-minute per-language cache unless `forceRefresh` is requested.
 */
export async function fetchOnlineMarketHtml(lang: OnlineMarketLang, forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const cached = cache.get(lang)
    if (cached !== undefined && cached.expiresAt > Date.now()) return cached.html
    const running = inflight.get(lang)
    if (running !== undefined) return running
  }

  const work = (async () => {
    const [rawHtml, liveCatalog] = await Promise.all([
      fetchOriginText(`/?embed=dsh&lang=${lang}`, HTML_TIMEOUT_MS, MAX_HTML_BYTES),
      fetchOriginText('/_data/agent-plugins-market/kv/catalog', KV_TIMEOUT_MS, MAX_KV_BYTES).catch(() => undefined)
    ])
    const html = prepareEmbeddedOnlineMarketHtml(rawHtml, lang, liveCatalog)
    cache.set(lang, { html, expiresAt: Date.now() + CACHE_TTL_MS })
    return html
  })()

  inflight.set(lang, work)
  try {
    return await work
  } finally {
    if (inflight.get(lang) === work) inflight.delete(lang)
  }
}
