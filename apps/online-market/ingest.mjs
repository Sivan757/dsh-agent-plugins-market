#!/usr/bin/env node
/**
 * Automated ingestion tool for apps/online-market/sources.json.
 *
 * Supports:
 *   --url <https://github.com/owner/repo> [--branch <branch>] [--dry-run] [--build]
 *   --archive <https://.../plugin.zip> --version <ver> [--package-id <id>] [--sha256 <hex>] [--changelog "..."] [--dry-run] [--build]
 *   --from-toolbay <submissions.json> [--dry-run] [--build]
 *   --self-test
 *
 * Automatically normalizes HTTPS repo URLs, rejects duplicates/unsafe protocols,
 * inspects GitHub trees for dialect & capability counts, and writes curated records
 * conforming to terminology-spec.md.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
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

/** Validate an HTTPS archive URL (`.zip`, `.tar.gz`, `.tgz`, or `.tar`) and return `{ url, fileName }` or null. */
export function parseHttpsArchiveUrl(raw) {
  const parsed = parseHttpsGitRepo(raw)
  if (parsed === null) {
    // Allow deep archive asset URLs such as single-segment hosts or paths > 2 segments too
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
    if (segs.length === 0 || segs.some(s => s === '..')) return null
    if (!/\.(zip|tar\.gz|tgz|tar)$/i.test(u.pathname)) return null
    return { url: trimmed.replace(/\/+$/, ''), fileName: segs[segs.length - 1] }
  }
  const u = new URL(parsed.url)
  if (!/\.(zip|tar\.gz|tgz|tar)$/i.test(u.pathname)) return null
  const segs = u.pathname.split('/').filter(Boolean)
  return { url: parsed.url, fileName: segs[segs.length - 1] }
}

/** Validate an optional 64-char hex SHA-256 digest (`''` if omitted, `null` if invalid). */
export function validateSha256(raw) {
  const val = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (val === '') return ''
  return /^[0-9a-f]{64}$/.test(val) ? val : null
}

/** Validate a version string (`null` if missing or unsafe). */
export function validateVersion(raw) {
  const val = String(raw ?? '').trim()
  if (val === '' || val.length > 64 || val.includes('..')) return null
  return /^[A-Za-z0-9._+-]+$/.test(val) ? val : null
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
    if (cm && !/^(?:readme|index)$/i.test(cm[1])) commandFiles.add(cm[1])
    const am = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
    if (am && !/^(?:readme|index)$/i.test(am[1])) agentFiles.add(am[1])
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

/** Convert exported ToolBay `submissions` rows into deduplicated `sources.json` candidate records and version updates. */
export function ingestToolBayRows(rows, existingEntries) {
  const knownUrls = new Set(existingEntries.map(e => canonicalRepoUrl(e.sourceUrl || e.repoUrl)))
  const byId = new Map(existingEntries.map(e => [e.id, e]))
  const usedIds = new Set(existingEntries.map(e => e.id))
  const added = []
  const updated = []
  const skipped = []

  const normalizeCaps = rawCaps => {
    const capMap = { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 }
    if (Array.isArray(rawCaps)) {
      for (const cap of rawCaps) {
        if (Object.prototype.hasOwnProperty.call(capMap, cap)) capMap[cap] = 1
      }
    }
    return capMap
  }

  for (const raw of rows) {
    const row = raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object' ? raw.data : raw
    const isArchive = row?.sourceKind === 'archive' || row?.submissionType === 'archive_new' || row?.submissionType === 'archive_release'

    if (isArchive) {
      const archParsed = parseHttpsArchiveUrl(row?.archiveUrl || row?.repoUrl || row?.canonicalUrl || '')
      if (!archParsed) {
        skipped.push({ reason: 'invalid-archive-url', url: String(row?.archiveUrl ?? row?.repoUrl ?? '') })
        continue
      }
      const version = validateVersion(row?.version)
      if (!version) {
        skipped.push({ reason: 'invalid-version', url: archParsed.url })
        continue
      }
      const sha256 = validateSha256(row?.sha256)
      if (sha256 === null) {
        skipped.push({ reason: 'invalid-sha256', url: archParsed.url })
        continue
      }
      const canon = canonicalRepoUrl(archParsed.url)
      if (knownUrls.has(canon)) {
        skipped.push({ reason: 'duplicate', url: archParsed.url })
        continue
      }
      const releasedAt = String(row?.submittedAt || new Date().toISOString()).slice(0, 10)
      const changelog = String(row?.changelog || '').trim()
      const pkgId = String(row?.packageId || '')
        .trim()
        .toLowerCase()
      const target = pkgId ? (byId.get(pkgId) ?? added.find(e => e.id === pkgId)) : undefined

      if (target) {
        if (!Array.isArray(target.versions)) target.versions = []
        if (target.versions.some(v => v.version === version)) {
          skipped.push({ reason: 'duplicate-version', url: `${target.id}@${version}` })
          continue
        }
        knownUrls.add(canon)
        target.sourceKind = 'archive'
        target.version = version
        target.sourceUrl = archParsed.url
        target.repoUrl = archParsed.url
        target.updatedAt = releasedAt
        if (sha256) target.sha256 = sha256
        target.versions.unshift({
          version,
          archiveUrl: archParsed.url,
          ...(sha256 ? { sha256 } : {}),
          releasedAt,
          ...(changelog ? { changelog } : {})
        })
        updated.push({ id: target.id, version, url: archParsed.url })
        continue
      }

      if (row?.submissionType === 'archive_release') {
        skipped.push({ reason: 'unknown-package', url: pkgId || archParsed.url })
        continue
      }

      knownUrls.add(canon)
      const baseSlug = (pkgId || String(row?.nameEn || archParsed.fileName.replace(/\.(zip|tar\.gz|tgz|tar)$/i, '')))
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)
      let id = baseSlug || 'archive-plugin'
      let suffix = 2
      while (usedIds.has(id)) {
        id = `${baseSlug || 'archive-plugin'}-${suffix}`
        suffix += 1
      }
      usedIds.add(id)
      const enName = String(row?.nameEn || id).trim()
      const enSum = String(row?.summaryEn || changelog || `${enName} archive plugin v${version}.`).trim()
      const zhSum = String(row?.summaryZh || enSum).trim()
      const releaseItem = {
        version,
        archiveUrl: archParsed.url,
        ...(sha256 ? { sha256 } : {}),
        releasedAt,
        ...(changelog ? { changelog } : {})
      }
      const record = {
        id,
        name: enName,
        author: String(row?.submitter || 'community').trim() || 'community',
        sourceKind: 'archive',
        version,
        ...(sha256 ? { sha256 } : {}),
        dialect: row?.dialect && row.dialect !== 'auto' ? String(row.dialect) : 'skill-collection',
        dialects: [row?.dialect && row.dialect !== 'auto' ? String(row.dialect) : 'skill-collection'],
        repoUrl: archParsed.url,
        sourceUrl: archParsed.url,
        pluginSelector: enName,
        categories: [String(row?.category || 'coding')],
        tags: ['community', 'archive'],
        capabilities: normalizeCaps(row?.capabilities),
        updatedAt: releasedAt,
        communitySubmitted: true,
        versions: [releaseItem],
        summary: { zh: zhSum, en: enSum, ja: enSum },
        description: { zh: zhSum, en: enSum, ja: enSum },
        highlights: { zh: [], en: [] }
      }
      added.push(record)
      byId.set(id, record)
      continue
    }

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
      capabilities: normalizeCaps(row?.capabilities),
      updatedAt: String(row?.submittedAt || new Date().toISOString()).slice(0, 10),
      communitySubmitted: true,
      summary: { zh: zhSum, en: enSum, ja: enSum },
      description: { zh: zhSum, en: enSum, ja: enSum },
      highlights: { zh: [], en: [] }
    })
  }
  return { added, updated, skipped }
}

function option(argv, name) {
  const idx = argv.indexOf(`--${name}`)
  return idx === -1 || argv[idx + 1] === undefined ? undefined : argv[idx + 1]
}

function runSelfTest() {
  const okUrl = parseHttpsGitRepo('https://github.com/obra/superpowers.git')
  const badUrl = parseHttpsGitRepo('http://github.com/obra/superpowers')
  const archUrl = parseHttpsArchiveUrl('https://cdn.example.com/packs/sql-pack-1.0.0.zip')
  const badArchUrl = parseHttpsArchiveUrl('https://example.com/not-an-archive.txt')
  const tree = classifyTreePaths(['plugin.json', 'skills/tdd/SKILL.md', 'skills/debug/SKILL.md', 'com.deepseek.harness/commands/review.md', 'com.deepseek.harness/lsp.json'])
  const digest1 = 'a'.repeat(64)
  const digest2 = 'b'.repeat(64)
  const { added, updated, skipped } = ingestToolBayRows(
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
      },
      {
        data: {
          submissionType: 'archive_new',
          sourceKind: 'archive',
          packageId: 'sql-skills-pack',
          archiveUrl: 'https://cdn.example.com/packs/sql-skills-1.0.0.zip',
          version: '1.0.0',
          sha256: digest1,
          nameEn: 'sql-skills-pack',
          summaryEn: 'No-git zipped SQL skills',
          capabilities: ['skills', 'mcp']
        }
      },
      {
        data: {
          submissionType: 'archive_release',
          sourceKind: 'archive',
          packageId: 'sql-skills-pack',
          archiveUrl: 'https://cdn.example.com/packs/sql-skills-1.1.0.zip',
          version: '1.1.0',
          sha256: digest2,
          changelog: 'Added read-only Postgres MCP'
        }
      },
      {
        data: {
          submissionType: 'archive_release',
          sourceKind: 'archive',
          packageId: 'sql-skills-pack',
          archiveUrl: 'https://cdn.example.com/packs/sql-skills-dup.zip',
          version: '1.1.0',
          sha256: digest2
        }
      },
      {
        data: {
          submissionType: 'archive_new',
          sourceKind: 'archive',
          archiveUrl: 'https://cdn.example.com/packs/bad.zip',
          version: '1.0.0',
          sha256: 'not-a-hex-digest'
        }
      }
    ],
    [{ id: 'obra-superpowers', sourceUrl: 'https://github.com/obra/superpowers', repoUrl: 'https://github.com/obra/superpowers' }]
  )
  const archEntry = added.find(e => e.id === 'sql-skills-pack')
  const checks = [
    okUrl !== null && okUrl.owner === 'obra' && okUrl.repo === 'superpowers',
    badUrl === null,
    archUrl !== null && archUrl.fileName === 'sql-pack-1.0.0.zip' && badArchUrl === null,
    canonicalRepoUrl('https://GitHub.com/A/B.git/') === 'https://github.com/a/b',
    tree.dialect === 'agent-plugins' && tree.capabilities.skills === 2 && tree.capabilities.commands === 1 && tree.capabilities.lsp === 1,
    added.length === 2 && added[0].id === 'community-org-new-mcp-pack' && added[0].capabilities.mcp === 1 && added[0].summary.ja === 'Helpful MCP collection',
    archEntry !== undefined &&
      archEntry.sourceKind === 'archive' &&
      archEntry.version === '1.1.0' &&
      archEntry.sha256 === digest2 &&
      archEntry.versions.length === 2 &&
      archEntry.versions[0].version === '1.1.0' &&
      archEntry.versions[1].version === '1.0.0',
    updated.length === 1 && updated[0].id === 'sql-skills-pack' && updated[0].version === '1.1.0',
    skipped.length === 4 &&
      skipped[0].reason === 'duplicate' &&
      skipped[1].reason === 'invalid-url' &&
      skipped[2].reason === 'duplicate-version' &&
      skipped[3].reason === 'invalid-sha256'
  ]
  if (!checks.every(Boolean)) {
    console.error('ingest.mjs self-test: failed', checks)
    process.exit(1)
  }
  console.log('ingest.mjs self-test: ok (9 assertions)')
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
  const archiveArg = option(argv, 'archive')

  if (!fromToolBayPath && !urlArg && !archiveArg) {
    console.error(
      'Usage: node apps/online-market/ingest.mjs --url <https://github.com/owner/repo> | --archive <https://.../pkg.zip> --version <ver> | --from-toolbay <file.json> | --self-test'
    )
    process.exit(2)
  }

  let added = []
  let updated = []
  let skipped = []

  if (fromToolBayPath) {
    const raw = JSON.parse(readFileSync(fromToolBayPath, 'utf8'))
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw.rows) ? raw.rows : Array.isArray(raw.data) ? raw.data : []
    ;({ added, updated, skipped } = ingestToolBayRows(rows, dryRun ? structuredClone(sources.entries) : sources.entries))
  } else if (archiveArg) {
    const version = validateVersion(option(argv, 'version'))
    if (!version) throw new Error('Archive ingest requires --version <ver> (e.g. 1.0.0)')
    const sha256 = validateSha256(option(argv, 'sha256'))
    if (sha256 === null) throw new Error('Invalid --sha256 digest (expected 64 hex chars)')
    const pkgId = option(argv, 'package-id') || ''
    const changelog = option(argv, 'changelog') || ''
    const nameEn = option(argv, 'name') || pkgId || 'archive-plugin'
    const summaryEn = option(argv, 'summary-en') || changelog || `${nameEn} v${version}`
    const summaryZh = option(argv, 'summary-zh') || summaryEn
    const isExisting = pkgId !== '' && sources.entries.some(e => e.id === pkgId)
    ;({ added, updated, skipped } = ingestToolBayRows(
      [
        {
          submissionType: isExisting ? 'archive_release' : 'archive_new',
          sourceKind: 'archive',
          packageId: pkgId,
          archiveUrl: archiveArg,
          version,
          sha256,
          changelog,
          nameEn,
          summaryEn,
          summaryZh
        }
      ],
      dryRun ? structuredClone(sources.entries) : sources.entries
    ))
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

  console.log(`ingest: ${added.length} added, ${updated.length} released, ${skipped.length} skipped${dryRun ? ' (dry-run)' : ''}`)
  for (const item of added) console.log(`  + ${item.id} (${item.dialect}) -> ${item.repoUrl}`)
  for (const item of updated) console.log(`  ^ ${item.id}@${item.version} -> ${item.url}`)
  for (const item of skipped) console.log(`  - skipped [${item.reason}]: ${item.url}`)

  if (!dryRun && (added.length > 0 || updated.length > 0)) {
    sources.entries.push(...added)
    writeFileSync(SOURCES_PATH, `${JSON.stringify(sources, null, 2)}\n`)
    if (shouldBuild) {
      execFileSync(process.execPath, [join(APP_DIR, 'build.mjs')], { stdio: 'inherit' })
      execFileSync(process.execPath, [join(APP_DIR, 'verify.mjs')], { stdio: 'inherit' })
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    console.error('ingest failed:', error?.message ?? error)
    process.exit(1)
  }
}
