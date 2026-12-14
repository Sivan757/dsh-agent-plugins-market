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

function readTextIfExists(filePath) {
  if (!existsSync(filePath)) return ''
  return readFileSync(filePath, 'utf8')
}

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function extractFrontmatterChars(markdown, fallbackLimit = 400) {
  if (!markdown) return 0
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)
  return m ? m[1].length : Math.min(markdown.length, fallbackLimit)
}

function listMarkdownNames(dirPath) {
  if (!existsSync(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter(d => d.isFile() && d.name.endsWith('.md'))
    .map(d => d.name.slice(0, -'.md'.length))
    .sort()
}

function computeRiskTier(capabilities) {
  const caps = capabilities ?? {}
  if ((Number(caps.hooks) || 0) > 0 || (Number(caps.lsp) || 0) > 0) return 'local-code'
  if ((Number(caps.mcp) || 0) > 0) return 'remote-mcp'
  return 'prompt-only'
}

function computeDistribution(entry) {
  if (entry.archiveUrl || entry.sourceKind === 'archive') return 'archive'
  if (Array.isArray(entry.versions) && entry.versions.some(v => v && v.archiveUrl)) return 'archive'
  return 'git'
}

function estimateExternalContextTokens(entry) {
  const caps = entry.capabilities ?? {}
  const summaryChars = String(entry.name || '').length + String(entry.summary?.zh || '').length + String(entry.summary?.en || '').length
  const capTokens =
    (Number(caps.skills) || 0) * 90 +
    (Number(caps.commands) || 0) * 65 +
    (Number(caps.agents) || 0) * 110 +
    (Number(caps.mcp) || 0) * 240 +
    (Number(caps.lsp) || 0) * 120 +
    (Number(caps.hooks) || 0) * 55
  return Math.max(120, Math.ceil(summaryChars / 4) + capTokens)
}

function scanFirstPartyPlugin(pluginDirName) {
  const pluginRoot = join(PLUGINS_DIR, pluginDirName)
  const manifestPath = join(pluginRoot, 'plugin.json')
  const manifestRaw = readTextIfExists(manifestPath)
  if (!manifestRaw) {
    throw new Error(`Missing plugin.json for first-party plugin "${pluginDirName}" at ${pluginRoot}`)
  }
  const manifest = JSON.parse(manifestRaw)

  // Skills: skills/<name>/SKILL.md
  const skillsDir = join(pluginRoot, 'skills')
  const skills = existsSync(skillsDir)
    ? readdirSync(skillsDir, { withFileTypes: true })
        .filter(d => d.isDirectory() && existsSync(join(skillsDir, d.name, 'SKILL.md')))
        .map(d => d.name)
        .sort()
    : []

  let metadataChars = manifestRaw.length
  for (const skillName of skills) {
    const skillMd = readTextIfExists(join(skillsDir, skillName, 'SKILL.md'))
    metadataChars += extractFrontmatterChars(skillMd, 400)
  }

  // DeepSeek Harness extension surfaces under com.deepseek.harness/
  const nsDir = join(pluginRoot, 'com.deepseek.harness')
  const commands = listMarkdownNames(join(nsDir, 'commands'))
  for (const cmd of commands) {
    const cmdMd = readTextIfExists(join(nsDir, 'commands', `${cmd}.md`))
    metadataChars += extractFrontmatterChars(cmdMd, 240) + cmd.length
  }

  const agents = listMarkdownNames(join(nsDir, 'agents'))
  for (const agent of agents) {
    const agentMd = readTextIfExists(join(nsDir, 'agents', `${agent}.md`))
    metadataChars += extractFrontmatterChars(agentMd, 240) + agent.length
  }

  const hooksRaw = readTextIfExists(join(nsDir, 'hooks', 'hooks.json')) || readTextIfExists(join(nsDir, 'hooks.json'))
  const hooksJson = hooksRaw ? JSON.parse(hooksRaw) : null
  const hookEvents = hooksJson && typeof hooksJson === 'object' ? Object.keys(hooksJson.hooks ?? hooksJson) : []
  metadataChars += hooksRaw.length

  const lspRaw = readTextIfExists(join(nsDir, 'lsp.json')) || readTextIfExists(join(pluginRoot, 'lsp.json'))
  const lspJson = lspRaw ? JSON.parse(lspRaw) : null
  const lspNames = lspJson && typeof lspJson === 'object' ? Object.keys(lspJson.lspServers ?? lspJson) : []
  metadataChars += lspRaw.length

  const mcpRaw = readTextIfExists(join(pluginRoot, 'mcp.json')) || readTextIfExists(join(pluginRoot, '.mcp.json'))
  const mcpJson = mcpRaw ? JSON.parse(mcpRaw) : null
  const mcpNames = mcpJson && typeof mcpJson === 'object' ? Object.keys(mcpJson.mcpServers ?? {}) : []
  metadataChars += mcpRaw.length

  return {
    version: manifest.version ?? '0.1.0',
    license: manifest.license ?? 'MIT',
    keywords: Array.isArray(manifest.keywords) ? manifest.keywords : [],
    contextTokens: Math.max(120, Math.ceil(metadataChars / 4)),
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
    if (!entry.firstParty) {
      return {
        ...entry,
        contextTokens: typeof entry.contextTokens === 'number' ? entry.contextTokens : estimateExternalContextTokens(entry),
        riskTier: computeRiskTier(entry.capabilities),
        distribution: computeDistribution(entry)
      }
    }
    const scanned = scanFirstPartyPlugin(entry.id)
    return {
      ...entry,
      version: scanned.version,
      license: scanned.license,
      capabilities: scanned.capabilities,
      components: scanned.components,
      contextTokens: scanned.contextTokens,
      riskTier: computeRiskTier(scanned.capabilities),
      distribution: computeDistribution(entry),
      tags: [...new Set([...(entry.tags ?? []), ...scanned.keywords])]
    }
  })

  const entryMap = new Map(enrichedEntries.map(e => [e.id, e]))
  const stacks = (Array.isArray(sources.stacks) ? sources.stacks : []).map(stack => {
    const validPluginIds = (Array.isArray(stack.pluginIds) ? stack.pluginIds : []).filter(id => entryMap.has(id))
    const totalTokens = validPluginIds.reduce((sum, id) => sum + (entryMap.get(id)?.contextTokens ?? 0), 0)
    return {
      ...stack,
      pluginIds: validPluginIds,
      totalTokens
    }
  })

  const catalog = {
    schemaVersion: sources.schemaVersion ?? '1.0.0',
    generatedAt: new Date().toISOString().slice(0, 10),
    totalEntries: enrichedEntries.length,
    stacks,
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
