#!/usr/bin/env node
/**
 * Verification script for apps/online-market/dist/.
 *
 * Checks:
 *   1. dist/index.html exists, is < 2 MiB, contains zero external script/stylesheet URLs,
 *      contains no manual /_sdk/toolbay.js tag, parses embedded catalog JSON, and parses
 *      the single inline JS script cleanly via node:vm.Script.
 *   2. Validates Market 2.0 features: bilingual zh/en locales, curated stacks strip,
 *      contextTokens / riskTier / distribution badges & filters, Stack Recommender,
 *      Visual Team Policy Generator (EnterprisePolicyDocument v1.0.0), dsh://agent-plugins/policy,
 *      dsh-market:import & dsh-market:policy embed bridges, and ToolBay v0.6.0 SDK wiring.
 *   3. dist/catalog.json has >= 30 entries, >= 3 curated stacks, valid HTTPS URLs,
 *      non-empty bilingual fields, Market 2.0 metadata, zero banned terminology
 *      ("套件" / /\bsuites?\b/i), and live first-party plugins matching plugins/.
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
const BANNED_EN_RE = /\bsuites?\b/i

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

/** Extract `<script>` elements by index scanning so static checks never trip on HTML-tag regexes. */
function extractScriptTags(html) {
  const lower = html.toLowerCase()
  const scripts = []
  let cursor = 0
  while (cursor < lower.length) {
    const open = lower.indexOf('<script', cursor)
    if (open === -1) break
    const afterName = lower[open + 7]
    if (afterName !== '>' && !/\s/.test(afterName ?? '')) {
      cursor = open + 7
      continue
    }
    const openEnd = html.indexOf('>', open + 7)
    if (openEnd === -1) break
    const closeStart = lower.indexOf('</script', openEnd + 1)
    if (closeStart === -1) break
    const closeEnd = html.indexOf('>', closeStart + 8)
    if (closeEnd === -1) break
    scripts.push({
      attrs: html.slice(open + 7, openEnd),
      body: html.slice(openEnd + 1, closeStart)
    })
    cursor = closeEnd + 1
  }
  return scripts
}

function verifyHtml() {
  assert(existsSync(HTML_PATH), `Missing ${HTML_PATH}`)
  const size = statSync(HTML_PATH).size
  assert(size > 0 && size < MAX_HTML_BYTES, `dist/index.html size ${size} must be between 1 and ${MAX_HTML_BYTES} bytes`)

  const html = readFileSync(HTML_PATH, 'utf8')
  const scripts = extractScriptTags(html)
  for (const tag of scripts) {
    assert(!/\bsrc\s*=/i.test(tag.attrs), 'dist/index.html must not include any external <script src=...>')
  }
  assert(!/<link[^>]+rel\s*=\s*["']?stylesheet["']?[^>]+href\s*=/i.test(html), 'dist/index.html must not include any external stylesheet <link>')
  assert(!html.includes('/_sdk/toolbay.js'), 'dist/index.html must not manually include /_sdk/toolbay.js')
  assert(!/(?:unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)/i.test(html), 'dist/index.html must not reference external CDN domains')
  assert(html.includes('dsh://agent-plugins/import'), 'dist/index.html must include dsh://agent-plugins/import schema links')
  assert(html.includes('#/agent-plugins/import'), 'dist/index.html must include #/agent-plugins/import deep links')
  assert(html.includes('dsh://agent-plugins/policy'), 'dist/index.html must include dsh://agent-plugins/policy deep links')
  assert(!html.includes('href="dsh://'), 'dist/index.html must not rely on unrouted dsh:// anchor links')
  assert(html.includes('inspectArchiveFile'), 'dist/index.html must include browser ZIP/archive inspector')
  assert(html.includes('dsh-market:import'), 'dist/index.html must include DSH embed import postMessage bridge')
  assert(html.includes('dsh-market:policy'), 'dist/index.html must include DSH embed policy postMessage bridge')

  for (const contractKey of ['managedSources', 'managedPresets', 'enforcedSurfaces', 'allowUserSources', 'allowExternalHooks', 'allowExternalStdioMcp', 'allowHttpArchives']) {
    assert(html.includes(contractKey), `dist/index.html must include EnterprisePolicyDocument field "${contractKey}"`)
  }

  for (const uiFeature of ['renderStacksSection', 'renderRecommenderModalBody', 'renderPolicyModalBody', 'pill-prompt-only', 'pill-archive-only']) {
    assert(html.includes(uiFeature), `dist/index.html must include Market 2.0 feature "${uiFeature}"`)
  }

  assert(html.includes('<svg'), 'dist/index.html must include inline SVG icon system')
  assert(html.includes("table('submissions')"), 'dist/index.html must integrate ToolBay submissions table')
  assert(html.includes('loadLiveCatalogFromKv') && html.includes("kv.get('catalog')"), 'dist/index.html must hydrate catalog from ToolBay read-only KV')
  assert(
    html.includes('blobs.list') && html.includes('proxy.githubRepo') && html.includes('auth.getUser'),
    'dist/index.html must wire ToolBay v0.6.0 auth, blobs, and GitHub proxy'
  )
  assert(/<h1[^>]*>/.test(html) && html.includes('name="description"'), 'dist/index.html must include semantic <h1> and meta description for ToolBay SEO')
  assert((html.includes('zh: {') || html.includes('zh:{')) && (html.includes('en: {') || html.includes('en:{')), 'dist/index.html must include bilingual zh/en UI locales')

  assert(!BANNED_ZH_RE.test(html), 'dist/index.html contains banned Chinese term "套件"')
  assert(!BANNED_EN_RE.test(html), 'dist/index.html contains banned English term "suite(s)"')

  const dataScript = scripts.find(tag => /\bid\s*=\s*["']catalog-data["']/i.test(tag.attrs))
  assert(Boolean(dataScript), 'dist/index.html is missing <script id="catalog-data">')
  const embeddedCatalog = JSON.parse(dataScript.body.trim())
  assert(Array.isArray(embeddedCatalog.entries) && embeddedCatalog.entries.length >= 30, 'Embedded catalog JSON must have >= 30 entries')
  assert(Array.isArray(embeddedCatalog.stacks) && embeddedCatalog.stacks.length >= 3, 'Embedded catalog JSON must have >= 3 curated stacks')

  let jsCount = 0
  for (const tag of scripts) {
    if (/type\s*=\s*["']application\/json["']/i.test(tag.attrs)) continue
    new vm.Script(tag.body, { filename: 'dist/index.html#inline-script' })
    jsCount += 1
  }
  assert(jsCount === 1, `dist/index.html must contain exactly 1 inline JS script, got ${jsCount}`)
  return { htmlBytes: size, inlineScripts: jsCount }
}

function verifyCatalog() {
  assert(existsSync(CATALOG_PATH), `Missing ${CATALOG_PATH}`)
  const raw = readFileSync(CATALOG_PATH, 'utf8')
  const size = Buffer.byteLength(raw, 'utf8')

  assert(!BANNED_ZH_RE.test(raw), 'dist/catalog.json contains banned Chinese term "套件"')
  assert(!BANNED_EN_RE.test(raw), 'dist/catalog.json contains banned English term "suite(s)"')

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

    assert(typeof entry.contextTokens === 'number' && entry.contextTokens > 0, `${entry.id}: invalid contextTokens`)
    assert(['prompt-only', 'remote-mcp', 'local-code'].includes(entry.riskTier), `${entry.id}: invalid riskTier "${entry.riskTier}"`)
    assert(['git', 'archive'].includes(entry.distribution), `${entry.id}: invalid distribution "${entry.distribution}"`)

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

  assert(Array.isArray(catalog.stacks) && catalog.stacks.length >= 3, 'dist/catalog.json must include >= 3 curated stacks')
  for (const stack of catalog.stacks) {
    assert(typeof stack.id === 'string' && stack.id.trim() !== '', 'Stack missing id')
    assert(typeof stack.name?.zh === 'string' && stack.name.zh.trim() !== '', `${stack.id}: empty name.zh`)
    assert(typeof stack.name?.en === 'string' && stack.name.en.trim() !== '', `${stack.id}: empty name.en`)
    assert(typeof stack.tagline?.zh === 'string' && stack.tagline.zh.trim() !== '', `${stack.id}: empty tagline.zh`)
    assert(typeof stack.tagline?.en === 'string' && stack.tagline.en.trim() !== '', `${stack.id}: empty tagline.en`)
    assert(Array.isArray(stack.pluginIds) && stack.pluginIds.length > 0, `${stack.id}: empty pluginIds`)
    for (const pid of stack.pluginIds) {
      assert(ids.has(pid), `${stack.id}: unknown pluginId "${pid}"`)
    }
    assert(typeof stack.totalTokens === 'number' && stack.totalTokens > 0, `${stack.id}: invalid totalTokens`)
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

  return { catalogBytes: size, totalEntries: catalog.entries.length, totalStacks: catalog.stacks.length }
}

const htmlInfo = verifyHtml()
const catalogInfo = verifyCatalog()
console.log(
  `verify.mjs passed: ${catalogInfo.totalEntries} entries, ${catalogInfo.totalStacks} stacks | dist/index.html=${htmlInfo.htmlBytes} bytes (${htmlInfo.inlineScripts} inline script) | dist/catalog.json=${catalogInfo.catalogBytes} bytes`
)
