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
const API_SPEC_PATH = join(APP_DIR, 'toolbay.api.json')
const FIRST_PARTY_TRANSLATIONS_PATH = join(APP_DIR, 'first-party-translations.json')

const MAX_HTML_BYTES = 2 * 1024 * 1024
const BANNED_ZH_RE = /套件/
const BANNED_EN_RE = /\bsuites?\b/i
const PLACEHOLDER_LEAK_RE = /⟦[A-Z]\d+⟧|⟪M\d+⟫/
const COMPONENT_KINDS = ['skills', 'agents', 'commands', 'mcp', 'hooks', 'lsp', 'outputStyles']

function stripCodeSpans(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '')
}

function assertNoBannedProse(text, label) {
  const prose = stripCodeSpans(text)
  assert(!BANNED_ZH_RE.test(prose), `${label} contains banned Chinese term "套件"`)
  assert(!BANNED_EN_RE.test(prose), `${label} contains banned English term "suite(s)"`)
}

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

function verifyComponentsIndexShape(idx, label) {
  assert(idx && typeof idx === 'object' && !Array.isArray(idx), `${label} must be an object`)
  assert(idx.counts && typeof idx.counts === 'object', `${label} missing counts`)
  for (const kind of COMPONENT_KINDS) {
    assert(typeof idx.counts[kind] === 'number' && idx.counts[kind] >= 0, `${label}.counts.${kind} must be a non-negative number`)
  }
  assert(Array.isArray(idx.items) && idx.items.length >= 30, `${label}.items must contain >= 30 deduplicated components`)
  assert(idx.totalComponents === idx.items.length, `${label}.totalComponents (${idx.totalComponents}) must equal items.length (${idx.items.length})`)
  for (const item of idx.items) {
    assert(COMPONENT_KINDS.includes(item.kind), `${label}: invalid component kind "${item.kind}"`)
    assert(typeof item.name === 'string' && item.name.trim() !== '', `${label}: component missing name`)
    assert(typeof item.pluginsCount === 'number' && item.pluginsCount >= 1, `${label}: ${item.name} invalid pluginsCount`)
    assert(typeof item.alwaysTokens === 'number' && item.alwaysTokens > 0, `${label}: ${item.name} invalid alwaysTokens`)
    assert(typeof item.invokeTokens === 'number' && item.invokeTokens >= 0, `${label}: ${item.name} invalid invokeTokens`)
    assert(typeof item.extraFilesCount === 'number' && item.extraFilesCount >= 0, `${label}: ${item.name} invalid extraFilesCount`)
    assert(Array.isArray(item.alternatives) && item.alternatives.length >= 1, `${label}: ${item.name} missing alternatives`)
    assertNoBannedProse(item.description || '', `${label}.${item.name}.description`)
    if (item.descriptionZh) assertNoBannedProse(item.descriptionZh, `${label}.${item.name}.descriptionZh`)
  }
}

function verifyHtml({ includeUi4 = true } = {}) {
  assert(existsSync(HTML_PATH), `Missing ${HTML_PATH}`)
  const size = statSync(HTML_PATH).size
  assert(size > 0 && size < MAX_HTML_BYTES, `dist/index.html size ${size} must be between 1 and ${MAX_HTML_BYTES} bytes`)

  const html = readFileSync(HTML_PATH, 'utf8')
  assert(!PLACEHOLDER_LEAK_RE.test(html), 'dist/index.html contains leaked translation placeholder (⟦...⟧ / ⟪M...⟫)')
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

  for (const uiFeature of [
    'renderMarketView',
    'renderDetailModal',
    'renderShareView',
    'renderPolicyView',
    'renderAdminView',
    'renderLoginGateHtml',
    'renderMarkdown',
    'renderLoadoutDrawer',
    'data-detail-row',
    'data-view=',
    '#pack=',
    'detailTranslateMode',
    'dsh_market_mt',
    'hasDetailTranslation',
    'pendingReturnView',
    '/oauth/sandbox',
    'return_url',
    'btnPackMenu',
    'packMenuPopover',
    'btnToggleFacets',
    'marketFacetsPanel',
    'activeFilterBar',
    'marketRiskSeg',
    'marketSort'
  ]) {
    assert(html.includes(uiFeature), `dist/index.html must include DSH Native UI feature "${uiFeature}"`)
  }

  for (const dbTable of ['catalog_entries', 'catalog_stacks', 'upstream_sources', 'shared_packs', 'team_policies', 'submissions', 'search_misses']) {
    assert(html.includes(dbTable), `dist/index.html must integrate ToolBay table "${dbTable}"`)
  }

  assert(html.includes('<svg'), 'dist/index.html must include inline SVG icon system')
  assert(html.includes("table('submissions')"), 'dist/index.html must integrate ToolBay submissions table')
  assert(
    html.includes('hydrateFromToolBay') && html.includes('market_config') && html.includes("'doc_' +"),
    'dist/index.html must hydrate authoritative ToolBay DB and per-entry doc_ KV'
  )
  assert(html.includes('loadLiveCatalogFromKv') && html.includes("kv.get('catalog')"), 'dist/index.html must hydrate catalog from ToolBay read-only KV fallback')
  assert(html.includes('window.location.search'), 'dist/index.html must preserve literal window.location.search for Electron srcdoc embed adapter')
  assert(
    html.includes('blobs.list') && html.includes('proxy.githubRepo') && html.includes('auth.getUser'),
    'dist/index.html must wire ToolBay v0.6.0 auth, blobs, and GitHub proxy'
  )
  assert(/<h1[^>]*>/.test(html) && html.includes('name="description"'), 'dist/index.html must include semantic <h1> and meta description for ToolBay SEO')
  assert((html.includes('zh: {') || html.includes('zh:{')) && (html.includes('en: {') || html.includes('en:{')), 'dist/index.html must include bilingual zh/en UI locales')

  if (includeUi4) {
    for (const ui4Token of [
      'sideRail',
      'navDrawer',
      'btnNavDrawer',
      'comp-bar',
      'comp-dot-',
      'components_index',
      'outputStyles',
      '2.0.0',
      'strictKnownMarketplaces',
      'blockedMarketplaces',
      'strictPluginOnlyCustomization',
      'managedSourcesBehavior',
      'forceRemoteRefresh',
      'cacheMaxAgeHours',
      'trustMessage',
      'managedInstructions',
      '.claude-plugin/plugin.json'
    ]) {
      assert(html.includes(ui4Token), `dist/index.html must include Online Market 4.0 feature "${ui4Token}"`)
    }
    assert(/0x04034b50|04034b50|50,\s*4b|PK\\x03\\x04/i.test(html), 'dist/index.html must include pure-JS PKZIP builder headers')
  }

  const htmlWithoutCatalogData = html.replace(/<script\b[^>]*\bid\s*=\s*["']catalog-data["'][^>]*>[\s\S]*?<\/script>/gi, '')
  assertNoBannedProse(htmlWithoutCatalogData, 'dist/index.html UI')
  const searchOccurrences = htmlWithoutCatalogData.match(/\bwindow\.location\.search\b/g) || []
  assert(
    searchOccurrences.length >= 1 && searchOccurrences.length <= 2,
    `dist/index.html must keep 1-2 literal window.location.search occurrences, got ${searchOccurrences.length}`
  )

  const dataScript = scripts.find(tag => /\bid\s*=\s*["']catalog-data["']/i.test(tag.attrs))
  assert(Boolean(dataScript), 'dist/index.html is missing <script id="catalog-data">')
  const embeddedCatalog = JSON.parse(dataScript.body.trim())
  assert(Array.isArray(embeddedCatalog.entries) && embeddedCatalog.entries.length >= 30, 'Embedded catalog JSON must have >= 30 entries')
  assert(Array.isArray(embeddedCatalog.stacks) && embeddedCatalog.stacks.length >= 3, 'Embedded catalog JSON must have >= 3 curated stacks')
  verifyComponentsIndexShape(embeddedCatalog.componentsIndex, 'Embedded catalog.componentsIndex')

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
  assert(!PLACEHOLDER_LEAK_RE.test(raw), 'dist/catalog.json contains leaked translation placeholder (⟦...⟧ / ⟪M...⟫)')

  let hasPopulatedFirstPartyTranslations = false
  if (existsSync(FIRST_PARTY_TRANSLATIONS_PATH)) {
    const fpRaw = readFileSync(FIRST_PARTY_TRANSLATIONS_PATH, 'utf8')
    assert(!PLACEHOLDER_LEAK_RE.test(fpRaw), 'first-party-translations.json contains leaked translation placeholder (⟦...⟧ / ⟪M...⟫)')
    const fpParsed = JSON.parse(fpRaw)
    hasPopulatedFirstPartyTranslations = Boolean(fpParsed?.items && Object.keys(fpParsed.items).length > 0)
  }

  const catalog = JSON.parse(raw)
  assert(catalog.schemaVersion === '3.0.0', `dist/catalog.json schemaVersion must be "3.0.0", got "${catalog.schemaVersion}"`)
  assert(Array.isArray(catalog.entries), 'dist/catalog.json entries must be an array')
  assert(catalog.entries.length >= 30, `Expected >= 30 entries, got ${catalog.entries.length}`)

  const ids = new Set()
  for (const entry of catalog.entries) {
    assert(typeof entry.id === 'string' && entry.id.trim() !== '', 'Entry missing non-empty id')
    assert(entry.entryId === entry.id, `${entry.id}: entryId must equal id`)
    assert(!ids.has(entry.id), `Duplicate entry id: ${entry.id}`)
    ids.add(entry.id)

    assert(typeof entry.name === 'string' && entry.name.trim() !== '', `${entry.id}: missing name`)
    assertNoBannedProse(entry.name, `${entry.id}.name`)
    assert(typeof entry.author === 'string' && entry.author.trim() !== '', `${entry.id}: missing author`)
    assert(['plugin', 'marketplace', 'directory'].includes(entry.entryType), `${entry.id}: invalid entryType "${entry.entryType}"`)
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
    assertNoBannedProse(entry.summary.zh, `${entry.id}.summary.zh`)
    assertNoBannedProse(entry.summary.en, `${entry.id}.summary.en`)
    assertNoBannedProse(entry.description.zh, `${entry.id}.description.zh`)
    assertNoBannedProse(entry.description.en, `${entry.id}.description.en`)
    for (const hl of [...(entry.highlights?.zh ?? []), ...(entry.highlights?.en ?? [])]) {
      assertNoBannedProse(hl, `${entry.id}.highlights`)
    }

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
    assertNoBannedProse(stack.name.zh, `${stack.id}.name.zh`)
    assertNoBannedProse(stack.name.en, `${stack.id}.name.en`)
    assertNoBannedProse(stack.tagline.zh, `${stack.id}.tagline.zh`)
    assertNoBannedProse(stack.tagline.en, `${stack.id}.tagline.en`)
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

    for (const surface of ['skills', 'commands', 'agents']) {
      const items = entry.components?.[surface]
      assert(Array.isArray(items) && items.length === disk[surface], `${fpId} components.${surface} length mismatch`)
      for (const item of items) {
        assert(item && typeof item === 'object' && !Array.isArray(item), `${fpId} components.${surface} item must be an object`)
        assert(typeof item.name === 'string' && item.name.trim() !== '', `${fpId} components.${surface} item missing non-empty name`)
        assert(typeof item.description === 'string' && item.description.trim() !== '', `${fpId} components.${surface} item "${item.name}" missing non-empty description`)
        assertNoBannedProse(item.description, `${fpId}.components.${surface}.${item.name}.description`)
        assert(typeof item.bodyMarkdown === 'string' && item.bodyMarkdown.trim() !== '', `${fpId} components.${surface} item "${item.name}" missing non-empty bodyMarkdown`)
        if (hasPopulatedFirstPartyTranslations) {
          assert(typeof item.bodyMarkdownZh === 'string' && item.bodyMarkdownZh.trim() !== '', `${fpId} components.${surface} item "${item.name}" missing bodyMarkdownZh`)
          assert(typeof item.descriptionZh === 'string' && item.descriptionZh.trim() !== '', `${fpId} components.${surface} item "${item.name}" missing descriptionZh`)
          assertNoBannedProse(item.descriptionZh, `${fpId}.components.${surface}.${item.name}.descriptionZh`)
          assertNoBannedProse(item.bodyMarkdownZh, `${fpId}.components.${surface}.${item.name}.bodyMarkdownZh`)
        }
        assert(!/^---\r?\n/.test(item.bodyMarkdown), `${fpId} components.${surface} item "${item.name}" bodyMarkdown must strip leading frontmatter`)
        assert(typeof item.sourcePath === 'string' && item.sourcePath.startsWith(`plugins/${fpId}/`), `${fpId} components.${surface} item "${item.name}" invalid sourcePath`)
        assert(
          typeof item.fileUrl === 'string' && item.fileUrl === `https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/${item.sourcePath}`,
          `${fpId} components.${surface} item "${item.name}" invalid fileUrl`
        )
        assert(typeof item.alwaysTokens === 'number' && item.alwaysTokens > 0, `${fpId} components.${surface} item "${item.name}" missing alwaysTokens`)
        assert(typeof item.invokeTokens === 'number' && item.invokeTokens > 0, `${fpId} components.${surface} item "${item.name}" missing invokeTokens`)
        assert(typeof item.extraFilesCount === 'number' && item.extraFilesCount >= 0, `${fpId} components.${surface} item "${item.name}" invalid extraFilesCount`)
      }
    }
    const maxSkillBody = Math.max(...(entry.components?.skills ?? []).map(s => s.bodyMarkdown.length))
    assert(maxSkillBody > 1000, `${fpId} skills bodyMarkdown appears truncated (max length ${maxSkillBody})`)
    if (fpId === 'plugin-dev') {
      const skillCreator = (entry.components?.skills ?? []).find(s => s.name === 'skill-creator')
      assert(Boolean(skillCreator) && skillCreator.extraFilesCount > 0, 'plugin-dev skill-creator must report extraFilesCount > 0')
    }
  }

  verifyComponentsIndexShape(catalog.componentsIndex, 'dist/catalog.json componentsIndex')
  return {
    catalogBytes: size,
    totalEntries: catalog.entries.length,
    totalStacks: catalog.stacks.length,
    totalComponents: catalog.componentsIndex.totalComponents
  }
}

function verifyApiSpec() {
  assert(existsSync(API_SPEC_PATH), `Missing ${API_SPEC_PATH}`)
  const spec = JSON.parse(readFileSync(API_SPEC_PATH, 'utf8'))
  assert(spec.version === '1', `toolbay.api.json version must be "1", got ${JSON.stringify(spec.version)}`)
  assert(typeof spec.title === 'string' && spec.title.trim() !== '', 'toolbay.api.json missing title')
  assert(spec.tables === undefined, 'toolbay.api.json must not declare top-level "tables"')
  assert(Array.isArray(spec.actions) && spec.actions.length >= 6, 'toolbay.api.json "actions" must be an array with >= 6 actions')

  const validKinds = new Set(['list_rows', 'get_row', 'create_row', 'update_row', 'delete_row'])
  const nameRe = /^[a-z][a-z0-9_]{0,63}$/
  const seen = new Set()
  for (const act of spec.actions) {
    assert(act && typeof act === 'object' && !Array.isArray(act), 'toolbay.api.json action must be an object')
    assert(typeof act.name === 'string' && nameRe.test(act.name), `Invalid toolbay.api.json action name "${act.name}"`)
    assert(!seen.has(act.name), `Duplicate toolbay.api.json action "${act.name}"`)
    seen.add(act.name)
    assert(act.op === undefined, `toolbay.api.json action "${act.name}" must use "kind", not "op"`)
    assert(validKinds.has(act.kind), `toolbay.api.json action "${act.name}" invalid kind "${act.kind}"`)
    assert(typeof act.table === 'string' && act.table.trim() !== '', `toolbay.api.json action "${act.name}" missing table`)
  }
  for (const required of [
    'list_catalog_entries',
    'list_upstream_sources',
    'list_pending_submissions',
    'approve_submission',
    'list_published_policies',
    'list_shared_packs',
    'get_catalog_entry',
    'list_catalog_stacks',
    'get_published_policy'
  ]) {
    assert(seen.has(required), `toolbay.api.json missing required action "${required}"`)
  }
  return { actions: spec.actions.length }
}

const stageArg = process.argv.find(a => a.startsWith('--stage='))?.split('=')[1] || 'all'
const includeUi4 = stageArg !== 'pipeline'
const htmlInfo = verifyHtml({ includeUi4 })
const catalogInfo = verifyCatalog()
const apiInfo = verifyApiSpec()
console.log(
  `verify.mjs (${stageArg}) passed: ${catalogInfo.totalEntries} entries, ${catalogInfo.totalStacks} stacks, ${catalogInfo.totalComponents} indexed components, ${apiInfo.actions} API actions | dist/index.html=${htmlInfo.htmlBytes} bytes (${htmlInfo.inlineScripts} inline script) | dist/catalog.json=${catalogInfo.catalogBytes} bytes`
)
