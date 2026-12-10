#!/usr/bin/env node
/**
 * Automated ingestion tool for apps/online-market/sources.json.
 *
 * Supports:
 *   --url <https://github.com/owner/repo> [--branch <branch>] [--dry-run] [--build]
 *   --from-toolbay <submissions.json> [--dry-run] [--build]
 *   --self-test
 *
 * Automatically normalizes HTTPS repo URLs, rejects duplicates/unsafe protocols,
 * inspects GitHub trees for dialect & capability counts, and writes curated records
 * conforming to terminology-spec.md.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_DIR = dirname(fileURLToPath(import.meta.url))
const SOURCES_PATH = join(APP_DIR, 'sources.json')

/** Normalize a Git repository URL for duplicate detection. */
export function canonicalRepoUrl(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase()
}

/** Validate an HTTPS Git URL and extract `{ owner, repo, url }` or null. */
export function parseHttpsGitRepo(raw) {
  const trimmed = String(raw ?? '').trim()
  if (!/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) return null
  let u
  try {
    u = new URL(trimmed)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return null
  const segs = u.pathname.split('/').filter(Boolean)
  const owner = segs[0] ?? ''
  const repo = (segs[1] ?? '').replace(/\.git$/i, '')
  if (!owner || !repo || segs.some(s => s === '..')) return null
  return { owner, repo, url: trimmed.replace(/\/+$/, '') }
}

/** Infer primary dialect and capability counts from a repository file list. */
export function classifyTreePaths(paths) {
  const normalized = paths.map(p => String(p).replace(/^\/+/, ''))
  const has = exact => normalized.includes(exact)
  const starts = prefix => normalized.some(p => p.startsWith(prefix))

  let dialect = 'skill-collection'
  if (has('plugin.json') || has('com.deepseek.harness/lsp.json')) dialect = 'agent-plugins'
  else if (has('.claude-plugin/plugin.json') || has('.claude-plugin/marketplace.json')) dialect = 'claude-code'
  else if (has('.codex-plugin/plugin.json')) dialect = 'codex'
  else if (has('.cursor-plugin/plugin.json')) dialect = 'cursor'
  else if (has('.kimi-plugin/plugin.json')) dialect = 'kimi'
  else if (has('.plugin/plugin.json')) dialect = 'universal'
  else if (has('.zcode-plugin/plugin.json')) dialect = 'zcode'
  else if (has('.qoder-plugin/plugin.json')) dialect = 'qoder'
  else if (has('.github/plugin/marketplace.json')) dialect = 'github-copilot'
  else if (has('.mcp.json') || has('mcp.json')) dialect = 'mcp'

  const skillDirs = new Set()
  const commandFiles = new Set()
  const agentFiles = new Set()
  for (const p of normalized) {
    const sm = /^(?:.*\/)?skills\/([^/]+)\/SKILL\.md$/i.exec(p)
    if (sm) skillDirs.add(sm[1])
    const cm = /^(?:.*\/)?commands\/([^/]+)\.md$/i.exec(p)
    if (cm) commandFiles.add(cm[1])
    const am = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
    if (am) agentFiles.add(am[1])
  }

  return {
    dialect,
    capabilities: {
      skills: skillDirs.size,
      commands: commandFiles.size,
      agents: agentFiles.size,
      mcp: has('.mcp.json') || has('mcp.json') || normalized.some(p => p.endsWith('/mcp.json')) ? 1 : 0,
      lsp: has('com.deepseek.harness/lsp.json') || has('.lsp.json') || has('lsp.json') ? 1 : 0,
      hooks: starts('hooks/') || has('com.deepseek.harness/hooks/hooks.json') ? 1 : 0
    }
  }
}

function makeSlug(owner, repo, usedIds) {
  const base = `${owner}-${repo}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  if (!usedIds.has(base)) return base
  let n = 2
  while (usedIds.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

async function fetchGitHubInfo(owner, repo, branchHint) {
  const headers = { 'user-agent': 'dsh-online-market-ingest', accept: 'application/vnd.github+json' }
  const repoResp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers })
  if (!repoResp.ok) throw new Error(`GitHub repo lookup failed (${repoResp.status}) for ${owner}/${repo}`)
  const repoMeta = await repoResp.json()
  const ref = branchHint || repoMeta.default_branch || 'main'
  const treeResp = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, { headers })
  const paths = treeResp.ok ? ((await treeResp.json()).tree ?? []).map(node => node.path).filter(Boolean) : []
  return {
    description: repoMeta.description || `${owner}/${repo}`,
    updatedAt: String(repoMeta.pushed_at ?? new Date().toISOString()).slice(0, 10),
    topics: Array.isArray(repoMeta.topics) ? repoMeta.topics.slice(0, 6) : [],
    branch: ref,
    paths
  }
}

/** Convert exported ToolBay `submissions` rows into deduplicated `sources.json` candidate records. */
export function ingestToolBayRows(rows, existingEntries) {
  const knownUrls = new Set(existingEntries.map(e => canonicalRepoUrl(e.sourceUrl || e.repoUrl)))
  const usedIds = new Set(existingEntries.map(e => e.id))
  const added = []
  const skipped = []

  for (const raw of rows) {
    const row = raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object' ? raw.data : raw
    const parsed = parseHttpsGitRepo(row?.repoUrl || row?.canonicalUrl || '')
    if (!parsed) {
      skipped.push({ reason: 'invalid-url', url: String(row?.repoUrl ?? '') })
      continue
    }
    const canon = canonicalRepoUrl(parsed.url)
    if (knownUrls.has(canon)) {
      skipped.push({ reason: 'duplicate', url: parsed.url })
      continue
    }
    knownUrls.add(canon)
    const id = makeSlug(parsed.owner, parsed.repo, usedIds)
    usedIds.add(id)
    const capMap = { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 }
    if (Array.isArray(row?.capabilities)) {
      for (const cap of row.capabilities) {
        if (Object.prototype.hasOwnProperty.call(capMap, cap)) capMap[cap] = 1
      }
    }
    const enName = String(row?.nameEn || parsed.repo).trim()
    const enSum = String(row?.summaryEn || `${parsed.owner}/${parsed.repo} community submitted repository.`).trim()
    const zhSum = String(row?.summaryZh || enSum).trim()
    added.push({
      id,
      name: enName,
      author: parsed.owner,
      dialect: row?.dialect && row.dialect !== 'auto' ? String(row.dialect) : 'skill-collection',
      dialects: [row?.dialect && row.dialect !== 'auto' ? String(row.dialect) : 'skill-collection'],
      repoUrl: parsed.url,
      sourceUrl: parsed.url,
      ...(row?.branch ? { branch: String(row.branch).trim() } : {}),
      pluginSelector: enName,
      categories: [String(row?.category || 'coding')],
      tags: ['community', parsed.owner.toLowerCase()],
      capabilities: capMap,
      updatedAt: String(row?.submittedAt || new Date().toISOString()).slice(0, 10),
      communitySubmitted: true,
      summary: { zh: zhSum, en: enSum, ja: enSum },
      description: { zh: zhSum, en: enSum, ja: enSum },
      highlights: { zh: [], en: [] }
    })
  }
  return { added, skipped }
}

function option(argv, name) {
  const idx = argv.indexOf(`--${name}`)
  return idx === -1 || argv[idx + 1] === undefined ? undefined : argv[idx + 1]
}

function runSelfTest() {
  const okUrl = parseHttpsGitRepo('https://github.com/obra/superpowers.git')
  const badUrl = parseHttpsGitRepo('http://github.com/obra/superpowers')
  const tree = classifyTreePaths(['plugin.json', 'skills/tdd/SKILL.md', 'skills/debug/SKILL.md', 'com.deepseek.harness/commands/review.md', 'com.deepseek.harness/lsp.json'])
  const { added, skipped } = ingestToolBayRows(
    [
      { data: { repoUrl: 'https://github.com/obra/superpowers', nameEn: 'superpowers', summaryEn: 'dup' } },
      { data: { repoUrl: 'http://bad.example.com/a/b', nameEn: 'bad', summaryEn: 'bad' } },
      {
        data: {
          repoUrl: 'https://github.com/community-org/new-mcp-pack',
          nameEn: 'new-mcp-pack',
          nameZh: '新连接器包',
          summaryEn: 'Helpful MCP collection',
          summaryZh: '实用连接器集合',
          capabilities: ['mcp', 'skills'],
          category: 'mcp'
        }
      }
    ],
    [{ id: 'obra-superpowers', sourceUrl: 'https://github.com/obra/superpowers', repoUrl: 'https://github.com/obra/superpowers' }]
  )
  const checks = [
    okUrl !== null && okUrl.owner === 'obra' && okUrl.repo === 'superpowers',
    badUrl === null,
    canonicalRepoUrl('https://GitHub.com/A/B.git/') === 'https://github.com/a/b',
    tree.dialect === 'agent-plugins' && tree.capabilities.skills === 2 && tree.capabilities.commands === 1 && tree.capabilities.lsp === 1,
    added.length === 1 && added[0].id === 'community-org-new-mcp-pack' && added[0].capabilities.mcp === 1 && added[0].summary.ja === 'Helpful MCP collection',
    skipped.length === 2 && skipped[0].reason === 'duplicate' && skipped[1].reason === 'invalid-url'
  ]
  if (!checks.every(Boolean)) {
    console.error('ingest.mjs self-test: failed', checks)
    process.exit(1)
  }
  console.log('ingest.mjs self-test: ok (6 assertions)')
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--self-test')) {
    runSelfTest()
    return
  }

  const sources = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'))
  const dryRun = argv.includes('--dry-run')
  const shouldBuild = argv.includes('--build')
  const fromToolBayPath = option(argv, 'from-toolbay')
  const urlArg = option(argv, 'url')
  const branchArg = option(argv, 'branch')

  if (!fromToolBayPath && !urlArg) {
    console.error('Usage: node apps/online-market/ingest.mjs --url <https://github.com/owner/repo> | --from-toolbay <file.json> | --self-test')
    process.exit(2)
  }

  let added = []
  let skipped = []

  if (fromToolBayPath) {
    const raw = JSON.parse(readFileSync(fromToolBayPath, 'utf8'))
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw.rows) ? raw.rows : Array.isArray(raw.data) ? raw.data : []
    ;({ added, skipped } = ingestToolBayRows(rows, sources.entries))
  } else if (urlArg) {
    const parsed = parseHttpsGitRepo(urlArg)
    if (!parsed) throw new Error(`Invalid https:// repository URL: ${urlArg}`)
    const canon = canonicalRepoUrl(parsed.url)
    if (sources.entries.some(e => canonicalRepoUrl(e.sourceUrl || e.repoUrl) === canon)) {
      skipped.push({ reason: 'duplicate', url: parsed.url })
    } else {
      const gh = await fetchGitHubInfo(parsed.owner, parsed.repo, branchArg)
      const classified = classifyTreePaths(gh.paths)
      const usedIds = new Set(sources.entries.map(e => e.id))
      const id = makeSlug(parsed.owner, parsed.repo, usedIds)
      added.push({
        id,
        name: parsed.repo,
        author: parsed.owner,
        dialect: classified.dialect,
        dialects: [classified.dialect],
        repoUrl: parsed.url,
        sourceUrl: parsed.url,
        ...(branchArg ? { branch: branchArg } : {}),
        pluginSelector: parsed.repo,
        categories: [classified.capabilities.mcp > 0 && classified.capabilities.skills === 0 ? 'mcp' : 'coding'],
        tags: [parsed.owner.toLowerCase(), ...gh.topics],
        capabilities: classified.capabilities,
        updatedAt: gh.updatedAt,
        summary: { zh: gh.description, en: gh.description, ja: gh.description },
        description: { zh: gh.description, en: gh.description, ja: gh.description },
        highlights: { zh: [], en: [] }
      })
    }
  }

  console.log(`ingest: ${added.length} added, ${skipped.length} skipped${dryRun ? ' (dry-run)' : ''}`)
  for (const item of added) console.log(`  + ${item.id} (${item.dialect}) -> ${item.repoUrl}`)
  for (const item of skipped) console.log(`  - skipped [${item.reason}]: ${item.url}`)

  if (!dryRun && added.length > 0) {
    sources.entries.push(...added)
    writeFileSync(SOURCES_PATH, `${JSON.stringify(sources, null, 2)}\n`)
    if (shouldBuild) {
      execFileSync(process.execPath, [join(APP_DIR, 'build.mjs')], { stdio: 'inherit' })
      execFileSync(process.execPath, [join(APP_DIR, 'verify.mjs')], { stdio: 'inherit' })
    }
  }
}

try {
  await main()
} catch (error) {
  console.error('ingest failed:', error?.message ?? error)
  process.exit(1)
}
