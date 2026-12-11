#!/usr/bin/env node
/**
 * Verification script for apps/online-market/dist/.
 *
 * Checks:
 *   1. dist/index.html exists, is < 2 MiB, contains zero external script/stylesheet URLs,
 *      contains no manual /_sdk/toolbay.js tag, parses embedded catalog JSON, and parses
 *      all inline JS cleanly via node:vm.Script.
 *   2. dist/catalog.json has >= 30 entries, valid HTTPS URLs, non-empty bilingual fields,
 *      zero banned terminology ("套件" / /\bsuite\b/i), and live first-party plugins
 *      (plugin-dev, toolkit, engineering) with real component counts matching plugins/.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const APP_DIR = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(APP_DIR, '..', '..')
const PLUGINS_DIR = join(REPO_ROOT, 'plugins')
const DIST_DIR = join(APP_DIR, 'dist')
const HTML_PATH = join(DIST_DIR, 'index.html')
const CATALOG_PATH = join(DIST_DIR, 'catalog.json')

const MAX_HTML_BYTES = 2 * 1024 * 1024
const BANNED_ZH_RE = /套件/
const BANNED_EN_RE = /\bsuite\b/i

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`Verification failed: ${msg}`)
  }
}

function countDiskFirstParty(id) {
  const root = join(PLUGINS_DIR, id)
  const skillsDir = join(root, 'skills')
  const cmdsDir = join(root, 'com.deepseek.harness', 'commands')
  const agentsDir = join(root, 'com.deepseek.harness', 'agents')

  const skills = existsSync(skillsDir) ? readdirSync(skillsDir, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(skillsDir, d.name, 'SKILL.md'))).length : 0
  const commands = existsSync(cmdsDir) ? readdirSync(cmdsDir, { withFileTypes: true }).filter(d => d.isFile() && d.name.endsWith('.md')).length : 0
  const agents = existsSync(agentsDir) ? readdirSync(agentsDir, { withFileTypes: true }).filter(d => d.isFile() && d.name.endsWith('.md')).length : 0
  return { skills, commands, agents }
}

function verifyHtml() {
  assert(existsSync(HTML_PATH), `Missing ${HTML_PATH}`)
  const size = statSync(HTML_PATH).size
  assert(size > 0 && size < MAX_HTML_BYTES, `dist/index.html size ${size} must be between 1 and ${MAX_HTML_BYTES} bytes`)

  const html = readFileSync(HTML_PATH, 'utf8')
  assert(!/<script[^>]+src\s*=/i.test(html), 'dist/index.html must not include any external <script src=...>')
  assert(!/<link[^>]+rel\s*=\s*["']?stylesheet["']?[^>]+href\s*=/i.test(html), 'dist/index.html must not include any external stylesheet <link>')
  assert(!html.includes('/_sdk/toolbay.js'), 'dist/index.html must not manually include /_sdk/toolbay.js')
  assert(!/(?:unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)/i.test(html), 'dist/index.html must not reference external CDN domains')
  assert(html.includes('dsh://agent-plugins/import'), 'dist/index.html must include dsh://agent-plugins/import schema links')
  assert(html.includes('#/agent-plugins/import'), 'dist/index.html must include #/agent-plugins/import deep links')
  assert(!html.includes('href="dsh://'), 'dist/index.html must not rely on unrouted dsh:// anchor links')
  assert(html.includes('inspectArchiveFile'), 'dist/index.html must include browser ZIP/archive inspector')
  assert(html.includes('dsh-market:import'), 'dist/index.html must include DSH embed postMessage bridge')
  assert(html.includes('<svg'), 'dist/index.html must include inline SVG icon system')
  assert(html.includes("table('submissions')"), 'dist/index.html must integrate ToolBay submissions table')
  assert(html.includes('loadLiveCatalogFromKv') && html.includes("kv.get('catalog')"), 'dist/index.html must hydrate catalog from ToolBay read-only KV')
  assert(html.includes('blobs.list') && html.includes('proxy.githubRepo'), 'dist/index.html must wire ToolBay v0.6.0 blobs and GitHub proxy')
  assert(/<h1[^>]*>/.test(html) && html.includes('name="description"'), 'dist/index.html must include semantic <h1> and meta description for ToolBay SEO')
  assert(html.includes('ja: {') || html.includes('ja:{'), 'dist/index.html must include Japanese (ja) UI locale')

  assert(!BANNED_ZH_RE.test(html), 'dist/index.html contains banned Chinese term "套件"')
  assert(!BANNED_EN_RE.test(html), 'dist/index.html contains banned English term "suite"')

  const dataMatch = html.match(/<script\s+id=["']catalog-data["'][^>]*>([\s\S]*?)<\/script>/i)
  assert(Boolean(dataMatch), 'dist/index.html is missing <script id="catalog-data">')
  const embeddedCatalog = JSON.parse(dataMatch[1].trim())
  assert(Array.isArray(embeddedCatalog.entries) && embeddedCatalog.entries.length >= 30, 'Embedded catalog JSON must have >= 30 entries')

  let jsCount = 0
  for (const m of html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[0].slice(0, m[0].indexOf('>'))
    if (/type\s*=\s*["']application\/json["']/i.test(attrs)) continue
    const code = m[1]
    new vm.Script(code, { filename: 'dist/index.html#inline-script' })
    jsCount += 1
  }
  assert(jsCount >= 1, 'dist/index.html must contain at least one inline JS script')
  return { htmlBytes: size, inlineScripts: jsCount }
}

function verifyCatalog() {
  assert(existsSync(CATALOG_PATH), `Missing ${CATALOG_PATH}`)
  const raw = readFileSync(CATALOG_PATH, 'utf8')
  const size = Buffer.byteLength(raw, 'utf8')

  assert(!BANNED_ZH_RE.test(raw), 'dist/catalog.json contains banned Chinese term "套件"')
  assert(!BANNED_EN_RE.test(raw), 'dist/catalog.json contains banned English term "suite"')

  const catalog = JSON.parse(raw)
  assert(Array.isArray(catalog.entries), 'dist/catalog.json entries must be an array')
  assert(catalog.entries.length >= 30, `Expected >= 30 entries, got ${catalog.entries.length}`)

  const ids = new Set()
  for (const entry of catalog.entries) {
    assert(typeof entry.id === 'string' && entry.id.trim() !== '', 'Entry missing non-empty id')
    assert(!ids.has(entry.id), `Duplicate entry id: ${entry.id}`)
    ids.add(entry.id)

    assert(typeof entry.name === 'string' && entry.name.trim() !== '', `${entry.id}: missing name`)
    assert(typeof entry.author === 'string' && entry.author.trim() !== '', `${entry.id}: missing author`)
    assert(typeof entry.dialect === 'string' && entry.dialect.trim() !== '', `${entry.id}: missing dialect`)

    for (const urlField of ['repoUrl', 'sourceUrl']) {
      const val = entry[urlField]
      assert(typeof val === 'string' && /^https:\/\/[^\s]+$/.test(val), `${entry.id}: invalid ${urlField}: ${val}`)
      new URL(val)
    }

    assert(typeof entry.summary?.zh === 'string' && entry.summary.zh.trim() !== '', `${entry.id}: empty summary.zh`)
    assert(typeof entry.summary?.en === 'string' && entry.summary.en.trim() !== '', `${entry.id}: empty summary.en`)
    assert(typeof entry.description?.zh === 'string' && entry.description.zh.trim() !== '', `${entry.id}: empty description.zh`)
    assert(typeof entry.description?.en === 'string' && entry.description.en.trim() !== '', `${entry.id}: empty description.en`)

    if (entry.sha256 !== undefined) {
      assert(typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(entry.sha256), `${entry.id}: invalid sha256 digest`)
    }
    if (entry.versions !== undefined) {
      assert(Array.isArray(entry.versions), `${entry.id}: versions must be an array`)
      for (const rel of entry.versions) {
        assert(typeof rel.version === 'string' && rel.version.trim() !== '', `${entry.id}: release missing version`)
        assert(typeof rel.archiveUrl === 'string' && /^https:\/\/[^\s]+$/.test(rel.archiveUrl), `${entry.id}: release invalid archiveUrl`)
        if (rel.sha256 !== undefined) {
          assert(typeof rel.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(rel.sha256), `${entry.id}@${rel.version}: invalid release sha256`)
        }
      }
    }
  }

  for (const fpId of ['plugin-dev', 'toolkit', 'engineering']) {
    const entry = catalog.entries.find(e => e.id === fpId)
    assert(Boolean(entry), `Missing first-party plugin: ${fpId}`)
    assert(entry.firstParty === true, `${fpId} must have firstParty: true`)
    const disk = countDiskFirstParty(fpId)
    assert(entry.capabilities.skills === disk.skills && disk.skills > 0, `${fpId} skills count mismatch: catalog=${entry.capabilities.skills}, disk=${disk.skills}`)
    assert(entry.capabilities.commands === disk.commands && disk.commands > 0, `${fpId} commands count mismatch: catalog=${entry.capabilities.commands}, disk=${disk.commands}`)
    assert(entry.capabilities.agents === disk.agents && disk.agents > 0, `${fpId} agents count mismatch: catalog=${entry.capabilities.agents}, disk=${disk.agents}`)
  }

  return { catalogBytes: size, totalEntries: catalog.entries.length }
}

const htmlInfo = verifyHtml()
const catalogInfo = verifyCatalog()
console.log(
  `verify.mjs passed: ${catalogInfo.totalEntries} entries | dist/index.html=${htmlInfo.htmlBytes} bytes (${htmlInfo.inlineScripts} inline script) | dist/catalog.json=${catalogInfo.catalogBytes} bytes`
)
