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
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_DIR = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(APP_DIR, '..', '..')
export const PLUGINS_DIR = join(REPO_ROOT, 'plugins')
export const SOURCES_PATH = join(APP_DIR, 'sources.json')
export const FIRST_PARTY_TRANSLATIONS_PATH = join(APP_DIR, 'first-party-translations.json')
export const SRC_DIR = join(APP_DIR, 'src')
export const DIST_DIR = join(APP_DIR, 'dist')
export const FIRST_PARTY_GITHUB_BLOB_BASE = 'https://github.com/Sivan757/dsh-agent-plugins-market/blob/main'
export const COMPONENT_KINDS = ['skills', 'agents', 'commands', 'mcp', 'hooks', 'lsp', 'outputStyles']
export const PLACEHOLDER_LEAK_RE = /⟦[A-Z]\d+⟧|⟪M\d+⟫/

export function truncateUtf8Bytes(text, maxBytes) {
  if (typeof text !== 'string' || !text) return { text: '', truncated: false }
  const totalBytes = Buffer.byteLength(text, 'utf8')
  if (totalBytes <= maxBytes) return { text, truncated: false }
  const buf = Buffer.from(text, 'utf8').subarray(0, maxBytes)
  let str = buf.toString('utf8')
  while (str.endsWith('\uFFFD') && str.length > 0) {
    str = str.slice(0, -1)
  }
  const lastNewline = str.lastIndexOf('\n')
  if (lastNewline > Math.floor(str.length * 0.7)) {
    str = str.slice(0, lastNewline)
  }
  return { text: str.trimEnd(), truncated: true }
}

export function sha256Hex(text) {
  return createHash('sha256')
    .update(String(text ?? ''), 'utf8')
    .digest('hex')
}

export function redactSecrets(text) {
  return String(text ?? '')
    .replace(/(Authorization\s*:\s*Bearer\s+)\S+/gi, '$1[REDACTED]')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*:\s*)\S+/gi, '$1[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/\btb_[0-9a-f]{16,}/gi, '[REDACTED_TOKEN]')
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{16,}/g, '[REDACTED_TOKEN]')
    .replace(/([?&](?:token|key|api_key|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
}

export function loadFirstPartyTranslations(filePath = FIRST_PARTY_TRANSLATIONS_PATH) {
  if (!existsSync(filePath)) return {}
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
    const items = parsed?.items
    return items && typeof items === 'object' && !Array.isArray(items) ? items : {}
  } catch {
    return {}
  }
}

export function attachFirstPartyTranslations(scanned, translationItems) {
  if (!scanned || !translationItems || typeof translationItems !== 'object') return scanned
  const lookup = source => {
    if (typeof source !== 'string' || !source.trim()) return ''
    const zh = translationItems[sha256Hex(source)]
    if (typeof zh !== 'string' || !zh.trim() || /⟦[A-Z]\d+⟧|⟪M\d+⟫/.test(zh)) return ''
    return sanitizeTerminology(zh)
  }
  const components = {}
  for (const [surface, items] of Object.entries(scanned.components ?? {})) {
    components[surface] = Array.isArray(items)
      ? items.map(item => {
          const descriptionZh = lookup(item?.description)
          const bodyMarkdownZh = lookup(item?.bodyMarkdown)
          const cleanDescription = typeof item?.description === 'string' ? sanitizeTerminology(item.description) : item?.description
          return {
            ...item,
            ...(cleanDescription !== undefined ? { description: cleanDescription } : {}),
            ...(descriptionZh ? { descriptionZh } : {}),
            ...(bodyMarkdownZh ? { bodyMarkdownZh } : {})
          }
        })
      : []
  }
  const readmeMarkdownZh = lookup(scanned.readmeMarkdown)
  return {
    ...scanned,
    ...(readmeMarkdownZh ? { readmeMarkdownZh } : {}),
    components
  }
}

const VALID_ENTRY_TYPES = new Set(['plugin', 'marketplace', 'directory'])
const DEFAULT_SANITIZE_SKIP_KEYS = new Set([
  'id',
  'entryId',
  'sourceId',
  'stackId',
  'repoUrl',
  'sourceUrl',
  'archiveUrl',
  'pluginSelector',
  'sourcePath',
  'fileUrl',
  'readmeUrl',
  'lastCommitSha'
])

function readTextIfExists(filePath) {
  if (!existsSync(filePath)) return ''
  return readFileSync(filePath, 'utf8')
}

function sanitizeProseSegment(prose) {
  return prose
    .replace(/\beval suites?\b/gi, 'eval benchmark')
    .replace(/\btest suites?\b/gi, 'test collection')
    .replace(/\bsuites?\b/gi, 'plugin')
    .replace(/评估套件/g, '评测集')
    .replace(/测试套件/g, '测试集合')
    .replace(/套件/g, '扩展')
}

/**
 * Remove deprecated terminology ("套件" / "suite(s)") in UI prose while preserving
 * fenced/indented code blocks, multi-backtick inline code, URLs, and slash/dot-qualified paths/identifiers.
 */
export function sanitizeTerminology(text) {
  if (typeof text !== 'string' || !text) return ''
  const protectedTokenRe =
    /(?:^|\r?\n)(`{3,}|~{3,})[\s\S]*?\r?\n\1(?=\r?\n|$)|(?:^|\r?\n)(?: {4}|\t)[^\r\n]+|(`+)[^\r\n]*?\2|https?:\/\/[^\s)>\]]+|(?<![A-Za-z0-9_.-])(?:[A-Za-z0-9_.-]*\/)+[A-Za-z0-9_.-]+|\b[A-Za-z0-9_-]*suite[A-Za-z0-9_-]*\.[A-Za-z0-9_.-]+/gi
  let out = ''
  let lastIndex = 0
  for (const match of text.matchAll(protectedTokenRe)) {
    const idx = match.index ?? 0
    if (idx > lastIndex) {
      out += sanitizeProseSegment(text.slice(lastIndex, idx))
    }
    out += match[0]
    lastIndex = idx + match[0].length
  }
  if (lastIndex < text.length) {
    out += sanitizeProseSegment(text.slice(lastIndex))
  }
  return out
}

export function sanitizeValue(val, skipKeys = DEFAULT_SANITIZE_SKIP_KEYS) {
  if (typeof val === 'string') return sanitizeTerminology(val)
  if (Array.isArray(val)) return val.map(item => sanitizeValue(item, skipKeys))
  if (val && typeof val === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(val)) {
      out[k] = skipKeys.has(k) ? v : sanitizeValue(v, skipKeys)
    }
    return out
  }
  return val
}

function extractFrontmatterChars(markdown, fallbackLimit = 400) {
  if (!markdown) return 0
  const m = /^\uFEFF?---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(markdown)
  return m ? m[1].length : Math.min(markdown.length, fallbackLimit)
}

function unquoteYamlValue(raw) {
  const trimmed = raw.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'")
  }
  return trimmed
}

function cleanFrontmatterDescription(raw) {
  if (!raw) return ''
  return raw
    .replace(/<example>[\s\S]*?<\/example>/gi, ' ')
    .replace(/\bExamples:\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripFrontmatter(markdown) {
  if (typeof markdown !== 'string' || !markdown) return ''
  return markdown.replace(/^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '')
}

export function parseFrontmatter(markdown) {
  const result = {}
  if (!markdown) return result
  const match = /^\uFEFF?---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(markdown)
  if (!match) return result

  const lines = match[1].split(/\r?\n/)
  let blockKey = null
  let blockIndent = null
  let blockLines = []

  const flushBlock = () => {
    if (!blockKey) return
    result[blockKey] = blockLines.join('\n').trim()
    blockKey = null
    blockIndent = null
    blockLines = []
  }

  for (const line of lines) {
    if (blockKey) {
      if (/^\s*$/.test(line)) {
        blockLines.push('')
        continue
      }
      const indentMatch = /^(\s+)(.*)$/.exec(line)
      if (indentMatch) {
        if (blockIndent === null) {
          blockIndent = indentMatch[1].length
        }
        blockLines.push(line.slice(Math.min(blockIndent, indentMatch[1].length)))
        continue
      }
      flushBlock()
    }

    const kvMatch = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(line)
    if (!kvMatch) continue
    const key = kvMatch[1].trim()
    const rawVal = kvMatch[2].trim()
    if (rawVal === '|' || rawVal === '|-' || rawVal === '>' || rawVal === '>-') {
      blockKey = key
      blockIndent = null
      blockLines = []
    } else {
      result[key] = unquoteYamlValue(rawVal)
    }
  }
  flushBlock()

  if (result.description) {
    result.description = cleanFrontmatterDescription(result.description)
  }
  return result
}

export function extractProseParagraphs(markdown) {
  if (!markdown) return []
  const withoutFrontmatter = stripFrontmatter(markdown)
  const withoutFences = withoutFrontmatter
    .replace(/(^|\r?\n)```[\s\S]*?```(?=\r?\n|$)/g, '\n')
    .replace(/(^|\r?\n)~~~[\s\S]*?~~~(?=\r?\n|$)/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#{1,6}\s+.*$/gm, '')

  return withoutFences
    .split(/\r?\n\s*\r?\n/)
    .map(block => block.trim())
    .filter(block => {
      if (!block) return false
      if (/^[-*_]{3,}$/.test(block)) return false
      const lines = block
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)
      if (lines.length === 0) return false
      if (lines.every(l => l.startsWith('|'))) return false
      return true
    })
    .map(block => block.replace(/\s+/g, ' ').trim())
}

function listMarkdownNames(dirPath) {
  if (!existsSync(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter(d => d.isFile() && d.name.endsWith('.md'))
    .map(d => d.name.slice(0, -'.md'.length))
    .sort()
}

export function computeRiskTier(capabilities) {
  const caps = capabilities ?? {}
  if ((Number(caps.hooks) || 0) > 0 || (Number(caps.lsp) || 0) > 0) return 'local-code'
  if ((Number(caps.mcp) || 0) > 0) return 'remote-mcp'
  return 'prompt-only'
}

export function computeDistribution(entry) {
  if (entry.archiveUrl || entry.sourceKind === 'archive') return 'archive'
  if (Array.isArray(entry.versions) && entry.versions.some(v => v && v.archiveUrl)) return 'archive'
  return 'git'
}

export function estimateExternalContextTokens(entry) {
  const caps = entry.capabilities ?? {}
  const summaryChars = String(entry.name || '').length + String(entry.summary?.zh || '').length + String(entry.summary?.en || '').length
  const capTokens =
    (Number(caps.skills) || 0) * 90 +
    (Number(caps.commands) || 0) * 65 +
    (Number(caps.agents) || 0) * 110 +
    (Number(caps.mcp) || 0) * 240 +
    (Number(caps.lsp) || 0) * 120 +
    (Number(caps.hooks) || 0) * 55 +
    (Number(caps.outputStyles) || 0) * 80
  return Math.max(120, Math.ceil(summaryChars / 4) + capTokens)
}

export function countReferencedExtraFiles(markdown) {
  if (typeof markdown !== 'string' || !markdown) return 0
  const cleaned = markdown.replace(/https?:\/\/[^\s)>\]]+/g, ' ')
  const matches = new Set()
  const assetRe = /(?:^|[\s(`"'])(?:\.\/)?((?:scripts|references|assets|templates|examples|eval-viewer|agents)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*)/g
  for (const m of cleaned.matchAll(assetRe)) {
    if (m[1]) matches.add(m[1])
  }
  const relScriptRe = /(?:^|[\s(`"'])(\.\/[A-Za-z0-9_.-]+\.(?:sh|py|js|mjs|ts|json|html|yaml|yml))/g
  for (const m of cleaned.matchAll(relScriptRe)) {
    if (m[1]) matches.add(m[1])
  }
  return matches.size
}

export function computeComponentCost(item, { extraFilesCount = 0 } = {}) {
  const name = String(item?.name ?? '')
  const desc = String(item?.description ?? '')
  const body = typeof item?.bodyMarkdown === 'string' ? item.bodyMarkdown : ''
  const alwaysTokens = Math.max(8, Math.ceil((name.length + desc.length + 12) / 4))
  const invokeTokens = body.trim() ? Math.max(1, Math.ceil(body.length / 4)) : Math.max(0, Number(item?.invokeTokens) || 0)
  const extra = Number.isFinite(Number(item?.extraFilesCount)) ? Math.max(0, Number(item.extraFilesCount)) : Math.max(0, Number(extraFilesCount) || 0)
  return {
    alwaysTokens,
    invokeTokens,
    extraFilesCount: extra
  }
}

function countExtraFilesInDir(dirPath, excludeNames = new Set(['SKILL.md', 'README.md', 'LICENSE', 'LICENSE.txt'])) {
  if (!existsSync(dirPath)) return 0
  let count = 0
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue
    const full = join(dirPath, entry.name)
    if (entry.isDirectory()) {
      count += countExtraFilesInDir(full, excludeNames)
    } else if (entry.isFile() && !excludeNames.has(entry.name)) {
      count += 1
    }
  }
  return count
}

function readFirstExistingText(paths) {
  for (const p of paths) {
    if (existsSync(p)) return readFileSync(p, 'utf8')
  }
  return ''
}

export function parseMcpEntries(mcpRaw, meta = {}) {
  if (!mcpRaw) return []
  const mcpJson = JSON.parse(mcpRaw)
  const servers = mcpJson && typeof mcpJson === 'object' ? (mcpJson.mcpServers ?? mcpJson) : {}
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) return []
  return Object.entries(servers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, cfg]) => {
      const c = cfg && typeof cfg === 'object' ? cfg : {}
      const cmdPart = c.command ? `${c.command} ${Array.isArray(c.args) ? c.args.join(' ') : ''}`.trim() : ''
      const targetPart = c.url || cmdPart || 'MCP server'
      const desc = typeof c.description === 'string' && c.description.trim() ? c.description.trim() : targetPart
      const item = {
        name,
        description: desc,
        bodyMarkdown: targetPart,
        ...(meta.sourcePath ? { sourcePath: meta.sourcePath } : {}),
        ...(meta.fileUrl ? { fileUrl: meta.fileUrl } : {})
      }
      return { ...item, ...computeComponentCost(item, { extraFilesCount: 0 }) }
    })
}

export function parseHookEntries(hooksRaw, meta = {}) {
  if (!hooksRaw) return []
  const hooksJson = JSON.parse(hooksRaw)
  const hooks = hooksJson && typeof hooksJson === 'object' ? (hooksJson.hooks ?? hooksJson) : {}
  if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) return []
  return Object.entries(hooks)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([eventName, cfg]) => {
      const matchers = Array.isArray(cfg) ? cfg : cfg && typeof cfg === 'object' ? [cfg] : []
      const commands = []
      for (const m of matchers) {
        if (!m || typeof m !== 'object') continue
        if (typeof m.command === 'string') commands.push(m.command)
        if (Array.isArray(m.hooks)) {
          for (const h of m.hooks) {
            if (h && typeof h.command === 'string') commands.push(h.command)
          }
        }
      }
      const desc =
        cfg && typeof cfg === 'object' && !Array.isArray(cfg) && typeof cfg.description === 'string' && cfg.description.trim()
          ? cfg.description.trim()
          : `${eventName} hook (${matchers.length} matcher${matchers.length === 1 ? '' : 's'})`
      const bodyMarkdown = commands.length > 0 ? commands.join('\n') : desc
      const item = {
        name: eventName,
        description: desc,
        bodyMarkdown,
        ...(meta.sourcePath ? { sourcePath: meta.sourcePath } : {}),
        ...(meta.fileUrl ? { fileUrl: meta.fileUrl } : {})
      }
      return { ...item, ...computeComponentCost(item, { extraFilesCount: 0 }) }
    })
}

export function parseLspEntries(lspRaw, meta = {}) {
  if (!lspRaw) return []
  const lspJson = JSON.parse(lspRaw)
  const servers = lspJson && typeof lspJson === 'object' ? (lspJson.lspServers ?? lspJson) : {}
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) return []
  return Object.entries(servers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, cfg]) => {
      const c = cfg && typeof cfg === 'object' ? cfg : {}
      const cmdPart = c.command ? `${c.command} ${Array.isArray(c.args) ? c.args.join(' ') : ''}`.trim() : ''
      const exts = c.extensionToLanguage && typeof c.extensionToLanguage === 'object' ? Object.keys(c.extensionToLanguage).join(', ') : ''
      const desc = typeof c.description === 'string' && c.description.trim() ? c.description.trim() : cmdPart || exts || 'LSP server'
      const bodyMarkdown = [cmdPart, exts ? `Extensions: ${exts}` : ''].filter(Boolean).join(' — ') || desc
      const item = {
        name,
        description: desc,
        bodyMarkdown,
        ...(meta.sourcePath ? { sourcePath: meta.sourcePath } : {}),
        ...(meta.fileUrl ? { fileUrl: meta.fileUrl } : {})
      }
      return { ...item, ...computeComponentCost(item, { extraFilesCount: 0 }) }
    })
}

function buildMarkdownComponent(markdown, fallbackName, sourcePath, fileUrl, extra = {}) {
  const fm = parseFrontmatter(markdown)
  const paragraphs = extractProseParagraphs(markdown)
  const firstParagraph = paragraphs[0] || ''
  const description = fm.description || firstParagraph || fallbackName
  const bodyMarkdown = stripFrontmatter(markdown).trim()
  return {
    fm,
    item: {
      ...extra,
      description,
      bodyMarkdown,
      sourcePath,
      fileUrl
    }
  }
}

export function scanFirstPartyPlugin(pluginDirName) {
  const pluginRoot = join(PLUGINS_DIR, pluginDirName)
  const manifestPath = join(pluginRoot, 'plugin.json')
  const manifestRaw = readTextIfExists(manifestPath)
  if (!manifestRaw) {
    throw new Error(`Missing plugin.json for first-party plugin "${pluginDirName}" at ${pluginRoot}`)
  }
  const manifest = JSON.parse(manifestRaw)

  // Skills: skills/<name>/SKILL.md
  const skillsDir = join(pluginRoot, 'skills')
  const skillNames = existsSync(skillsDir)
    ? readdirSync(skillsDir, { withFileTypes: true })
        .filter(d => d.isDirectory() && existsSync(join(skillsDir, d.name, 'SKILL.md')))
        .map(d => d.name)
        .sort()
    : []

  let metadataChars = manifestRaw.length
  const skills = []
  for (const skillName of skillNames) {
    const skillDir = join(skillsDir, skillName)
    const sourcePath = `plugins/${pluginDirName}/skills/${skillName}/SKILL.md`
    const fileUrl = `${FIRST_PARTY_GITHUB_BLOB_BASE}/${sourcePath}`
    const skillMd = readTextIfExists(join(skillDir, 'SKILL.md'))
    metadataChars += extractFrontmatterChars(skillMd, 400)
    const { fm, item } = buildMarkdownComponent(skillMd, skillName, sourcePath, fileUrl)
    const extraFilesCount = Math.max(countExtraFilesInDir(skillDir), countReferencedExtraFiles(item.bodyMarkdown))
    const fullItem = {
      name: fm.name || skillName,
      ...item
    }
    skills.push({
      ...fullItem,
      ...computeComponentCost(fullItem, { extraFilesCount })
    })
  }

  // DeepSeek Harness extension surfaces under com.deepseek.harness/
  const nsDir = join(pluginRoot, 'com.deepseek.harness')
  const commandNames = listMarkdownNames(join(nsDir, 'commands'))
  const commands = []
  for (const cmd of commandNames) {
    const sourcePath = `plugins/${pluginDirName}/com.deepseek.harness/commands/${cmd}.md`
    const fileUrl = `${FIRST_PARTY_GITHUB_BLOB_BASE}/${sourcePath}`
    const cmdMd = readTextIfExists(join(nsDir, 'commands', `${cmd}.md`))
    metadataChars += extractFrontmatterChars(cmdMd, 240) + cmd.length
    const { fm, item } = buildMarkdownComponent(cmdMd, cmd, sourcePath, fileUrl, {
      argumentHint: parseFrontmatter(cmdMd)['argument-hint'] || ''
    })
    const rawCmdName = (fm.name || cmd).replace(/^\//, '')
    const fullItem = {
      name: `/${rawCmdName}`,
      description: item.description,
      argumentHint: item.argumentHint,
      bodyMarkdown: item.bodyMarkdown,
      sourcePath: item.sourcePath,
      fileUrl: item.fileUrl
    }
    commands.push({
      ...fullItem,
      ...computeComponentCost(fullItem, { extraFilesCount: countReferencedExtraFiles(item.bodyMarkdown) })
    })
  }

  const agentNames = listMarkdownNames(join(nsDir, 'agents'))
  const agents = []
  for (const agent of agentNames) {
    const sourcePath = `plugins/${pluginDirName}/com.deepseek.harness/agents/${agent}.md`
    const fileUrl = `${FIRST_PARTY_GITHUB_BLOB_BASE}/${sourcePath}`
    const agentMd = readTextIfExists(join(nsDir, 'agents', `${agent}.md`))
    metadataChars += extractFrontmatterChars(agentMd, 240) + agent.length
    const { fm, item } = buildMarkdownComponent(agentMd, agent, sourcePath, fileUrl)
    const fullItem = {
      name: fm.name || agent,
      description: item.description,
      model: fm.model || '',
      bodyMarkdown: item.bodyMarkdown,
      sourcePath: item.sourcePath,
      fileUrl: item.fileUrl
    }
    agents.push({
      ...fullItem,
      ...computeComponentCost(fullItem, { extraFilesCount: countReferencedExtraFiles(item.bodyMarkdown) })
    })
  }

  // Output styles: manifest `outputStyles` or `output-styles/*.md`
  const outputStyles = []
  const seenStylePaths = new Set()
  const addStyleFile = (absPath, fallbackName) => {
    const resolved = resolve(absPath)
    if (!resolved.startsWith(`${resolve(pluginRoot)}/`) || !existsSync(resolved)) return
    const relFromRepo = resolved.slice(resolve(REPO_ROOT).length + 1).replace(/\\/g, '/')
    if (seenStylePaths.has(relFromRepo)) return
    seenStylePaths.add(relFromRepo)
    const styleMd = readTextIfExists(resolved)
    if (!styleMd.trim()) return
    metadataChars += extractFrontmatterChars(styleMd, 240) + fallbackName.length
    const fileUrl = `${FIRST_PARTY_GITHUB_BLOB_BASE}/${relFromRepo}`
    const { fm, item } = buildMarkdownComponent(styleMd, fallbackName, relFromRepo, fileUrl)
    const fullItem = {
      name: fm.name || fallbackName,
      description: item.description,
      bodyMarkdown: item.bodyMarkdown,
      sourcePath: item.sourcePath,
      fileUrl: item.fileUrl
    }
    outputStyles.push({
      ...fullItem,
      ...computeComponentCost(fullItem, { extraFilesCount: countReferencedExtraFiles(item.bodyMarkdown) })
    })
  }
  const collectStyleDir = dirPath => {
    if (!existsSync(dirPath)) return
    for (const entry of readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue
      const full = join(dirPath, entry.name)
      if (entry.isDirectory()) collectStyleDir(full)
      else if (entry.isFile() && entry.name.endsWith('.md') && !/^(?:readme|index)\.md$/i.test(entry.name)) {
        addStyleFile(full, entry.name.slice(0, -3))
      }
    }
  }
  const declaredStyles = manifest.outputStyles ?? manifest.extensions?.['com.deepseek.harness']?.outputStyles
  if (declaredStyles !== undefined) {
    const styleDecls = Array.isArray(declaredStyles) ? declaredStyles : [declaredStyles]
    for (const decl of styleDecls) {
      if (typeof decl === 'string') {
        const target = resolve(pluginRoot, decl)
        if (!target.startsWith(`${resolve(pluginRoot)}/`) || !existsSync(target)) continue
        if (target.endsWith('.md')) addStyleFile(target, target.split('/').pop().slice(0, -3))
        else collectStyleDir(target)
      } else if (decl && typeof decl === 'object' && !Array.isArray(decl)) {
        for (const [styleName, spec] of Object.entries(decl)) {
          if (!spec || typeof spec !== 'object') continue
          if (typeof spec.source === 'string') {
            addStyleFile(resolve(pluginRoot, spec.source), styleName)
          } else if (typeof spec.content === 'string') {
            const sourcePath = `plugins/${pluginDirName}/plugin.json`
            const fullItem = {
              name: styleName,
              description: String(spec.description || styleName),
              bodyMarkdown: spec.content.trim(),
              sourcePath,
              fileUrl: `${FIRST_PARTY_GITHUB_BLOB_BASE}/${sourcePath}`
            }
            outputStyles.push({
              ...fullItem,
              ...computeComponentCost(fullItem, { extraFilesCount: countReferencedExtraFiles(fullItem.bodyMarkdown) })
            })
          }
        }
      }
    }
  } else {
    collectStyleDir(join(pluginRoot, 'output-styles'))
    collectStyleDir(join(nsDir, 'output-styles'))
  }
  outputStyles.sort((a, b) => a.name.localeCompare(b.name))

  const hooksRaw = readFirstExistingText([join(nsDir, 'hooks', 'hooks.json'), join(nsDir, 'hooks.json'), join(pluginRoot, 'hooks', 'hooks.json'), join(pluginRoot, 'hooks.json')])
  const hooks = parseHookEntries(hooksRaw)
  metadataChars += hooksRaw.length

  const lspRaw = readFirstExistingText([join(nsDir, 'lsp.json'), join(nsDir, '.lsp.json'), join(pluginRoot, 'lsp.json'), join(pluginRoot, '.lsp.json')])
  const lsp = parseLspEntries(lspRaw)
  metadataChars += lspRaw.length

  const mcpRaw = readFirstExistingText([join(pluginRoot, 'mcp.json'), join(pluginRoot, '.mcp.json'), join(nsDir, 'mcp.json'), join(nsDir, '.mcp.json')])
  const mcp = parseMcpEntries(mcpRaw)
  metadataChars += mcpRaw.length

  const readmeRaw = readTextIfExists(join(pluginRoot, 'README.md'))
  const readmeMarkdown = readmeRaw ? readmeRaw.trim() : ''

  return {
    version: manifest.version ?? '0.1.0',
    license: manifest.license ?? 'MIT',
    keywords: Array.isArray(manifest.keywords) ? manifest.keywords.map(sanitizeTerminology) : [],
    ...(readmeMarkdown ? { readmeMarkdown } : {}),
    contextTokens: Math.max(120, Math.ceil(metadataChars / 4)),
    capabilities: {
      skills: skills.length,
      commands: commands.length,
      agents: agents.length,
      mcp: mcp.length,
      lsp: lsp.length,
      hooks: hooks.length,
      outputStyles: outputStyles.length
    },
    components: {
      skills,
      commands,
      agents,
      mcp,
      lsp,
      hooks,
      outputStyles
    }
  }
}

export function normalizeEntryType(rawType) {
  return VALID_ENTRY_TYPES.has(rawType) ? rawType : 'plugin'
}

export function normalizePluginSelector(entry, entryType) {
  if (entryType === 'marketplace' || entryType === 'directory') {
    return typeof entry.pluginSelector === 'string' ? entry.pluginSelector : ''
  }
  return entry.pluginSelector ?? entry.id
}

function clipComponentText(text, maxChars = 240) {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`
}

function normalizeComponentDedupeName(kind, rawName) {
  const trimmed = String(rawName ?? '').trim()
  if (!trimmed) return ''
  const noSlash = kind === 'commands' ? trimmed.replace(/^\/+/, '') : trimmed
  return noSlash.toLowerCase().replace(/\s+/g, ' ')
}

function recomputeComponentCounts(items) {
  const counts = Object.fromEntries(COMPONENT_KINDS.map(k => [k, 0]))
  for (const item of items) {
    if (item && counts[item.kind] !== undefined) {
      counts[item.kind] += 1
    }
  }
  return counts
}

export function enforceComponentsIndexBudget(indexObj, maxBytes = 1350 * 1024) {
  const clone = structuredClone(indexObj)
  const byteSize = obj => Buffer.byteLength(JSON.stringify(obj), 'utf8')
  const refreshSummary = () => {
    clone.totalComponents = clone.items.length
    clone.counts = recomputeComponentCounts(clone.items)
  }
  if (byteSize(clone) <= maxBytes) return clone

  // Stage 1: cap oversized bodies at 4 KiB
  for (const item of clone.items) {
    if (typeof item.bodyMarkdown === 'string' && Buffer.byteLength(item.bodyMarkdown, 'utf8') > 4096) {
      item.bodyMarkdown = `${truncateUtf8Bytes(item.bodyMarkdown, 4096).text}\n\n[...]`
      item.bodyTruncated = true
    }
    if (typeof item.bodyMarkdownZh === 'string' && Buffer.byteLength(item.bodyMarkdownZh, 'utf8') > 4096) {
      item.bodyMarkdownZh = `${truncateUtf8Bytes(item.bodyMarkdownZh, 4096).text}\n\n[...]`
      item.bodyTruncated = true
    }
  }
  if (byteSize(clone) <= maxBytes) return clone

  // Stage 2: drop bodies on non-first-party items first (longest bodies first), then remaining items
  const bodyItems = clone.items
    .filter(it => typeof it.bodyMarkdown === 'string' || typeof it.bodyMarkdownZh === 'string')
    .sort((a, b) => {
      if (Boolean(a.firstParty) !== Boolean(b.firstParty)) return a.firstParty ? 1 : -1
      const lenA = (a.bodyMarkdown?.length ?? 0) + (a.bodyMarkdownZh?.length ?? 0)
      const lenB = (b.bodyMarkdown?.length ?? 0) + (b.bodyMarkdownZh?.length ?? 0)
      return lenB - lenA
    })
  for (const item of bodyItems) {
    delete item.bodyMarkdown
    delete item.bodyMarkdownZh
    delete item.bodyTruncated
    item.lazyBody = true
    if (byteSize(clone) <= maxBytes) return clone
  }

  // Stage 3: trim alternatives list length to top 5 while preserving pluginsCount
  for (const item of clone.items) {
    if (Array.isArray(item.alternatives) && item.alternatives.length > 5) {
      item.alternatives = item.alternatives.slice(0, 5)
    }
  }
  if (byteSize(clone) <= maxBytes) return clone

  // Stage 4: drop lowest-priority non-first-party entries until under budget
  while (clone.items.length > 0 && byteSize(clone) > maxBytes) {
    const dropIdx = clone.items.findLastIndex(it => !it.firstParty)
    if (dropIdx === -1) clone.items.pop()
    else clone.items.splice(dropIdx, 1)
  }
  refreshSummary()
  return clone
}

/**
 * Build a cross-repository deduplicated index covering all 7 component kinds
 * (`skills`, `agents`, `commands`, `mcp`, `hooks`, `lsp`, `outputStyles`) with 3-stage cost.
 */
export function buildComponentsIndex(entries, docsById = null, { generatedAt = new Date().toISOString().slice(0, 10), maxBytes = 1350 * 1024, omitBodies = false } = {}) {
  const groups = new Map()

  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || entry.enabled === false) continue
    const pluginId = String(entry.entryId || entry.id || '')
    if (!pluginId) continue
    const doc = docsById instanceof Map ? docsById.get(pluginId) : docsById?.[pluginId]
    const compObj = doc?.components ?? entry.components ?? {}

    for (const kind of COMPONENT_KINDS) {
      const list = Array.isArray(compObj[kind]) ? compObj[kind] : []
      for (const rawItem of list) {
        if (!rawItem || typeof rawItem !== 'object' || !rawItem.name) continue
        const normName = normalizeComponentDedupeName(kind, rawItem.name)
        if (!normName) continue
        const key = `${kind}:${normName}`
        const cost = computeComponentCost(rawItem)
        const rawBody = typeof rawItem.bodyMarkdown === 'string' && !PLACEHOLDER_LEAK_RE.test(rawItem.bodyMarkdown) ? sanitizeTerminology(rawItem.bodyMarkdown) : ''
        const rawBodyZh = typeof rawItem.bodyMarkdownZh === 'string' && !PLACEHOLDER_LEAK_RE.test(rawItem.bodyMarkdownZh) ? sanitizeTerminology(rawItem.bodyMarkdownZh) : ''
        const rawDesc = clipComponentText(sanitizeTerminology(rawItem.description || entry.summary?.en || rawItem.name))
        const rawDescZh =
          typeof rawItem.descriptionZh === 'string' && rawItem.descriptionZh.trim() && !PLACEHOLDER_LEAK_RE.test(rawItem.descriptionZh)
            ? clipComponentText(sanitizeTerminology(rawItem.descriptionZh))
            : ''
        const hasBody = Boolean(rawBody.trim()) || Boolean(rawItem.hasBody)
        const lazyBody = Boolean(rawItem.lazyBody) || !rawBody.trim()

        const impl = {
          pluginId,
          pluginName: String(entry.name || pluginId),
          author: String(entry.author || ''),
          stars: Number(entry.stars) || 0,
          firstParty: Boolean(entry.firstParty),
          sourcePath: String(rawItem.sourcePath || ''),
          fileUrl: String(rawItem.fileUrl || entry.repoUrl || ''),
          alwaysTokens: cost.alwaysTokens,
          invokeTokens: cost.invokeTokens,
          extraFilesCount: cost.extraFilesCount,
          description: rawDesc,
          ...(rawDescZh ? { descriptionZh: rawDescZh } : {}),
          hasBody,
          lazyBody,
          _rawName: String(rawItem.name),
          _argumentHint: rawItem.argumentHint ? String(rawItem.argumentHint) : '',
          _model: rawItem.model ? String(rawItem.model) : '',
          _bodyMarkdown: rawBody,
          _bodyMarkdownZh: rawBodyZh
        }

        if (!groups.has(key)) groups.set(key, [])
        const arr = groups.get(key)
        if (!arr.some(existing => existing.pluginId === impl.pluginId && existing.sourcePath === impl.sourcePath)) {
          arr.push(impl)
        }
      }
    }
  }

  const items = []
  for (const [key, impls] of groups) {
    const colonIdx = key.indexOf(':')
    const kind = key.slice(0, colonIdx)
    impls.sort((a, b) => {
      if (a.firstParty !== b.firstParty) return a.firstParty ? -1 : 1
      const bodyA = Boolean(a._bodyMarkdown) && !a.lazyBody
      const bodyB = Boolean(b._bodyMarkdown) && !b.lazyBody
      if (bodyA !== bodyB) return bodyA ? -1 : 1
      if (Boolean(a.descriptionZh) !== Boolean(b.descriptionZh)) return a.descriptionZh ? -1 : 1
      if (b.stars !== a.stars) return b.stars - a.stars
      return a.pluginId.localeCompare(b.pluginId)
    })

    const primary = impls[0]
    const uniquePlugins = new Set(impls.map(x => x.pluginId))
    const alternatives = impls.slice(0, 15).map(x => ({
      pluginId: x.pluginId,
      pluginName: x.pluginName,
      author: x.author,
      stars: x.stars,
      sourcePath: x.sourcePath,
      fileUrl: x.fileUrl,
      alwaysTokens: x.alwaysTokens,
      invokeTokens: x.invokeTokens,
      extraFilesCount: x.extraFilesCount,
      description: x.description,
      ...(x.descriptionZh ? { descriptionZh: x.descriptionZh } : {}),
      hasBody: x.hasBody,
      lazyBody: x.lazyBody
    }))

    items.push({
      id: key,
      kind,
      name: primary._rawName,
      firstParty: primary.firstParty,
      stars: primary.stars,
      pluginsCount: uniquePlugins.size,
      primaryPluginId: primary.pluginId,
      primaryPluginName: primary.pluginName,
      description: primary.description,
      ...(primary.descriptionZh ? { descriptionZh: primary.descriptionZh } : {}),
      alwaysTokens: primary.alwaysTokens,
      invokeTokens: primary.invokeTokens,
      extraFilesCount: primary.extraFilesCount,
      ...(primary._argumentHint ? { argumentHint: primary._argumentHint } : {}),
      ...(primary._model ? { model: primary._model } : {}),
      hasBody: primary.hasBody,
      lazyBody: omitBodies ? true : primary.lazyBody,
      ...(!omitBodies && primary._bodyMarkdown ? { bodyMarkdown: primary._bodyMarkdown } : {}),
      ...(!omitBodies && primary._bodyMarkdownZh ? { bodyMarkdownZh: primary._bodyMarkdownZh } : {}),
      alternatives
    })
  }

  items.sort((a, b) => {
    if (a.firstParty !== b.firstParty) return a.firstParty ? -1 : 1
    if (b.pluginsCount !== a.pluginsCount) return b.pluginsCount - a.pluginsCount
    if (b.stars !== a.stars) return b.stars - a.stars
    const kc = a.kind.localeCompare(b.kind)
    return kc !== 0 ? kc : a.name.localeCompare(b.name)
  })

  const rawIndex = {
    schemaVersion: '1.0.0',
    generatedAt,
    totalComponents: items.length,
    counts: recomputeComponentCounts(items),
    items
  }
  return enforceComponentsIndexBudget(rawIndex, maxBytes)
}

export function build() {
  const sources = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'))
  if (!Array.isArray(sources.entries)) {
    throw new Error('sources.json must define an "entries" array')
  }
  const firstPartyTranslations = loadFirstPartyTranslations()

  const enrichedEntries = sources.entries.map(rawEntry => {
    const entry = sanitizeValue(rawEntry)
    const entryType = normalizeEntryType(entry.entryType)
    const pluginSelector = normalizePluginSelector(entry, entryType)
    if (!entry.firstParty) {
      return {
        ...entry,
        entryId: entry.id,
        entryType,
        pluginSelector,
        contextTokens: typeof entry.contextTokens === 'number' ? entry.contextTokens : estimateExternalContextTokens(entry),
        riskTier: computeRiskTier(entry.capabilities),
        distribution: computeDistribution(entry)
      }
    }
    const scanned = attachFirstPartyTranslations(scanFirstPartyPlugin(entry.id), firstPartyTranslations)
    return {
      ...entry,
      entryId: entry.id,
      entryType,
      pluginSelector,
      version: scanned.version,
      license: scanned.license,
      ...(scanned.readmeMarkdown ? { readmeMarkdown: scanned.readmeMarkdown } : {}),
      ...(scanned.readmeMarkdownZh ? { readmeMarkdownZh: scanned.readmeMarkdownZh } : {}),
      capabilities: scanned.capabilities,
      components: scanned.components,
      contextTokens: scanned.contextTokens,
      riskTier: computeRiskTier(scanned.capabilities),
      distribution: computeDistribution(entry),
      tags: [...new Set([...(entry.tags ?? []), ...scanned.keywords])]
    }
  })

  const entryMap = new Map(enrichedEntries.map(e => [e.id, e]))
  const stacks = (Array.isArray(sources.stacks) ? sources.stacks : []).map(rawStack => {
    const stack = sanitizeValue(rawStack)
    const validPluginIds = (Array.isArray(stack.pluginIds) ? stack.pluginIds : []).filter(id => entryMap.has(id))
    const totalTokens = validPluginIds.reduce((sum, id) => sum + (entryMap.get(id)?.contextTokens ?? 0), 0)
    return {
      ...stack,
      pluginIds: validPluginIds,
      totalTokens
    }
  })

  // Representative offline non-first-party components for local fallback when ToolBay KV is unreachable
  const offlineDocsFallback = new Map([
    [
      'upstash-context7',
      {
        components: {
          mcp: [
            {
              name: 'context7',
              description: 'https://mcp.context7.com/mcp/oauth',
              descriptionZh: 'Context7 实时开发文档连接器',
              bodyMarkdown: 'https://mcp.context7.com/mcp/oauth',
              sourcePath: 'plugins/agent-plugins/context7/mcp.json',
              fileUrl: 'https://github.com/upstash/context7/blob/master/plugins/agent-plugins/context7/mcp.json'
            }
          ]
        }
      }
    ],
    [
      'microsoft-playwright-mcp',
      {
        components: {
          mcp: [
            {
              name: 'playwright',
              description: 'npx @playwright/mcp@latest',
              descriptionZh: 'Playwright 浏览器自动化与端到端测试连接器',
              bodyMarkdown: 'npx @playwright/mcp@latest',
              sourcePath: 'README.md',
              fileUrl: 'https://github.com/microsoft/playwright-mcp'
            }
          ]
        }
      }
    ],
    [
      'vercel-plugin',
      {
        components: {
          mcp: [
            {
              name: 'vercel',
              description: 'https://mcp.vercel.com',
              descriptionZh: 'Vercel 平台与部署连接器',
              bodyMarkdown: 'https://mcp.vercel.com',
              sourcePath: '.mcp.json',
              fileUrl: 'https://github.com/vercel/vercel-plugin/blob/main/.mcp.json'
            }
          ],
          hooks: [
            {
              name: 'SessionStart',
              description: 'SessionStart hook (1 matcher)',
              descriptionZh: 'SessionStart 会话启动钩子（1 个匹配器）',
              bodyMarkdown: 'SessionStart hook (1 matcher)',
              sourcePath: 'hooks/hooks.json',
              fileUrl: 'https://github.com/vercel/vercel-plugin/blob/main/hooks/hooks.json'
            },
            {
              name: 'PostToolUse',
              description: 'PostToolUse hook (1 matcher)',
              descriptionZh: 'PostToolUse 工具调用后钩子（1 个匹配器）',
              bodyMarkdown: 'PostToolUse hook (1 matcher)',
              sourcePath: 'hooks/hooks.json',
              fileUrl: 'https://github.com/vercel/vercel-plugin/blob/main/hooks/hooks.json'
            }
          ]
        }
      }
    ],
    [
      'obra-superpowers',
      {
        components: {
          hooks: [
            {
              name: 'SessionStart',
              description: 'SessionStart hook (1 matcher)',
              descriptionZh: 'Superpowers 会话启动钩子（1 个匹配器）',
              bodyMarkdown: 'SessionStart hook (1 matcher)',
              sourcePath: 'hooks/hooks.json',
              fileUrl: 'https://github.com/obra/superpowers/blob/main/hooks/hooks.json'
            }
          ]
        }
      }
    ],
    [
      'claude-plugins-official',
      {
        components: {
          mcp: [
            {
              name: 'context7',
              description: 'https://mcp.context7.com/mcp?client=claude-code-plugin',
              descriptionZh: 'Context7 实时文档连接器（官方目录）',
              bodyMarkdown: 'https://mcp.context7.com/mcp?client=claude-code-plugin',
              sourcePath: 'external_plugins/context7/.mcp.json',
              fileUrl: 'https://github.com/anthropics/claude-plugins-official/blob/main/external_plugins/context7/.mcp.json'
            }
          ],
          hooks: [
            {
              name: 'PermissionRequest',
              description: 'PermissionRequest hook (1 matcher)',
              descriptionZh: 'PermissionRequest 权限拦截钩子（1 个匹配器）',
              bodyMarkdown: 'PermissionRequest hook (1 matcher)',
              sourcePath: 'plugins/claude-security/hooks/hooks.json',
              fileUrl: 'https://github.com/anthropics/claude-plugins-official/blob/main/plugins/claude-security/hooks/hooks.json'
            }
          ],
          lsp: [
            {
              name: 'clangd',
              description: 'clangd --background-index',
              descriptionZh: 'C/C++ clangd 语言引擎（--background-index）',
              bodyMarkdown: 'clangd --background-index — Extensions: .c, .h, .cpp, .cc, .cxx, .hpp, .hxx',
              sourcePath: 'plugins/clangd-lsp/.claude-plugin/plugin.json',
              fileUrl: 'https://github.com/anthropics/claude-plugins-official/blob/main/plugins/clangd-lsp/.claude-plugin/plugin.json'
            }
          ]
        }
      }
    ]
  ])

  const generatedAt = new Date().toISOString().slice(0, 10)
  const componentsIndex = buildComponentsIndex(enrichedEntries, offlineDocsFallback, {
    generatedAt,
    maxBytes: 180 * 1024,
    omitBodies: true
  })

  const catalog = {
    schemaVersion: '3.0.0',
    generatedAt,
    totalEntries: enrichedEntries.length,
    stacks,
    entries: enrichedEntries,
    componentsIndex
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
    console.log(
      `  - [first-party] ${e.id}@${e.version}: skills=${c.skills}, commands=${c.commands}, agents=${c.agents}, mcp=${c.mcp}, lsp=${c.lsp}, hooks=${c.hooks}, outputStyles=${c.outputStyles ?? 0}`
    )
  }
  console.log(`Embedded offline componentsIndex: ${componentsIndex.totalComponents} items (${Buffer.byteLength(JSON.stringify(componentsIndex), 'utf8')} bytes)`)
  console.log(`Wrote ${catalogOutPath} (${Buffer.byteLength(catalogJson, 'utf8') + 1} bytes)`)
  console.log(`Wrote ${htmlOutPath} (${Buffer.byteLength(outputHtml, 'utf8')} bytes)`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build()
}
