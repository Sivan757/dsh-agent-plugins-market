#!/usr/bin/env node
/**
 * Zero-dependency ESM builder for the ToolBay Multilingual Online Agent Plugins Directory.
 *
 * Reads:
 *   - apps/online-market/sources.json
 *   - plugins/{plugin-dev,toolkit,engineering}/ (live component scan)
 *   - apps/online-market/src/{template.html,styles.css,app.js}
 *
 * Emits:
 *   - apps/online-market/dist/catalog.json
 *   - apps/online-market/dist/index.html (self-contained, zero external CDN URLs)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_DIR = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(APP_DIR, '..', '..')
const PLUGINS_DIR = join(REPO_ROOT, 'plugins')
const SOURCES_PATH = join(APP_DIR, 'sources.json')
const SRC_DIR = join(APP_DIR, 'src')
const DIST_DIR = join(APP_DIR, 'dist')

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function listMarkdownNames(dirPath) {
  if (!existsSync(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter(d => d.isFile() && d.name.endsWith('.md'))
    .map(d => d.name.slice(0, -'.md'.length))
    .sort()
}

function scanFirstPartyPlugin(pluginDirName) {
  const pluginRoot = join(PLUGINS_DIR, pluginDirName)
  const manifest = readJsonIfExists(join(pluginRoot, 'plugin.json'))
  if (!manifest) {
    throw new Error(`Missing plugin.json for first-party plugin "${pluginDirName}" at ${pluginRoot}`)
  }

  // Skills: skills/<name>/SKILL.md
  const skillsDir = join(pluginRoot, 'skills')
  const skills = existsSync(skillsDir)
    ? readdirSync(skillsDir, { withFileTypes: true })
        .filter(d => d.isDirectory() && existsSync(join(skillsDir, d.name, 'SKILL.md')))
        .map(d => d.name)
        .sort()
    : []

  // DeepSeek Harness extension surfaces under com.deepseek.harness/
  const nsDir = join(pluginRoot, 'com.deepseek.harness')
  const commands = listMarkdownNames(join(nsDir, 'commands'))
  const agents = listMarkdownNames(join(nsDir, 'agents'))

  const hooksJson = readJsonIfExists(join(nsDir, 'hooks', 'hooks.json')) ?? readJsonIfExists(join(nsDir, 'hooks.json'))
  const hookEvents = hooksJson && typeof hooksJson === 'object' ? Object.keys(hooksJson.hooks ?? hooksJson) : []

  const lspJson = readJsonIfExists(join(nsDir, 'lsp.json')) ?? readJsonIfExists(join(pluginRoot, 'lsp.json'))
  const lspNames = lspJson && typeof lspJson === 'object' ? Object.keys(lspJson.lspServers ?? lspJson) : []

  const mcpJson = readJsonIfExists(join(pluginRoot, 'mcp.json')) ?? readJsonIfExists(join(pluginRoot, '.mcp.json'))
  const mcpNames = mcpJson && typeof mcpJson === 'object' ? Object.keys(mcpJson.mcpServers ?? {}) : []

  return {
    version: manifest.version ?? '0.1.0',
    license: manifest.license ?? 'MIT',
    keywords: Array.isArray(manifest.keywords) ? manifest.keywords : [],
    capabilities: {
      skills: skills.length,
      commands: commands.length,
      agents: agents.length,
      mcp: mcpNames.length,
      lsp: lspNames.length,
      hooks: hookEvents.length
    },
    components: {
      skills,
      commands: commands.map(c => `/${c}`),
      agents,
      mcp: mcpNames,
      lsp: lspNames,
      hooks: hookEvents
    }
  }
}

function build() {
  const sources = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'))
  if (!Array.isArray(sources.entries)) {
    throw new Error('sources.json must define an "entries" array')
  }

  const enrichedEntries = sources.entries.map(entry => {
    if (!entry.firstParty) return entry
    const scanned = scanFirstPartyPlugin(entry.id)
    return {
      ...entry,
      version: scanned.version,
      license: scanned.license,
      capabilities: scanned.capabilities,
      components: scanned.components,
      tags: [...new Set([...(entry.tags ?? []), ...scanned.keywords])]
    }
  })

  const catalog = {
    schemaVersion: sources.schemaVersion ?? '1.0.0',
    generatedAt: new Date().toISOString().slice(0, 10),
    totalEntries: enrichedEntries.length,
    entries: enrichedEntries
  }

  const catalogJson = JSON.stringify(catalog, null, 2)
  const safeInlineJson = JSON.stringify(catalog).replace(/<\/script/gi, '<\\/script')

  const templateHtml = readFileSync(join(SRC_DIR, 'template.html'), 'utf8')
  const inlineCss = readFileSync(join(SRC_DIR, 'styles.css'), 'utf8')
  const inlineJs = readFileSync(join(SRC_DIR, 'app.js'), 'utf8')

  const outputHtml = templateHtml
    .replace('/*__INLINE_CSS__*/', () => inlineCss)
    .replace('__CATALOG_JSON__', () => safeInlineJson)
    .replace('/*__INLINE_JS__*/', () => inlineJs)

  mkdirSync(DIST_DIR, { recursive: true })
  const catalogOutPath = join(DIST_DIR, 'catalog.json')
  const htmlOutPath = join(DIST_DIR, 'index.html')
  writeFileSync(catalogOutPath, `${catalogJson}\n`, 'utf8')
  writeFileSync(htmlOutPath, outputHtml, 'utf8')

  console.log(`Built online-market catalog: ${enrichedEntries.length} entries`)
  for (const e of enrichedEntries.filter(item => item.firstParty)) {
    const c = e.capabilities
    console.log(`  - [first-party] ${e.id}@${e.version}: skills=${c.skills}, commands=${c.commands}, agents=${c.agents}, mcp=${c.mcp}, lsp=${c.lsp}, hooks=${c.hooks}`)
  }
  console.log(`Wrote ${catalogOutPath} (${Buffer.byteLength(catalogJson, 'utf8') + 1} bytes)`)
  console.log(`Wrote ${htmlOutPath} (${Buffer.byteLength(outputHtml, 'utf8')} bytes)`)
}

build()
