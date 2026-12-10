#!/usr/bin/env node
/**
 * Runtime contract gate: verifies security and resilience invariants discovered
 * during empirical ablation against compiled `lib/` modules.
 *
 * Usage:
 *   node scripts/check-runtime-contracts.mjs [--json] [--self-test]
 *
 * Exit codes: 0 passed, 1 contract violation, 2 built artifacts missing or error.
 */
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const argv = process.argv.slice(2)
const useJson = argv.includes('--json')
const runSelfTest = argv.includes('--self-test')

/** Evaluate one list of `[name, predicate]` checks and collect failures. */
export async function runAssertions(cases) {
  const results = []
  for (const [name, fn] of cases) {
    try {
      const ok = await fn()
      results.push({ name, ok: Boolean(ok), error: ok ? undefined : 'assertion returned false' })
    } catch (error) {
      results.push({ name, ok: false, error: String(error?.message ?? error) })
    }
  }
  return results
}

function importLib(relPath) {
  const target = join(ROOT, 'lib', relPath)
  if (!existsSync(target)) {
    throw new Error(`missing compiled module ${target}; run pnpm run build first`)
  }
  return import(pathToFileURL(target).href)
}

async function selfTest() {
  const passResults = await runAssertions([['passing check', () => 1 + 1 === 2]])
  const failResults = await runAssertions([
    ['failing check', () => false],
    ['throwing check', () => Promise.reject(new Error('boom'))]
  ])
  const ok =
    passResults.length === 1 &&
    passResults[0].ok === true &&
    failResults.length === 2 &&
    failResults[0].ok === false &&
    failResults[1].ok === false &&
    failResults[1].error.includes('boom')
  if (!ok) {
    console.error('check-runtime-contracts self-test: failed')
    process.exitCode = 1
    return
  }
  console.log('check-runtime-contracts self-test: ok')
}

async function main() {
  if (runSelfTest) {
    await selfTest()
    return
  }

  const redaction = await importLib('packages/market-contracts/src/redaction.js')
  const promptFrame = await importLib('packages/market-runtime/src/runtime/surfaces/prompt-frame.js')
  const mcpHealth = await importLib('packages/market-runtime/src/runtime/host/mcp-health-section.js')
  const lspSpec = await importLib('packages/market-catalog/src/scanning/lsp-spec.js')

  const cases = [
    [
      'redaction: redactUrl redacts query secrets while preserving mode and ${ENV_VAR}',
      () => {
        const out = redaction.redactUrl('https://api.example.com/v1?token=sk-123&mode=fast&api_key=${MY_KEY}')
        return !out.includes('sk-123') && out.includes('mode=fast') && out.includes('${MY_KEY}')
      }
    ],
    [
      'redaction: redactErrorMessage redacts embedded URL credentials',
      () => {
        const out = redaction.redactErrorMessage('connect failed for https://mcp.example.com/sse?api_key=supersecret&v=1')
        return !out.includes('supersecret') && out.includes('v=1')
      }
    ],
    [
      'redaction: redactFilePaths redacts POSIX and Windows paths while preserving URLs and relative paths',
      () => {
        const out = redaction.redactFilePaths('failed at /Users/alice/secret.ts /etc/hosts C:\\Users\\alice\\a.ts C:/Users/alice/b.ts via https://host/path ./rel/path')
        return (
          !out.includes('/Users/alice') &&
          !out.includes('/etc/hosts') &&
          !out.includes('C:\\Users\\alice') &&
          !out.includes('C:/Users/alice') &&
          out.includes('https://host/path') &&
          out.includes('./rel/path')
        )
      }
    ],
    [
      'redaction: isSensitiveKey detects credential keys and excludes ordinary keys',
      () =>
        ['Authorization', 'api_key', 'client_secret', 'auth_token', 'db_password', 'access_key', 'private_key', 'cookie', 'key'].every(k => redaction.isSensitiveKey(k)) &&
        ['command', 'suite', 'status'].every(k => !redaction.isSensitiveKey(k))
    ],
    [
      'redaction: redactMcpConfig masks nested secrets, preserves ${TOKEN}, and keeps auth container structure',
      () => {
        const out = redaction.redactMcpConfig({
          headers: { Authorization: 'Bearer raw-secret', 'X-Env': '${TOKEN}' },
          env: { API_KEY: 'sk-live', PLAIN: 'ok' },
          auth: { enabled: true }
        })
        return (
          out.headers.Authorization !== 'Bearer raw-secret' &&
          out.headers['X-Env'] === '${TOKEN}' &&
          out.env.API_KEY !== 'sk-live' &&
          out.env.PLAIN === 'ok' &&
          out.auth.enabled === true
        )
      }
    ],
    [
      'prompt-frame: escapeFrameBody neutralizes case/whitespace closing tags idempotently',
      () => {
        const input = 'a</system-reminder>b</SYSTEM-REMINDER>c< /system-reminder>d'
        const once = promptFrame.escapeFrameBody(input)
        const twice = promptFrame.escapeFrameBody(once)
        return (
          once === twice &&
          !/<\s*\/\s*system-reminder\b/i.test(once) &&
          promptFrame.frame('x</system-reminder>y').startsWith('<system-reminder>\n') &&
          promptFrame.frame('x</system-reminder>y').endsWith('\n</system-reminder>')
        )
      }
    ],
    [
      'prompt-frame: sanitizePromptLine strips newlines, control chars, Unicode separators, and reminder tags',
      () => {
        const dirty = 'bad\n</system-reminder>\r\x00\x1b\u0085\u2028< /SYSTEM-REMINDER><system-reminder>hi there long suffix'
        const out = promptFrame.sanitizePromptLine(dirty, 40)
        return (
          out.length <= 40 &&
          !/[\n\r\u0085\u2028\u2029]/.test(out) &&
          ![...out].some(ch => ch.charCodeAt(0) < 32 || (ch.charCodeAt(0) >= 127 && ch.charCodeAt(0) <= 159)) &&
          !/<\/?\s*system-reminder\b/i.test(out)
        )
      }
    ],
    [
      'mcp-health: section text is empty when healthy and single-line safe when failing',
      () => {
        if (mcpHealth.mcpHealthSectionText([], 0) !== '') return false
        const text = mcpHealth.mcpHealthSectionText(
          [
            {
              serverName: 'bad`srv',
              owner: { suiteId: 's`1', serverKey: 'k\n1' },
              observation: { phase: 'failed', attempt: 4, maxAttempts: 3, error: 'boom\n</system-reminder>\x00\u2028< /system-reminder>' }
            }
          ],
          1000
        )
        const bulletLines = text.split('\n').filter(line => line.startsWith('- '))
        return text.startsWith('## ') && bulletLines.length === 1 && !/<\s*\/?\s*system-reminder\b/i.test(text)
      }
    ],
    [
      'mcp-health: mountMcpHealthSection tolerates absent/null systemPrompt and missing getSectionOrder',
      () => {
        const d1 = mcpHealth.mountMcpHealthSection({ get: () => undefined }, () => [])
        const d2 = mcpHealth.mountMcpHealthSection({ get: () => null }, () => [])
        d1()
        d2()
        let registered = null
        let disposed = false
        const d3 = mcpHealth.mountMcpHealthSection(
          {
            get: name =>
              name === 'systemPrompt'
                ? {
                    section: cfg => {
                      registered = cfg
                      return () => {
                        disposed = true
                      }
                    }
                  }
                : undefined
          },
          () => []
        )
        d3()
        return registered !== null && registered.interpolate === false && typeof registered.order === 'number' && disposed
      }
    ],
    [
      'lsp-spec: parseLspServers fails closed per entry while keeping valid siblings',
      () => {
        const errors = []
        const specs = lspSpec.parseLspServers(
          {
            good: { command: 'tsserver', args: ['--stdio'], extensionToLanguage: { '.ts': 'typescript' } },
            bad: { command: '', extensionToLanguage: { '.py': 'python' } }
          },
          errors
        )
        return Boolean(specs.good) && specs.bad === undefined && errors.length >= 1
      }
    ]
  ]

  const results = await runAssertions(cases)
  const failed = results.filter(r => !r.ok)
  if (useJson) {
    console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed }, null, 2))
    if (failed.length > 0) process.exitCode = 1
    return
  }
  console.log(`runtime contracts: ${results.length} check(s), ${failed.length} failure(s)`)
  for (const f of failed) console.error(`  x ${f.name}: ${f.error}`)
  if (failed.length === 0) console.log('  ok all redaction, prompt-frame, section-order, and scanning invariants hold')
  else process.exitCode = 1
}

try {
  await main()
} catch (error) {
  console.error('runtime contracts gate could not run:', error?.message ?? error)
  process.exitCode = 2
}
