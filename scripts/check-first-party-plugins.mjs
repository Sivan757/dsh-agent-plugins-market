#!/usr/bin/env node
/**
 * First-party plugin collection gate (`plugins/`).
 *
 * Validates that every suite under `plugins/` scans cleanly with the market's
 * compiled pipeline, has unique agent names, carries valid `plugin.json` +
 * `LICENSE` metadata, stays within line budgets, avoids banned stale strings,
 * and passes live syntax and functional smoke checks without leaving build or
 * `__pycache__` artifacts in the repository.
 *
 * Usage:
 *   node scripts/check-first-party-plugins.mjs [--json]
 *
 * Exit codes: 0 gate green, 1 findings, 2 gate could not run.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const PLUGINS_DIR = join(ROOT, 'plugins')
const useJson = process.argv.includes('--json')

const EXPECTED_SUITES = ['engineering', 'legacy-modernization', 'lsp-essentials', 'plugin-dev', 'safety-guard', 'toolkit']
const MAX_SKILL_LINES = 320
const BANNED_STRINGS = [
  'subagent_run',
  'market_manage',
  'market_author',
  'DSH_PROJECT_DIR',
  'DSH_ENV_FILE',
  'DSH_REMOTE',
  'NotebookRead',
  'code-modernization:',
  'resumeFromRunId',
  'inherit/inherit',
  '.daisy/swarm'
]
const LINTER_ENV_TOKENS = new Set(['DSH_PROJECT_DIR', 'DSH_ENV_FILE', 'DSH_REMOTE'])
const LINTER_ENV_FILE = 'plugins/plugin-dev/skills/hook-development/scripts/hook-linter.sh'

/** Walk one directory recursively and return sorted file paths. */
function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.git') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

/** Extract frontmatter YAML object from a Markdown file, or null if absent. */
function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!match) return null
  const parsed = parseYaml(match[1] ?? '')
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
}

/** Detect expected SPDX identifier from a plugin LICENSE file header. */
function detectLicenseId(text) {
  if (/Apache License\s+Version 2\.0/i.test(text)) return 'Apache-2.0'
  if (/\bMIT License\b/i.test(text)) return 'MIT'
  return undefined
}

/** Run one check function and capture `{ name, ok, error }` without aborting siblings. */
async function runChecks(checks) {
  const results = []
  for (const [name, fn] of checks) {
    try {
      await fn()
      results.push({ name, ok: true })
    } catch (error) {
      results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return results
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function main() {
  const scannerPath = join(ROOT, 'lib/packages/market-catalog/src/scanning/suite-scanner.js')
  if (!existsSync(scannerPath)) {
    throw new Error(`missing compiled scanner ${scannerPath}; run pnpm run build first`)
  }
  const { discoverSuitesInSource } = await import(pathToFileURL(scannerPath).href)
  const allPluginFiles = walkFiles(PLUGINS_DIR)

  const checks = [
    [
      'scan: exact 6 suites with 0 errors and non-zero hooks, lsp, and outputStyles totals',
      async () => {
        const suites = await discoverSuitesInSource(ROOT, 'dsh-agent-plugins', 'user')
        const ids = suites.map(s => s.id).sort()
        assert(JSON.stringify(ids) === JSON.stringify(EXPECTED_SUITES), `expected suites ${EXPECTED_SUITES.join(', ')}, got ${ids.join(', ')}`)
        let hooks = 0
        let lsp = 0
        let outputStyles = 0
        for (const suite of suites) {
          assert(suite.errors.length === 0, `suite ${suite.id} has scan errors: ${suite.errors.join('; ')}`)
          hooks += suite.surfaces.hooks ?? 0
          lsp += suite.surfaces.lsp ?? 0
          outputStyles += suite.surfaces.outputStyles ?? 0
        }
        assert(hooks > 0, `expected collection-wide hooks > 0, got ${hooks}`)
        assert(lsp > 0, `expected collection-wide lsp > 0, got ${lsp}`)
        assert(outputStyles > 0, `expected collection-wide outputStyles > 0, got ${outputStyles}`)
      }
    ],
    [
      'agents: zero duplicate agent names across all 6 suites',
      () => {
        const seen = new Map()
        for (const suiteId of EXPECTED_SUITES) {
          const agentsDir = join(PLUGINS_DIR, suiteId, 'com.deepseek.harness', 'agents')
          if (!existsSync(agentsDir)) continue
          for (const entry of readdirSync(agentsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (!entry.isFile() || !entry.name.endsWith('.md')) continue
            const file = join(agentsDir, entry.name)
            const fm = parseFrontmatter(readFileSync(file, 'utf8'))
            const name = typeof fm?.name === 'string' ? fm.name.trim() : ''
            assert(name !== '', `missing frontmatter name in ${relative(ROOT, file)}`)
            const prev = seen.get(name)
            assert(prev === undefined, `duplicate agent name "${name}" in ${relative(ROOT, file)} and ${prev}`)
            seen.set(name, relative(ROOT, file))
          }
        }
        assert(seen.size > 0, 'expected at least one agent role card under plugins/')
      }
    ],
    [
      'hygiene: zero banned stale strings under plugins/',
      () => {
        const hits = []
        for (const file of allPluginFiles) {
          const rel = relative(ROOT, file)
          if (rel.endsWith('.png') || rel.endsWith('.jpg') || rel.endsWith('.svg')) continue
          const lines = readFileSync(file, 'utf8').split(/\r?\n/)
          for (let i = 0; i < lines.length; i += 1) {
            const line = lines[i]
            for (const token of BANNED_STRINGS) {
              if (!line.includes(token)) continue
              if (rel === LINTER_ENV_FILE && LINTER_ENV_TOKENS.has(token) && line.includes('grep -qE')) continue
              hits.push(`${rel}:${i + 1} (${token})`)
            }
          }
        }
        assert(hits.length === 0, `banned stale strings found: ${hits.join(', ')}`)
      }
    ],
    [
      'manifests: every plugin.json declares $schema, com.deepseek.harness 1.0.0, and matching LICENSE',
      () => {
        for (const suiteId of EXPECTED_SUITES) {
          const suiteRoot = join(PLUGINS_DIR, suiteId)
          const manifestFile = join(suiteRoot, 'plugin.json')
          const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
          assert(typeof manifest.$schema === 'string' && manifest.$schema.length > 0, `${suiteId}/plugin.json missing $schema`)
          assert(
            manifest.extensions?.['com.deepseek.harness']?.schemaVersion === '1.0.0',
            `${suiteId}/plugin.json must declare extensions["com.deepseek.harness"].schemaVersion === "1.0.0"`
          )
          const licenseFile = join(suiteRoot, 'LICENSE')
          if (existsSync(licenseFile)) {
            const detected = detectLicenseId(readFileSync(licenseFile, 'utf8'))
            assert(detected !== undefined, `could not detect license type from ${suiteId}/LICENSE`)
            assert(manifest.license === detected, `${suiteId}/plugin.json license "${manifest.license}" does not match LICENSE (${detected})`)
          }
        }
      }
    ],
    [
      `skills: every SKILL.md under plugins/ is <= ${MAX_SKILL_LINES} lines`,
      () => {
        const skillFiles = allPluginFiles.filter(f => f.endsWith('/SKILL.md'))
        assert(skillFiles.length > 0, 'no SKILL.md files found under plugins/')
        for (const file of skillFiles) {
          const lines = readFileSync(file, 'utf8').split(/\r?\n/).length
          assert(lines <= MAX_SKILL_LINES, `${relative(ROOT, file)} has ${lines} lines (limit ${MAX_SKILL_LINES})`)
        }
      }
    ],
    [
      'shell: bash -n passes on all .sh files under plugins/',
      () => {
        const shFiles = allPluginFiles.filter(f => f.endsWith('.sh'))
        assert(shFiles.length > 0, 'no .sh files found under plugins/')
        for (const file of shFiles) {
          execFileSync('bash', ['-n', file], { encoding: 'utf8', stdio: 'pipe' })
        }
      }
    ],
    [
      'python: py_compile passes on all .py files under plugins/ with out-of-tree pycache',
      () => {
        const pyFiles = allPluginFiles.filter(f => f.endsWith('.py'))
        assert(pyFiles.length > 0, 'no .py files found under plugins/')
        const pycacheDir = mkdtempSync(join(tmpdir(), 'dsh-plugins-pycache-'))
        try {
          execFileSync('python3', ['-m', 'py_compile', ...pyFiles], {
            encoding: 'utf8',
            stdio: 'pipe',
            env: { ...process.env, PYTHONPYCACHEPREFIX: pycacheDir }
          })
        } finally {
          rmSync(pycacheDir, { recursive: true, force: true })
        }
      }
    ],
    [
      'workflows: all 6 legacy-modernization workflows/*.js parse as async IIFE with zero agentType or budget.',
      () => {
        const workflowsDir = join(PLUGINS_DIR, 'legacy-modernization', 'workflows')
        const jsFiles = readdirSync(workflowsDir)
          .filter(name => name.endsWith('.js'))
          .sort()
        assert(jsFiles.length === 6, `expected 6 workflow .js files, found ${jsFiles.length}`)
        for (const name of jsFiles) {
          const src = readFileSync(join(workflowsDir, name), 'utf8')
          assert(!/\bagentType\b/.test(src), `${name} still references agentType`)
          assert(!/\bbudget\./.test(src), `${name} still references budget.`)
          new Function(`return async () => {\n${src}\n}`)
        }
      }
    ],
    [
      'safety-guard: guard-bash.mjs and guard-secrets.mjs allow safe input and deny unsafe input',
      () => {
        const scriptsDir = join(PLUGINS_DIR, 'safety-guard', 'com.deepseek.harness', 'hooks', 'scripts')
        const bashScript = join(scriptsDir, 'guard-bash.mjs')
        const secretsScript = join(scriptsDir, 'guard-secrets.mjs')

        const bashAllow = execFileSync('node', [bashScript], { input: JSON.stringify({ tool_input: { command: 'pnpm run build' } }), encoding: 'utf8' })
        assert(bashAllow.trim() === '', `expected empty stdout for safe bash command, got: ${bashAllow}`)

        const bashDeny = JSON.parse(execFileSync('node', [bashScript], { input: JSON.stringify({ tool_input: { command: 'git push --force origin main' } }), encoding: 'utf8' }))
        assert(bashDeny?.hookSpecificOutput?.permissionDecision === 'deny', 'expected guard-bash.mjs to deny force push to main')

        const secretAllow = execFileSync('node', [secretsScript], {
          input: JSON.stringify({ tool_input: { content: 'const apiKey = "${credential:OPENAI_API_KEY}"' } }),
          encoding: 'utf8'
        })
        assert(secretAllow.trim() === '', `expected empty stdout for credential ref, got: ${secretAllow}`)

        const fakeToken = ['AKIA', '1234567890ABCDEF'].join('')
        const secretDenyRaw = execFileSync('node', [secretsScript], {
          input: JSON.stringify({ tool_input: { content: `AWS_ACCESS_KEY_ID=${fakeToken}` } }),
          encoding: 'utf8'
        })
        const secretDeny = JSON.parse(secretDenyRaw)
        assert(secretDeny?.hookSpecificOutput?.permissionDecision === 'deny', 'expected guard-secrets.mjs to deny hardcoded AWS key')
        assert(!secretDenyRaw.includes(fakeToken), 'guard-secrets.mjs leaked raw secret in output')
      }
    ],
    [
      'insight: insight.mjs report works without host packages on synthetic DSH v4 JSONL fixture',
      () => {
        const insightScript = join(PLUGINS_DIR, 'toolkit', 'skills', 'insight', 'scripts', 'insight.mjs')
        const tempHome = mkdtempSync(join(tmpdir(), 'dsh-insight-smoke-'))
        try {
          const sessionDir = join(tempHome, 'sessions', 'demo-proj', 'sess-v4-smoke')
          mkdirSync(sessionDir, { recursive: true })
          const now = Date.now()
          const records = [
            { type: 'session', id: 'sess-v4-smoke', version: 4, cwd: '/tmp/demo-proj', createdAt: now - 180000 },
            { type: 'turn/start', seq: 1, time: now - 175000, data: { turn: 1 } },
            { type: 'user/message', seq: 2, time: now - 170000, data: { content: 'Implement helper and verify with tests' } },
            { type: 'tool/ptc-dispatch-start', seq: 3, time: now - 160000, data: { subCallId: 'sub-1', name: 'edit', arguments: { path: 'src/app.ts' } } },
            {
              type: 'tool/ptc-dispatch',
              seq: 4,
              time: now - 150000,
              data: { subCallId: 'sub-1', name: 'edit', content: [{ type: 'text', text: 'updated' }], isError: false }
            },
            { type: 'assistant/message', seq: 5, time: now - 140000, data: { message: { content: 'Updated file.' } } },
            { type: 'turn/end', seq: 6, time: now - 135000, data: { turn: 1 } },
            { type: 'turn/start', seq: 7, time: now - 125000, data: { turn: 2 } },
            { type: 'user/message', seq: 8, time: now - 120000, data: { content: 'Now run tests' } },
            {
              type: 'tool/ptc-dispatch',
              seq: 9,
              time: now - 110000,
              data: { subCallId: 'sub-2', name: 'bash', arguments: { command: 'npm test' }, content: [{ type: 'text', text: 'ok' }], isError: false }
            },
            { type: 'assistant/message', seq: 10, time: now - 100000, data: { message: { content: 'All tests passed.' } } },
            { type: 'turn/end', seq: 11, time: now - 95000, data: { turn: 2 } }
          ]
          writeFileSync(join(sessionDir, 'session.v4.jsonl'), records.map(r => JSON.stringify(r)).join('\n') + '\n')

          const outFile = join(tempHome, 'report.json')
          execFileSync('node', [insightScript, 'report', '--days', '7', '--format', 'json', '--output', outFile], {
            cwd: tempHome,
            encoding: 'utf8',
            stdio: 'pipe',
            env: { ...process.env, DSH_HOME: tempHome, NODE_PATH: '' }
          })
          const report = JSON.parse(readFileSync(outFile, 'utf8'))
          const session = report?.session_summaries?.[0]
          assert(report?.session_summaries?.length === 1, `expected 1 analyzed session, got ${report?.session_summaries?.length}`)
          assert(session?.session_type === 'implementation', `expected session_type "implementation", got "${session?.session_type}"`)
          assert((session?.tool_calls ?? 0) >= 2, `expected PTC tool_calls >= 2, got ${session?.tool_calls}`)
          assert((session?.patches ?? 0) >= 1, `expected patches >= 1, got ${session?.patches}`)
          assert(report?.capability_health && typeof report.capability_health === 'object', 'missing capability_health in insight report')
        } finally {
          rmSync(tempHome, { recursive: true, force: true })
        }
      }
    ],
    [
      'skill-creator: quick_validate.py validates verify + remember (<= 500-char description) and eval_review.html preserves id',
      () => {
        const validator = join(PLUGINS_DIR, 'plugin-dev', 'skills', 'skill-creator', 'scripts', 'quick_validate.py')
        const targets = [join(PLUGINS_DIR, 'toolkit', 'skills', 'verify'), join(PLUGINS_DIR, 'toolkit', 'skills', 'remember')]
        const pycacheDir = mkdtempSync(join(tmpdir(), 'dsh-qv-pycache-'))
        try {
          for (const targetSkill of targets) {
            const out = execFileSync('python3', [validator, targetSkill], {
              encoding: 'utf8',
              stdio: 'pipe',
              env: { ...process.env, PYTHONPYCACHEPREFIX: pycacheDir }
            })
            assert(out.includes('Skill is valid!'), `unexpected quick_validate.py output for ${targetSkill}: ${out}`)
          }
        } finally {
          rmSync(pycacheDir, { recursive: true, force: true })
        }

        const rememberPath = join(PLUGINS_DIR, 'toolkit', 'skills', 'remember', 'SKILL.md')
        const rememberFm = parseFrontmatter(readFileSync(rememberPath, 'utf8'))
        const rememberDesc = typeof rememberFm?.description === 'string' ? rememberFm.description.trim() : ''
        assert(rememberDesc.length > 0 && rememberDesc.length <= 500, `remember description length must be 1..500 chars, got ${rememberDesc.length}`)

        const evalHtml = readFileSync(join(PLUGINS_DIR, 'plugin-dev', 'skills', 'skill-creator', 'assets', 'eval_review.html'), 'utf8')
        assert(/function exportEvalSet\(\)[\s\S]*?\bid\s*:/.test(evalHtml), 'eval_review.html exportEvalSet() must preserve id')
      }
    ]
  ]

  const results = await runChecks(checks)
  const failed = results.filter(r => !r.ok)
  if (useJson) {
    console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed }, null, 2))
    if (failed.length > 0) process.exitCode = 1
    return
  }
  console.log(`first-party plugins: ${results.length} check(s), ${failed.length} failure(s)`)
  for (const failure of failed) console.error(`  x ${failure.name}: ${failure.error}`)
  if (failed.length === 0) console.log('  ok all 6 first-party plugins pass catalog, hygiene, syntax, and functional smoke checks')
  else process.exitCode = 1
}

try {
  await main()
} catch (error) {
  console.error('first-party plugins gate could not run:', error instanceof Error ? error.message : String(error))
  process.exitCode = 2
}
