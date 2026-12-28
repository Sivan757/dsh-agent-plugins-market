#!/usr/bin/env node
/**
 * Repository hygiene gate: replaces prose rules that can be checked mechanically.
 *
 * Rules:
 *   H1  root-allowlist          tracked root files match the package-root allowlist
 *   H2  locale-parity           paired zh/en UI dictionaries are non-empty, keep matching
 *                               {placeholder} sets, and contain no CJK text in English strings
 *   H3  agent-notes-integrity   active Agent Notes obey class directories, YYYY-MM-DD naming,
 *                               bidirectional .md/.zh.md pairing, header/Status lines, and
 *                               required sections; archived notes carry an `Archived:` date
 *   H4  terminology-parity      UI locale strings and docs/user/* forbid deprecated "套件" and
 *                               standalone "suite"/"suites" terms outside code spans
 *
 * Usage:
 *   node scripts/check-repo-hygiene.mjs [--json] [--self-test]
 *
 * Exit codes: 0 gate green, 1 findings (or self-test failure), 2 gate error.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const argv = process.argv.slice(2)
const useJson = argv.includes('--json')
const runSelfTest = argv.includes('--self-test')

export const ALLOWED_ROOT_FILES = new Set([
  '.dependency-cruiser.cjs',
  '.gitattributes',
  '.gitignore',
  '.prettierignore',
  '.prettierrc.json',
  '.release-please-config.json',
  '.release-please-manifest.json',
  'AGENTS.md',
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'README.zh.md',
  'cordis.patch.yml',
  'eslint.config.mjs',
  'index.ts',
  'package.json',
  'playwright.config.ts',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'screenshots.json',
  'tsconfig.client.json',
  'tsconfig.e2e.json',
  'tsconfig.json',
  'tsdown.config.ts'
])

const NOTE_LIFECYCLES = new Set(['proposed', 'implemented', 'rejected', 'archived'])
const NOTE_CLASSES = new Set(['architecture', 'bug-fix', 'feature', 'performance', 'process', 'simplification', 'testing'])
const NOTE_META_FILES = new Set(['AGENTS.md', 'README.md', 'README.zh.md'])
const NOTE_FILE_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9.-]+(?:\.zh)?\.md$/
const CJK_RE = /[\u4e00-\u9fff]/
const DEPRECATED_ZH_TERM_RE = /套件/
const DEPRECATED_EN_TERM_RE = /\bsuites?\b/i

/** Strip fenced code blocks and inline code spans before scanning prose. */
function stripMarkdownCode(text) {
  return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '')
}

/** Extract `{name}` placeholders sorted deterministically. */
function placeholders(text) {
  return [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map(m => m[1]))].sort()
}

/** Parse top-level string dictionary objects (`export const <name> = { ... }`) using TypeScript AST. */
export function parseLocaleDictionaries(sourceText, filePath = 'locales.ts') {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true)
  const dicts = new Map()
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
      let obj = decl.initializer
      while (ts.isAsExpression(obj) || ts.isSatisfiesExpression(obj) || ts.isParenthesizedExpression(obj)) {
        obj = obj.expression
      }
      if (!ts.isObjectLiteralExpression(obj)) continue
      const entries = new Map()
      for (const prop of obj.properties) {
        if (!ts.isPropertyAssignment(prop)) continue
        const key = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : undefined
        if (key === undefined) continue
        let valNode = prop.initializer
        while (ts.isAsExpression(valNode) || ts.isSatisfiesExpression(valNode) || ts.isParenthesizedExpression(valNode)) {
          valNode = valNode.expression
        }
        if (ts.isStringLiteral(valNode) || ts.isNoSubstitutionTemplateLiteral(valNode)) {
          entries.set(key, valNode.text)
        }
      }
      dicts.set(decl.name.text, entries)
    }
  }
  return dicts
}

/** Evaluate H1: root file allowlist. */
export function checkRootAllowlist(rootFiles) {
  const findings = []
  for (const name of rootFiles) {
    if (!ALLOWED_ROOT_FILES.has(name)) {
      findings.push({
        rule: 'H1',
        code: 'unexpected-root-file',
        message: `tracked root file "${name}" is not in the root allowlist (move to .github/, docs/, or scripts/ or justify in check-repo-hygiene.mjs)`
      })
    }
  }
  return findings
}

/** Evaluate H2: bilingual UI locale dictionary parity. */
export function checkLocalePairs(pairs) {
  const findings = []
  for (const { file, zh, en } of pairs) {
    for (const [key, zhVal] of zh.entries()) {
      if (zhVal.trim() === '') {
        findings.push({ rule: 'H2', code: 'empty-locale-value', message: `${file}: zh.${key} is empty` })
      }
      const enVal = en.get(key)
      if (enVal === undefined) {
        findings.push({ rule: 'H2', code: 'missing-en-key', message: `${file}: en.${key} is missing` })
        continue
      }
      if (enVal.trim() === '') {
        findings.push({ rule: 'H2', code: 'empty-locale-value', message: `${file}: en.${key} is empty` })
      }
      if (CJK_RE.test(enVal)) {
        findings.push({ rule: 'H2', code: 'cjk-in-english-locale', message: `${file}: en.${key} contains CJK characters` })
      }
      const zhPh = placeholders(zhVal)
      const enPh = placeholders(enVal)
      if (JSON.stringify(zhPh) !== JSON.stringify(enPh)) {
        findings.push({
          rule: 'H2',
          code: 'placeholder-mismatch',
          message: `${file}: ${key} placeholders differ (zh=${JSON.stringify(zhPh)}, en=${JSON.stringify(enPh)})`
        })
      }
    }
    for (const key of en.keys()) {
      if (!zh.has(key)) {
        findings.push({ rule: 'H2', code: 'extra-en-key', message: `${file}: en.${key} has no zh.${key} counterpart` })
      }
    }
  }
  return findings
}

/** Evaluate H3: Agent Notes naming, pairing, header, status, and sections. */
export function checkAgentNotes(noteFiles) {
  const findings = []
  const enNotes = new Set()
  const zhNotes = new Set()

  for (const [relPath, text] of [...noteFiles.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const parts = relPath.split('/')
    const base = parts[parts.length - 1]
    if (NOTE_META_FILES.has(base)) continue

    if (parts.length !== 5 || parts[0] !== '.agents' || parts[1] !== 'notes' || !NOTE_LIFECYCLES.has(parts[2]) || !NOTE_CLASSES.has(parts[3])) {
      findings.push({
        rule: 'H3',
        code: 'invalid-note-path',
        message: `${relPath}: expected .agents/notes/{proposed,implemented,rejected,archived}/{class}/yyyy-mm-dd-topic.md`
      })
      continue
    }
    if (!NOTE_FILE_RE.test(base)) {
      findings.push({ rule: 'H3', code: 'invalid-note-filename', message: `${relPath}: filename must match YYYY-MM-DD-kebab-case(.zh).md` })
      continue
    }

    const lifecycle = parts[2]
    if (base.endsWith('.zh.md')) {
      zhNotes.add(relPath)
    } else {
      enNotes.add(relPath)
    }

    const lines = text.split(/\r?\n/)
    const line1 = lines[0] ?? ''
    const line3 = lines[2] ?? ''

    if (lifecycle === 'archived') {
      if (!/^Archived:\s+\d{4}-\d{2}-\d{2}$/m.test(lines.slice(0, 6).join('\n'))) {
        findings.push({ rule: 'H3', code: 'missing-archived-date', message: `${relPath}: archived note must carry "Archived: YYYY-MM-DD"` })
      }
      continue
    }

    if (base.endsWith('.zh.md')) {
      if (!line1.startsWith('# ')) {
        findings.push({ rule: 'H3', code: 'invalid-zh-note-header', message: `${relPath}: line 1 must be a Markdown heading` })
      }
      continue
    }

    if (!line1.startsWith('# Agent Note: ')) {
      findings.push({ rule: 'H3', code: 'invalid-note-header', message: `${relPath}: line 1 must start with "# Agent Note: "` })
    }
    if (lifecycle === 'proposed' && !line3.startsWith('Status: proposed')) {
      findings.push({ rule: 'H3', code: 'invalid-note-status', message: `${relPath}: line 3 must start with "Status: proposed"` })
    } else if (lifecycle === 'implemented' && !line3.startsWith('Status: implemented')) {
      findings.push({ rule: 'H3', code: 'invalid-note-status', message: `${relPath}: line 3 must start with "Status: implemented"` })
    } else if (lifecycle === 'rejected' && !line3.startsWith('Status: rejected — ')) {
      findings.push({ rule: 'H3', code: 'invalid-note-status', message: `${relPath}: line 3 must start with "Status: rejected — "` })
    }

    if (!/^## Problem$/m.test(text)) {
      findings.push({ rule: 'H3', code: 'missing-problem-section', message: `${relPath}: missing "## Problem"` })
    }
    if (!/^## Alternatives considered$/m.test(text)) {
      findings.push({ rule: 'H3', code: 'missing-alternatives-section', message: `${relPath}: missing "## Alternatives considered"` })
    }
    if (lifecycle === 'implemented') {
      if (!/^## Decision$/m.test(text)) {
        findings.push({ rule: 'H3', code: 'missing-decision-section', message: `${relPath}: implemented note missing "## Decision"` })
      }
      for (const forbidden of ['## Proposal', '## Plan', '## Acceptance criteria']) {
        if (new RegExp('^' + forbidden + '$', 'm').test(text)) {
          findings.push({ rule: 'H3', code: 'proposal-heading-in-implemented', message: `${relPath}: implemented note still contains "${forbidden}"` })
        }
      }
    }
  }

  for (const en of enNotes) {
    const zh = en.slice(0, -'.md'.length) + '.zh.md'
    if (!zhNotes.has(zh)) {
      findings.push({ rule: 'H3', code: 'missing-zh-note', message: `${en}: missing Chinese counterpart ${zh}` })
    }
  }
  for (const zh of zhNotes) {
    const en = zh.slice(0, -'.zh.md'.length) + '.md'
    if (!enNotes.has(en)) {
      findings.push({ rule: 'H3', code: 'missing-en-note', message: `${zh}: missing English counterpart ${en}` })
    }
  }
  return findings
}

/** Evaluate H4: user-facing terminology parity and package brand title alignment. */
export function checkTerminologyParity(localePairs, guideFiles, packageMetaTitles) {
  const findings = []
  for (const { file, zh, en } of localePairs) {
    for (const [key, zhVal] of zh.entries()) {
      if (DEPRECATED_ZH_TERM_RE.test(zhVal)) {
        findings.push({ rule: 'H4', code: 'deprecated-zh-term', message: `${file}: zh.${key} uses deprecated term "套件"` })
      }
    }
    for (const [key, enVal] of en.entries()) {
      if (DEPRECATED_EN_TERM_RE.test(enVal)) {
        findings.push({ rule: 'H4', code: 'deprecated-en-term', message: `${file}: en.${key} uses deprecated term "suite"` })
      }
    }
    if (file === 'packages/market-ui/src/locales.ts' && packageMetaTitles !== undefined) {
      const zhNav = zh.get('nav')
      const enNav = en.get('nav')
      if (zhNav !== undefined && packageMetaTitles.zh !== undefined && packageMetaTitles.zh !== zhNav) {
        findings.push({
          rule: 'H4',
          code: 'brand-title-mismatch',
          message: `locale/zh.json meta.title (${JSON.stringify(packageMetaTitles.zh)}) must match locales.ts zh.nav (${JSON.stringify(zhNav)})`
        })
      }
      if (enNav !== undefined && packageMetaTitles.en !== undefined && packageMetaTitles.en !== enNav) {
        findings.push({
          rule: 'H4',
          code: 'brand-title-mismatch',
          message: `locale/en.json meta.title (${JSON.stringify(packageMetaTitles.en)}) must match locales.ts en.nav (${JSON.stringify(enNav)})`
        })
      }
    }
  }
  for (const [relPath, text] of [...guideFiles.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const prose = stripMarkdownCode(text)
    if (relPath.endsWith('.zh.md')) {
      if (DEPRECATED_ZH_TERM_RE.test(prose)) {
        findings.push({ rule: 'H4', code: 'deprecated-zh-term', message: `${relPath}: contains deprecated term "套件"` })
      }
    } else if (DEPRECATED_EN_TERM_RE.test(prose)) {
      findings.push({ rule: 'H4', code: 'deprecated-en-term', message: `${relPath}: contains deprecated term "suite"` })
    }
  }
  return findings
}

function listTrackedRootFiles() {
  try {
    const out = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    return out
      .split(/\r?\n/)
      .filter(f => f !== '' && !f.includes('/') && existsSync(join(ROOT, f)))
      .sort()
  } catch {
    return readdirSync(ROOT).sort()
  }
}

function collectMarkdownUnder(dir, out = new Map()) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collectMarkdownUnder(full, out)
    else if (entry.name.endsWith('.md')) out.set(relative(ROOT, full).split(sep).join('/'), readFileSync(full, 'utf8'))
  }
  return out
}

function selfTest() {
  const assert = (cond, msg) => {
    if (!cond) {
      console.error('self-test failed:', msg)
      process.exitCode = 1
    }
  }

  assert(checkRootAllowlist(['AGENTS.md', 'package.json']).length === 0, 'H1 allows valid root files')
  assert(
    checkRootAllowlist(['NOTES_TEMP.md']).some(f => f.rule === 'H1'),
    'H1 rejects unexpected root file'
  )

  const parsedOk = parseLocaleDictionaries(`export const zh = { greet: '你好 {name}' }\nexport const en = { greet: 'Hello {name}' }\n`)
  assert(checkLocalePairs([{ file: 'locales.ts', zh: parsedOk.get('zh'), en: parsedOk.get('en') }]).length === 0, 'H2 accepts matched locales')

  const parsedBad = parseLocaleDictionaries(`export const zh = { a: '你好 {x}', b: '' }\nexport const en = { a: 'Hi {y} 中文', b: 'ok' }\n`)
  const h2Res = checkLocalePairs([{ file: 'locales.ts', zh: parsedBad.get('zh'), en: parsedBad.get('en') }])
  assert(
    h2Res.some(f => f.code === 'placeholder-mismatch'),
    'H2 catches placeholder mismatch'
  )
  assert(
    h2Res.some(f => f.code === 'cjk-in-english-locale'),
    'H2 catches CJK in English locale'
  )
  assert(
    h2Res.some(f => f.code === 'empty-locale-value'),
    'H2 catches empty locale string'
  )

  const goodNotes = new Map([
    ['.agents/notes/implemented/feature/2026-01-01-ok.md', '# Agent Note: Ok\n\nStatus: implemented\n\n## Problem\nx\n\n## Decision\ny\n\n## Alternatives considered\nz\n'],
    ['.agents/notes/implemented/feature/2026-01-01-ok.zh.md', '# Agent Note: Ok\n\nStatus: implemented\n\n## 问题\nx\n']
  ])
  assert(checkAgentNotes(goodNotes).length === 0, 'H3 accepts valid paired implemented note')

  const badNotes = new Map([['.agents/notes/implemented/feature/2026-01-01-bad.md', '# Wrong\n\nStatus: superseded\n\n## Proposal\nx\n']])
  const h3Res = checkAgentNotes(badNotes)
  assert(
    h3Res.some(f => f.code === 'invalid-note-header'),
    'H3 catches bad header'
  )
  assert(
    h3Res.some(f => f.code === 'invalid-note-status'),
    'H3 catches bad status'
  )
  assert(
    h3Res.some(f => f.code === 'missing-zh-note'),
    'H3 catches missing .zh.md'
  )
  assert(
    h3Res.some(f => f.code === 'missing-alternatives-section'),
    'H3 catches missing Alternatives considered'
  )
  assert(
    h3Res.some(f => f.code === 'proposal-heading-in-implemented'),
    'H3 catches proposal heading in implemented note'
  )

  const cleanGuides = new Map([
    ['docs/user/sample.md', 'Install a plugin. Pass `suiteId` in JSON.'],
    ['docs/user/sample.zh.md', '安装一个扩展。在 JSON 中传入 `suiteId`。']
  ])
  assert(
    checkTerminologyParity([{ file: 'locales.ts', zh: parsedOk.get('zh'), en: parsedOk.get('en') }], cleanGuides).length === 0,
    'H4 accepts canonical terms and code identifiers'
  )

  const badTermLocales = parseLocaleDictionaries(`export const zh = { a: '安装套件' }\nexport const en = { a: 'Install suites' }\n`)
  const badTermGuides = new Map([
    ['docs/user/bad.md', 'Install a suite from Marketplace.'],
    ['docs/user/bad.zh.md', '从扩展市场安装一个套件。']
  ])
  const h4Res = checkTerminologyParity([{ file: 'locales.ts', zh: badTermLocales.get('zh'), en: badTermLocales.get('en') }], badTermGuides)
  assert(h4Res.filter(f => f.code === 'deprecated-zh-term').length === 2, 'H4 catches deprecated Chinese term in locales and docs')
  assert(h4Res.filter(f => f.code === 'deprecated-en-term').length === 2, 'H4 catches deprecated English term in locales and docs')

  const brandLocales = parseLocaleDictionaries(`export const zh = { nav: 'Agent 扩展' }\nexport const en = { nav: 'Agent Plugins' }\n`)
  assert(
    checkTerminologyParity([{ file: 'packages/market-ui/src/locales.ts', zh: brandLocales.get('zh'), en: brandLocales.get('en') }], cleanGuides, {
      zh: 'Agent 扩展',
      en: 'Agent Plugins'
    }).length === 0,
    'H4 accepts matched package meta.title and locales nav'
  )
  assert(
    checkTerminologyParity([{ file: 'packages/market-ui/src/locales.ts', zh: brandLocales.get('zh'), en: brandLocales.get('en') }], cleanGuides, {
      zh: 'Agent 插件市场',
      en: 'Agent Plugins Market'
    }).filter(f => f.code === 'brand-title-mismatch').length === 2,
    'H4 catches brand title drift between locale/*.json and locales.ts nav'
  )
}

function readPackageMetaTitle(relPath) {
  const full = join(ROOT, relPath)
  if (!existsSync(full)) return undefined
  const parsed = JSON.parse(readFileSync(full, 'utf8'))
  return typeof parsed?.meta?.title === 'string' ? parsed.meta.title : undefined
}

function main() {
  if (runSelfTest) {
    selfTest()
    if (process.exitCode !== 1) console.log('check-repo-hygiene self-test: ok')
    return
  }

  const localeConfigs = [
    { file: 'packages/market-ui/src/locales.ts', zhName: 'zh', enName: 'en' },
    { file: 'packages/market-ui/src/locales-extension-presets.ts', zhName: 'extensionPresetsZh', enName: 'extensionPresetsEn' }
  ]
  const pairs = localeConfigs.map(({ file, zhName, enName }) => {
    const dicts = parseLocaleDictionaries(readFileSync(join(ROOT, file), 'utf8'), file)
    return { file, zh: dicts.get(zhName) ?? new Map(), en: dicts.get(enName) ?? new Map() }
  })

  const rootFiles = listTrackedRootFiles()
  const notes = collectMarkdownUnder(join(ROOT, '.agents', 'notes'))
  const guides = collectMarkdownUnder(join(ROOT, 'docs', 'user'))
  const packageMetaTitles = {
    zh: readPackageMetaTitle('locale/zh.json'),
    en: readPackageMetaTitle('locale/en.json')
  }
  const findings = [...checkRootAllowlist(rootFiles), ...checkLocalePairs(pairs), ...checkAgentNotes(notes), ...checkTerminologyParity(pairs, guides, packageMetaTitles)]

  if (useJson) {
    console.log(JSON.stringify({ rootFiles: rootFiles.length, localeFiles: pairs.length, noteFiles: notes.size, guideFiles: guides.size, findings }, null, 2))
    if (findings.length > 0) process.exitCode = 1
    return
  }

  console.log(
    `repo hygiene: ${rootFiles.length} root file(s), ${pairs.length} locale pair(s), ${notes.size} note file(s), ${guides.size} guide file(s), ${findings.length} finding(s)`
  )
  if (findings.length === 0) {
    console.log('  ok root allowlist, locale parity, agent-note integrity, and terminology parity all pass')
    return
  }
  for (const f of findings) console.error(`  x [${f.rule}:${f.code}] ${f.message}`)
  process.exitCode = 1
}

main()
