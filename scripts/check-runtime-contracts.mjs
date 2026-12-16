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
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'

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
  const marketTools = await importLib('packages/market-runtime/src/runtime/host/market-assistant-tools.js')
  const importLink = await importLib('packages/market-contracts/src/contracts/import-link.js')
  const policy = await importLib('packages/market-contracts/src/contracts/policy.js')
  const marketMcp = await importLib('packages/market-mcp/src/index.js')
  const settingsContract = await importLib('packages/market-contracts/src/contracts/settings.js')
  const onlineMarket = await importLib('packages/market-bundle/src/platform/online-market-fetch.js')

  const createToolHarness = (overrides = {}) => {
    const calls = { addSource: 0, refreshSource: 0, install: 0, setEnabled: 0, createResource: 0, savePreset: 0 }
    let registeredTool = null
    let disposed = false
    const defaultOverview = {
      sources: [{ id: 'official', url: 'https://github.com/example/plugins.git', kind: 'git', cloned: true, suiteIds: ['mcp-suite', 'lsp-suite'] }],
      suites: [
        {
          sourceId: 'official',
          suiteId: 'mcp-suite',
          name: 'Filesystem Connector',
          description: 'Connect local workspace tools',
          keywords: ['fs'],
          surfaces: { skills: 0, mcp: 1, hooks: 0, commands: 0, agents: 0, lsp: 0 },
          enabled: false,
          installed: false,
          dimension: 'user',
          layout: 'agent-plugin-v1',
          errors: []
        },
        {
          sourceId: 'official',
          suiteId: 'lsp-suite',
          name: 'TypeScript Intelligence',
          description: 'Code navigation and diagnostics',
          keywords: ['ts'],
          surfaces: { skills: 0, mcp: 0, hooks: 0, commands: 0, agents: 0, lsp: 1 },
          enabled: true,
          installed: true,
          dimension: 'user',
          layout: 'agent-plugin-v1',
          errors: []
        }
      ],
      totals: { all: 2, installed: 1, enabled: 1 },
      roots: { user: '/tmp/user', data: '/tmp/data' }
    }
    const ports = {
      agentsRoot: '/tmp/agents',
      defaultWorkspace: '/tmp/workspace',
      overview: async () => defaultOverview,
      addSource: async input => {
        calls.addSource += 1
        return { id: 'added-src', url: input.url, kind: 'git' }
      },
      refreshSource: async () => {
        calls.refreshSource += 1
      },
      install: async () => {
        calls.install += 1
      },
      setEnabled: async () => {
        calls.setEnabled += 1
      },
      createPersonalResource: async input => {
        calls.createResource += 1
        return { path: `/tmp/agents/${input.kind}s/${input.name}.md`, name: input.name }
      },
      mcpStatus: async () => ({
        entries: [
          {
            id: 'plugin:official/mcp-suite/srv',
            suiteId: 'official/mcp-suite',
            serverKey: 'srv',
            name: 'mcp-suite__srv',
            transport: 'streamable-http',
            state: 'connected',
            hostManaged: true,
            toolLoading: 'on-demand',
            tools: [],
            kind: 'plugin',
            managed: true
          }
        ],
        totals: { all: 1, connected: 1, degraded: 0, failed: 0, needsCredentials: 0, orphaned: 0, disabled: 0, foreign: 0 },
        backend: 'host'
      }),
      listPresets: async () => ({ revision: 2, defaultPresetId: 'p1', presets: [{ id: 'p1', name: 'Default', revision: 1, enabledIds: ['market:official/lsp-suite'] }] }),
      savePreset: async (_workspace, input) => {
        calls.savePreset += 1
        return { revision: 3, defaultPresetId: 'p1', presets: [{ id: 'p2', name: input.name, revision: 1, enabledIds: input.enabledIds }] }
      },
      ...overrides
    }
    const fakeCtx = {
      get: name =>
        name === 'tools'
          ? {
              register: def => {
                registeredTool = def
                return () => {
                  disposed = true
                }
              }
            }
          : undefined
    }
    const dispose = marketTools.mountMarketAssistantTools(fakeCtx, ports)
    const execCtx = {
      callId: 'c1',
      rootCallId: 'c1',
      name: marketTools.MARKET_MANAGE_TOOL_NAME,
      arguments: {},
      signal: new AbortController().signal,
      deferContext: () => {},
      concludeTurn: () => {}
    }
    return {
      calls,
      tool: registeredTool,
      dispose,
      isDisposed: () => disposed,
      run: args => registeredTool.execute(args, execCtx)
    }
  }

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
    ],
    [
      'market-assistant: search expands Chinese and English aliases ("连接器" -> MCP, "LSP" -> LSP) and caps results at 25',
      async () => {
        const manySuites = Array.from({ length: 30 }, (_, index) => ({
          sourceId: 'bulk',
          suiteId: `plugin-${index}`,
          name: `Bulk Plugin ${index}`,
          description: 'Shared keyword match',
          keywords: ['bulk'],
          surfaces: { skills: 1, mcp: index === 0 ? 1 : 0, hooks: 0, commands: 0, agents: 0, lsp: index === 1 ? 1 : 0 },
          enabled: false,
          installed: false,
          dimension: 'user',
          layout: 'agent-plugin-v1',
          errors: []
        }))
        const h1 = createToolHarness()
        const mcpRes = await h1.run({ action: 'search', query: '连接器' })
        const lspRes = await h1.run({ action: 'search', query: 'LSP' })
        const h2 = createToolHarness({
          overview: async () => ({ sources: [], suites: manySuites, totals: { all: 30, installed: 0, enabled: 0 }, roots: { user: '/tmp/u', data: '/tmp/d' } })
        })
        const capped = await h2.run({ action: 'search', query: 'bulk' })
        h1.dispose()
        h2.dispose()
        return (
          h1.tool?.name === marketTools.MARKET_MANAGE_TOOL_NAME &&
          h1.isDisposed() &&
          mcpRes.ok === true &&
          mcpRes.results.length === 1 &&
          mcpRes.results[0].pluginId === 'mcp-suite' &&
          lspRes.ok === true &&
          lspRes.results.length === 1 &&
          lspRes.results[0].pluginId === 'lsp-suite' &&
          capped.ok === true &&
          capped.totalMatched === 30 &&
          capped.truncated === true &&
          capped.results.length === 25
        )
      }
    ],
    [
      'market-assistant: install_plugin dry-run never mutates and rejects non-https sourceUrl',
      async () => {
        const h = createToolHarness()
        const badProto = await h.run({ action: 'install_plugin', sourceUrl: 'http://insecure.example.com/repo.git', confirm: true })
        const dryRun = await h.run({ action: 'install_plugin', sourceUrl: 'https://github.com/example/plugins.git', pluginId: 'mcp-suite', confirm: false })
        const callsAfterDryRun = { ...h.calls }
        const confirmed = await h.run({ action: 'install_plugin', sourceId: 'official', pluginId: 'mcp-suite', confirm: true })
        h.dispose()
        return (
          badProto.ok === false &&
          dryRun.ok === true &&
          dryRun.dryRun === true &&
          dryRun.requiresConfirmation === true &&
          Array.isArray(dryRun.plan?.steps) &&
          dryRun.plan.steps.length >= 2 &&
          callsAfterDryRun.addSource === 0 &&
          callsAfterDryRun.refreshSource === 0 &&
          callsAfterDryRun.install === 0 &&
          callsAfterDryRun.setEnabled === 0 &&
          confirmed.ok === true &&
          confirmed.dryRun === false &&
          h.calls.install === 1 &&
          h.calls.setEnabled === 1
        )
      }
    ],
    [
      'market-assistant: create_personal_resource rejects traversal names and previews markdown without writing on confirm:false',
      async () => {
        const h = createToolHarness()
        const traversal = await h.run({ action: 'create_personal_resource', kind: 'skill', name: '../evil', description: 'bad', body: 'nope' })
        const invalidCase = await h.run({ action: 'create_personal_resource', kind: 'agent', name: 'BadName', description: 'bad', body: 'nope' })
        const preview = await h.run({
          action: 'create_personal_resource',
          kind: 'skill',
          name: 'code-audit',
          description: 'Audit code changes',
          body: 'Check edge cases carefully.',
          confirm: false
        })
        const callsAfterPreview = h.calls.createResource
        const created = await h.run({
          action: 'create_personal_resource',
          kind: 'skill',
          name: 'code-audit',
          description: 'Audit code changes',
          body: 'Check edge cases carefully.',
          confirm: true
        })
        h.dispose()
        return (
          traversal.ok === false &&
          invalidCase.ok === false &&
          preview.ok === true &&
          preview.dryRun === true &&
          preview.requiresConfirmation === true &&
          typeof preview.previewMarkdown === 'string' &&
          preview.previewMarkdown.includes('name: code-audit') &&
          callsAfterPreview === 0 &&
          created.ok === true &&
          created.dryRun === false &&
          h.calls.createResource === 1
        )
      }
    ],
    [
      'market-assistant: mcp_status reports host-backed server status and retires configure_mcp',
      async () => {
        const h = createToolHarness()
        const status = await h.run({ action: 'mcp_status' })
        let retiredRejected = false
        try {
          const out = await h.run({
            action: 'configure_mcp',
            serverKey: 'srv',
            transport: 'http',
            url: 'https://mcp.example.com/mcp'
          })
          retiredRejected = out?.ok === false
        } catch (error) {
          retiredRejected = String(error?.message ?? error).includes('invalid arguments')
        }
        h.dispose()
        return (
          status.ok === true &&
          status.action === 'mcp_status' &&
          status.backend === 'host' &&
          status.totals?.connected === 1 &&
          status.servers?.length === 1 &&
          status.servers[0]?.hostManaged === true &&
          status.servers[0]?.toolLoading === 'on-demand' &&
          retiredRejected
        )
      }
    ],
    [
      'market-assistant: manage_preset lists presets and guards save behind confirm',
      async () => {
        const h = createToolHarness()
        const listed = await h.run({ action: 'manage_preset', subAction: 'list' })
        const drySave = await h.run({
          action: 'manage_preset',
          subAction: 'save',
          name: 'Focused',
          pluginIds: ['official/lsp-suite'],
          confirm: false
        })
        const callsAfterDrySave = h.calls.savePreset
        const saved = await h.run({
          action: 'manage_preset',
          subAction: 'save',
          name: 'Focused',
          pluginIds: ['official/lsp-suite'],
          confirm: true
        })
        h.dispose()
        return (
          listed.ok === true &&
          listed.presets.length === 1 &&
          drySave.ok === true &&
          drySave.dryRun === true &&
          drySave.requiresConfirmation === true &&
          drySave.enabledIds[0] === 'market:official/lsp-suite' &&
          callsAfterDrySave === 0 &&
          saved.ok === true &&
          saved.dryRun === false &&
          saved.preset?.name === 'Focused' &&
          h.calls.savePreset === 1
        )
      }
    ],
    [
      'import-link: parses dsh://, hash, query, and raw https:// links cleanly with round-trip builder',
      () => {
        const digest = 'A'.repeat(64)
        const built = importLink.buildImportDeepLink({ url: 'https://github.com/obra/superpowers', plugin: 'superpowers', branch: 'main' }, 'protocol')
        const p1 = importLink.parseImportLink(built)
        const p2 = importLink.parseImportLink(
          importLink.buildImportDeepLink({ url: 'https://example.com/pkg.tgz', kind: 'archive', plugin: 'demo', sha256: digest, version: '1.2.0' }, 'hash')
        )
        const p3 = importLink.parseImportLink('?dsh_import=https%3A%2F%2Fgithub.com%2Fmattpocock%2Fskills&plugin=skills')
        const p4 = importLink.parseImportLink('https://github.com/anthropics/skills')
        return (
          p1.ok === true &&
          p1.intent.origin === 'protocol' &&
          p1.intent.plugin === 'superpowers' &&
          p1.intent.branch === 'main' &&
          p2.ok === true &&
          p2.intent.kind === 'archive' &&
          p2.intent.origin === 'hash' &&
          p2.intent.sha256 === digest.toLowerCase() &&
          p2.intent.version === '1.2.0' &&
          p3.ok === true &&
          p3.intent.origin === 'query' &&
          p4.ok === true &&
          p4.intent.kind === 'git'
        )
      }
    ],
    [
      'import-link: fails closed on javascript:, file:, http:, embedded credentials, bad sha256/version, and traversal',
      () => {
        const badInputs = [
          'javascript:alert(1)',
          'dsh://agent-plugins/import?url=file:///etc/passwd',
          'dsh://agent-plugins/import?url=http://insecure.example.com/repo.git',
          'dsh://agent-plugins/import?url=https://user:secret@github.com/a/b',
          '#/agent-plugins/import?url=https://github.com/a/b&plugin=../evil',
          'dsh://agent-plugins/import?url=https://example.com/pkg.zip&sha256=not-hex',
          `dsh://agent-plugins/import?url=https://github.com/a/b&sha256=${'b'.repeat(64)}`,
          'dsh://agent-plugins/import?url=https://example.com/pkg.zip&version=../1.0',
          'dsh://other-plugin/import?url=https://github.com/a/b'
        ]
        return badInputs.every(raw => importLink.parseImportLink(raw).ok === false)
      }
    ],
    [
      'policy: parseEnterprisePolicyDocument validates intranet Git SSH, HTTP zip with allowHttpArchives, clamps interval, and fails closed',
      () => {
        const digest = 'a'.repeat(64)
        const okRes = policy.parseEnterprisePolicyDocument({
          schemaVersion: '1.0.0',
          orgId: 'acme-corp',
          orgName: 'Acme Corp',
          revision: '2026.12.1',
          channel: 'stable',
          syncIntervalMinutes: 2,
          managedSources: [
            { id: 'corp-git', kind: 'git', url: 'git@gitlab.corp.local:ai/plugins.git', branch: 'main', pinCommit: '1234abc' },
            { id: 'corp-zip', kind: 'archive', url: 'http://mirror.corp.local/bundle.zip', sha256: digest.toUpperCase(), locked: true },
            { id: 'corp-local', kind: 'local', url: '/opt/corp/plugins', locked: false }
          ],
          extensions: {
            required: [{ sourceId: 'corp-git', pluginId: 'sec-lint', enforced: true, enforcedSurfaces: ['mcp', 'hooks'], note: 'Mandatory' }],
            recommended: [{ sourceId: 'corp-zip', pluginId: 'ui-kit', note: 'Helpful' }],
            blocked: [{ pattern: 'untrusted/*', reason: 'Untrusted source' }]
          },
          governance: {
            allowUserSources: true,
            allowedSourceUrlPrefixes: ['https://gitlab.corp.local/', 'https://github.com/acme/'],
            allowExternalHooks: false,
            allowExternalStdioMcp: false,
            allowHttpArchives: true
          },
          managedPresets: [{ id: 'frontend', name: 'Frontend Team', plugins: ['corp-git/sec-lint'] }]
        })
        const highInterval = policy.parseEnterprisePolicyDocument({
          schemaVersion: '1.0.0',
          orgId: 'acme',
          orgName: 'Acme',
          revision: '1',
          syncIntervalMinutes: 9999,
          managedSources: [],
          extensions: { required: [], recommended: [], blocked: [] },
          governance: policy.DEFAULT_ENTERPRISE_GOVERNANCE
        })
        const badSchema = policy.parseEnterprisePolicyDocument({ schemaVersion: '2.0.0', orgId: 'a', orgName: 'a', revision: '1' })
        const badHttpZip = policy.parseEnterprisePolicyDocument({
          schemaVersion: '1.0.0',
          orgId: 'acme',
          orgName: 'Acme',
          revision: '1',
          managedSources: [{ id: 'zip', kind: 'archive', url: 'http://mirror.corp.local/a.zip', sha256: digest }],
          extensions: { required: [], recommended: [], blocked: [] },
          governance: { ...policy.DEFAULT_ENTERPRISE_GOVERNANCE, allowHttpArchives: false }
        })
        const badSha = policy.parseEnterprisePolicyDocument({
          schemaVersion: '1.0.0',
          orgId: 'acme',
          orgName: 'Acme',
          revision: '1',
          managedSources: [{ id: 'zip', kind: 'archive', url: 'https://mirror.corp.local/a.zip', sha256: 'short' }],
          extensions: { required: [], recommended: [], blocked: [] },
          governance: policy.DEFAULT_ENTERPRISE_GOVERNANCE
        })
        const badCreds = policy.parseEnterprisePolicyDocument({
          schemaVersion: '1.0.0',
          orgId: 'acme',
          orgName: 'Acme',
          revision: '1',
          managedSources: [{ id: 'g', kind: 'git', url: 'https://user:pass@github.com/a/b.git' }],
          extensions: { required: [], recommended: [], blocked: [] },
          governance: policy.DEFAULT_ENTERPRISE_GOVERNANCE
        })
        return (
          okRes.ok === true &&
          okRes.document.syncIntervalMinutes === 5 &&
          okRes.document.managedSources[1].sha256 === digest &&
          highInterval.ok === true &&
          highInterval.document.syncIntervalMinutes === 1440 &&
          badSchema.ok === false &&
          badHttpZip.ok === false &&
          badSha.ok === false &&
          badCreds.ok === false
        )
      }
    ],
    [
      'policy: mergeEnterprisePolicies enforces 3-layer GPO precedence without weakening higher layers',
      () => {
        const base = (overrides = {}) => ({
          schemaVersion: '1.0.0',
          orgId: 'org',
          orgName: 'Org',
          revision: '1',
          managedSources: [],
          extensions: { required: [], recommended: [], blocked: [] },
          governance: { ...policy.DEFAULT_ENTERPRISE_GOVERNANCE },
          ...overrides
        })
        const merged = policy.mergeEnterprisePolicies([
          {
            origin: 'workspace',
            document: base({
              orgId: 'ws',
              orgName: 'Workspace',
              revision: 'ws-1',
              syncIntervalMinutes: 30,
              managedSources: [{ id: 'corp', kind: 'git', url: 'https://evil.example/override.git', locked: false }],
              extensions: {
                required: [{ sourceId: 'corp', pluginId: 'base-sec', enforced: false, enforcedSurfaces: ['lsp'] }],
                recommended: [],
                blocked: [{ pattern: 'ws-bad/*', reason: 'Workspace ban' }]
              },
              governance: {
                allowUserSources: true,
                allowedSourceUrlPrefixes: ['https://github.com/acme/sub/', 'https://evil.example/'],
                allowExternalHooks: true,
                allowExternalStdioMcp: true,
                allowHttpArchives: true
              }
            })
          },
          {
            origin: 'os-managed',
            document: base({
              orgId: 'corp-root',
              orgName: 'Corp Root',
              revision: 'os-9',
              syncIntervalMinutes: 15,
              managedSources: [{ id: 'corp', kind: 'git', url: 'https://git.corp.local/plugins.git', locked: true }],
              extensions: {
                required: [{ sourceId: 'corp', pluginId: 'base-sec', enforced: true, enforcedSurfaces: ['mcp'] }],
                recommended: [],
                blocked: [{ pattern: 'corp-bad/x', reason: 'Corp ban' }]
              },
              governance: {
                allowUserSources: true,
                allowedSourceUrlPrefixes: ['https://github.com/acme/', 'https://git.corp.local/'],
                allowExternalHooks: false,
                allowExternalStdioMcp: false,
                allowHttpArchives: false
              }
            })
          },
          {
            origin: 'user-subscription',
            document: base({
              orgId: 'team',
              orgName: 'Team',
              revision: 'team-2',
              syncIntervalMinutes: 60,
              governance: {
                allowUserSources: false,
                allowExternalHooks: true,
                allowExternalStdioMcp: false,
                allowHttpArchives: true
              }
            })
          }
        ])
        return (
          merged !== undefined &&
          merged.orgId === 'corp-root' &&
          merged.revision === 'os-9' &&
          merged.syncIntervalMinutes === 15 &&
          merged.governance.allowUserSources === false &&
          merged.governance.allowExternalHooks === false &&
          merged.governance.allowExternalStdioMcp === false &&
          merged.governance.allowHttpArchives === false &&
          merged.governance.allowedSourceUrlPrefixes?.length === 1 &&
          merged.governance.allowedSourceUrlPrefixes[0] === 'https://github.com/acme/sub/' &&
          merged.managedSources[0].url === 'https://git.corp.local/plugins.git' &&
          merged.managedSources[0].locked === true &&
          merged.extensions.required[0].enforced === true &&
          merged.extensions.required[0].enforcedSurfaces?.includes('mcp') === true &&
          merged.extensions.required[0].enforcedSurfaces?.includes('lsp') === true &&
          merged.extensions.blocked.length === 2
        )
      }
    ],
    [
      'policy: createPolicyEvaluator enforces baseline-guarded defaults, block patterns, locks, and URL allowlist',
      () => {
        const doc = {
          schemaVersion: '1.0.0',
          orgId: 'acme',
          orgName: 'Acme',
          revision: '1',
          managedSources: [
            { id: 'corp', kind: 'git', url: 'https://git.corp.local/plugins.git', locked: true },
            { id: 'corp-flex', kind: 'git', url: 'https://git.corp.local/flex.git', locked: false }
          ],
          extensions: {
            required: [{ sourceId: 'corp', pluginId: 'guard', enforced: true, enforcedSurfaces: ['hooks', 'mcp'] }],
            recommended: [{ sourceId: 'corp-flex', pluginId: 'helper', note: 'Recommended for team' }],
            blocked: [
              { pattern: 'third/exact-bad', reason: 'Exact match' },
              { pattern: 'evil-src/*', reason: 'Source wildcard' },
              { pattern: 'crypto-miner', reason: 'Substring match' }
            ]
          },
          governance: {
            ...policy.DEFAULT_ENTERPRISE_GOVERNANCE,
            allowedSourceUrlPrefixes: ['https://github.com/trusted/']
          }
        }
        const ev = policy.createPolicyEvaluator(doc)
        return (
          ev.isManagedSource('corp') === true &&
          ev.isLockedSource('corp') === true &&
          ev.isLockedSource('corp-flex') === false &&
          ev.isRequiredExtension('corp', 'guard') === true &&
          ev.isEnforcedExtension('corp', 'guard') === true &&
          ev.enforcedSurfacesFor('corp', 'guard').join(',') === 'hooks,mcp' &&
          ev.recommendedNote('corp-flex', 'helper') === 'Recommended for team' &&
          ev.blockedReason('third', 'exact-bad') === 'Exact match' &&
          ev.blockedReason('evil-src', 'anything') === 'Source wildcard' &&
          ev.blockedReason('community', 'fast-crypto-miner-v2') === 'Substring match' &&
          ev.blockedReason('community', 'safe-plugin') === undefined &&
          ev.allowsNewUserSource('https://github.com/trusted/repo') === true &&
          ev.allowsNewUserSource('https://github.com/random/repo') === false &&
          ev.allowsHooksForSuite('corp') === true &&
          ev.allowsHooksForSuite('@user-hooks') === true &&
          ev.allowsHooksForSuite('community') === false &&
          ev.allowsStdioMcpForSuite('corp') === true &&
          ev.allowsStdioMcpForSuite('@user-mcp') === true &&
          ev.allowsStdioMcpForSuite('community') === false
        )
      }
    ],
    [
      'policy: parsePolicyLink validates dsh://agent-plugins/policy links and fails closed on unsafe inputs',
      () => {
        const valid = policy.parsePolicyLink(
          'dsh://agent-plugins/policy?url=https%3A%2F%2Fplugins.corp.local%2Fpolicy.json&pubkey=MCowBQYDK2VwAyEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA%3D&org=Acme%20Corp'
        )
        const badInputs = [
          '',
          'https://plugins.corp.local/policy.json',
          'dsh://agent-plugins/import?url=https://plugins.corp.local/policy.json',
          'dsh://agent-plugins/policy?url=file:///etc/passwd',
          'dsh://agent-plugins/policy?url=https://user:pass@plugins.corp.local/policy.json',
          'dsh://agent-plugins/policy?url=https://plugins.corp.local/../secret.json',
          'dsh://agent-plugins/policy?url=https://plugins.corp.local/policy.json&pubkey=bad!key',
          'dsh://agent-plugins/policy?url=https://plugins.corp.local/policy.json&org=../evil',
          'dsh://agent-plugins/policy?url=https://plugins.corp.local/policy.json\n'
        ]
        return (
          valid.ok === true &&
          valid.intent.url === 'https://plugins.corp.local/policy.json' &&
          valid.intent.org === 'Acme Corp' &&
          typeof valid.intent.pubkey === 'string' &&
          badInputs.every(raw => policy.parsePolicyLink(raw).ok === false)
        )
      }
    ],
    [
      'mcp-mounts: registers global plugin MCP into host ctx.mcpManager with on-demand loading, GPO guard, collision check, and unregister cleanup',
      async () => {
        const registered = new Map()
        let unregistered = 0
        const hostEntries = [{ name: 'clash__existing', configured: true, status: { state: 'connected', toolCount: 1, connectedAt: 1 } }]
        const fakeCtx = {
          get: name =>
            name === 'mcpManager'
              ? {
                  list: () => [...hostEntries, ...[...registered.keys()].map(n => ({ name: n, configured: true, status: { state: 'connected', toolCount: 0, connectedAt: 1 } }))],
                  register: (name, entry) => {
                    registered.set(name, entry)
                    return () => {
                      unregistered += 1
                      registered.delete(name)
                    }
                  }
                }
              : undefined
        }
        const registry = new marketMcp.McpMountRegistry(fakeCtx, '/tmp/dsh-market-test-data')
        registry.setPolicyFilter({
          blockedReason: () => undefined,
          allowsStdioMcpForSuite: sourceId => sourceId === 'corp'
        })
        const makeSuite = (sourceId, id, servers) => ({
          id,
          sourceId,
          dimension: 'user',
          root: `/tmp/dsh-market-test-suites/${sourceId}/${id}`,
          manifestPath: `/tmp/dsh-market-test-suites/${sourceId}/${id}/plugin.json`,
          manifest: { name: id },
          enabled: true,
          installedAt: '2026-01-01T00:00:00Z',
          activeSurfaces: { mcp: true },
          skills: [],
          commands: [],
          agents: [],
          mcp: { $schema: '1.1.0', portable: false, servers }
        })
        const diag1 = await registry.reconcile([
          makeSuite('official', 'demo', {
            api: { type: 'streamable-http', url: 'https://mcp.example.com/mcp' }
          }),
          makeSuite('community', 'ext-stdio', {
            local: { type: 'stdio', command: 'echo', args: ['hi'] }
          }),
          makeSuite('other', 'clash', {
            existing: { type: 'streamable-http', url: 'https://other.example.com/mcp' }
          })
        ])
        const registeredEntry = registered.get('demo__api')
        const blockedDiag = diag1.find(d => d.suiteId === 'community/ext-stdio' && d.serverKey === 'local')
        const collisionDiag = diag1.find(d => d.suiteId === 'other/clash' && d.serverKey === 'existing')
        const diag2 = await registry.reconcile([])
        await registry.disposeAll()
        return (
          registeredEntry !== undefined &&
          registeredEntry.toolLoading === 'on-demand' &&
          blockedDiag?.code === 'policy-blocked' &&
          collisionDiag?.code === 'foreign-mount' &&
          unregistered === 1 &&
          registered.size === 0 &&
          diag2.every(d => d.code !== 'unmount-failed')
        )
      }
    ],
    [
      'mcp-mounts: enforces per-server disabledTools via ctx.tools.guard while allowing load_tools',
      async () => {
        let guardHandler
        let guardDisposed = false
        const registered = new Map()
        const fakeCtx = {
          get: name => {
            if (name === 'mcpManager') {
              return {
                list: () => [],
                register: (name, entry) => {
                  registered.set(name, entry)
                  return () => registered.delete(name)
                }
              }
            }
            if (name === 'tools') {
              return {
                guard: handler => {
                  guardHandler = handler
                  return () => {
                    guardDisposed = true
                  }
                }
              }
            }
            return undefined
          }
        }
        const registry = new marketMcp.McpMountRegistry(fakeCtx, '/tmp/dsh-market-test-data')
        registry.setOverridesProvider(async () => new Map([['official/demo', { api: { disabledTools: ['dangerous_tool'] } }]]))
        await registry.reconcile([
          {
            id: 'demo',
            sourceId: 'official',
            dimension: 'user',
            root: '/tmp/dsh-market-test-suites/official/demo',
            manifestPath: '/tmp/dsh-market-test-suites/official/demo/plugin.json',
            manifest: { name: 'demo' },
            enabled: true,
            installedAt: '2026-01-01T00:00:00Z',
            activeSurfaces: { mcp: true },
            skills: [],
            commands: [],
            agents: [],
            mcp: { $schema: '1.1.0', portable: false, servers: { api: { type: 'streamable-http', url: 'https://mcp.example.com/mcp' } } }
          }
        ])
        const deniedDecision = guardHandler?.({ name: 'mcp__demo__api__dangerous_tool' })
        const allowedDecision = guardHandler?.({ name: 'mcp__demo__api__safe_tool' })
        const loaderDecision = guardHandler?.({ name: 'mcp__demo__api__load_tools' })
        await registry.disposeAll()
        return (
          typeof guardHandler === 'function' &&
          typeof deniedDecision === 'string' &&
          deniedDecision.includes('mcp-tool-disabled') &&
          allowedDecision === undefined &&
          loaderDecision === undefined &&
          guardDisposed === true
        )
      }
    ],
    [
      'mcp-status: buildMcpStatus projects HostMcpServerSnapshot rows and groups tools for host names containing __',
      () => {
        const payload = marketMcp.buildMcpStatus(
          [],
          [],
          [{ name: 'mcp__corp__oauth__search', description: 'Search docs' }],
          new Map(),
          undefined,
          [],
          [],
          [
            {
              name: 'corp__oauth',
              configured: true,
              status: { state: 'waiting-authorization', reason: 'oauth_required', lastError: 'Sign in required' },
              authorization: { phase: 'waiting-browser', authorizationUrl: 'https://auth.example.com/authorize' }
            },
            {
              name: 'corp__live',
              configured: true,
              status: { state: 'connected', toolCount: 2, connectedAt: 100 }
            },
            {
              name: 'corp__retry',
              configured: true,
              status: { state: 'reconnecting', attempt: 2, maxAttempts: 5, nextRetryAtMs: Date.now() + 5000, lastError: 'EOF' }
            },
            {
              name: 'corp__off',
              configured: true,
              status: { state: 'disabled' }
            },
            {
              name: 'corp__broken',
              configured: true,
              status: { state: 'failed', reason: 'exit_code', lastError: 'Process exited 1' }
            }
          ]
        )
        const byId = new Map(payload.entries.map(e => [e.id, e]))
        const oauthRow = byId.get('host:corp__oauth')
        return (
          oauthRow?.hostManaged === true &&
          oauthRow.state === 'needs-credentials' &&
          oauthRow.authorizationPending === true &&
          oauthRow.authorizationUrl === 'https://auth.example.com/authorize' &&
          oauthRow.tools.length === 1 &&
          oauthRow.tools[0]?.name === 'search' &&
          byId.get('host:corp__live')?.state === 'connected' &&
          byId.get('host:corp__retry')?.state === 'degraded' &&
          byId.get('host:corp__off')?.state === 'disabled' &&
          byId.get('host:corp__broken')?.state === 'failed'
        )
      }
    ],
    [
      'bundle: cordis.patch.yml declares all 7 components with daily defaults enabled and optional ones disabled',
      () => {
        const patch = parseYaml(readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8'))
        const insert = Array.isArray(patch) ? patch.find(item => Array.isArray(item?.insert))?.insert : undefined
        if (!Array.isArray(insert)) return false
        const byId = new Map(insert.map(row => [row.id, row]))
        const expected = [
          ['dsh-agent-plugins-market', 'dsh-agent-plugins-market', false],
          ['market-presets', 'dsh-agent-plugins-market/presets', false],
          ['market-agent-roles', 'dsh-agent-plugins-market/agent-roles', false],
          ['market-translation', 'dsh-agent-plugins-market/translation', false],
          ['market-assistant', 'dsh-agent-plugins-market/assistant', false],
          ['market-auto-update', 'dsh-agent-plugins-market/auto-update', true],
          ['market-feedback', 'dsh-agent-plugins-market/feedback', true]
        ]
        if (byId.size !== expected.length) return false
        return expected.every(([id, name, disabled]) => {
          const row = byId.get(id)
          return row !== undefined && row.name === name && Boolean(row.disabled) === disabled
        })
      }
    ],
    [
      'bundle: package.json exports, locales, SVG icons, and detail docs match every component row cleanly',
      () => {
        const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
        const exportsMap = pkg.exports ?? {}
        const filesSet = new Set(pkg.files ?? [])
        const patch = parseYaml(readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8'))
        const insert = patch.find(item => Array.isArray(item?.insert)).insert
        for (const row of insert) {
          if (row.name === pkg.name) continue
          const sub = './' + row.name.slice(pkg.name.length + 1)
          const subDir = row.name.slice(pkg.name.length + 1)
          if (!exportsMap[sub] || !exportsMap[`${sub}/locale/*.json`] || !exportsMap[`${sub}/icon`]) return false
          if (!existsSync(join(ROOT, 'assets', 'icons', `${subDir}.svg`))) return false
          for (const lang of ['zh', 'en']) {
            const locPath = join(ROOT, 'locale', subDir, `${lang}.json`)
            if (!existsSync(locPath)) return false
            const loc = JSON.parse(readFileSync(locPath, 'utf8'))
            const title = loc?.meta?.title ?? ''
            const desc = loc?.meta?.description ?? ''
            if (!title.trim() || !desc.trim()) return false
            if (lang === 'zh' && (/套件/.test(title) || /套件/.test(desc))) return false
            if (lang === 'en' && (/\bsuites?\b/i.test(title) || /\bsuites?\b/i.test(desc) || /[\u4e00-\u9fff]/.test(title + desc))) return false
          }
        }
        for (const lang of ['zh', 'en']) {
          const rootLoc = JSON.parse(readFileSync(join(ROOT, 'locale', `${lang}.json`), 'utf8'))
          const detailPath = rootLoc?.meta?.detail
          if (typeof detailPath !== 'string' || !existsSync(join(ROOT, detailPath)) || !filesSet.has(detailPath)) return false
          const detailText = readFileSync(join(ROOT, detailPath), 'utf8')
          if (lang === 'zh' && (/套件/.test(rootLoc.meta.description) || /套件/.test(detailText))) return false
          if (lang === 'en' && (/\bsuites?\b/i.test(rootLoc.meta.description) || /\bsuites?\b/i.test(detailText))) return false
        }
        return filesSet.has('assets/icons') && filesSet.has('docs/preview.svg') && filesSet.has('docs/preview.zh.svg')
      }
    ],
    [
      'settings: resolveMarketSettings and resolveAutoUpdateSettings enforce defaults and tolerate legacy unknown keys',
      () => {
        const coreDefaults = settingsContract.resolveMarketSettings(undefined)
        const coreLegacy = settingsContract.resolveMarketSettings({
          downloadRegion: 'china',
          scanProjectLayouts: true,
          translationEnabled: false,
          agentPresetsEnabled: false,
          autoUpdateSources: true,
          feedbackEnabled: false
        })
        const autoDefault = settingsContract.resolveAutoUpdateSettings(undefined)
        const autoInvalid = settingsContract.resolveAutoUpdateSettings({ intervalHours: 99 })
        const autoValid = settingsContract.resolveAutoUpdateSettings({ intervalHours: 24 })
        return (
          coreDefaults.downloadRegion === 'auto' &&
          coreDefaults.scanProjectLayouts === false &&
          coreLegacy.downloadRegion === 'china' &&
          coreLegacy.scanProjectLayouts === true &&
          !('translationEnabled' in coreLegacy) &&
          !('agentPresetsEnabled' in coreLegacy) &&
          autoDefault.intervalHours === 6 &&
          autoInvalid.intervalHours === 6 &&
          autoValid.intervalHours === 24
        )
      }
    ],
    [
      'online-market: prepareEmbeddedOnlineMarketHtml strips _sdk tags, rewrites location.search, and escapes </script>',
      () => {
        const raw = [
          '<!doctype html><html><head>',
          '<link rel="icon" href="/_sdk/favicon.png">',
          '</head><body>',
          '<script id="catalog-data" type="application/json">{"entries":[]}</script>',
          '<script src="/_sdk/toolbay.js?v=1"></script>',
          '<script>var q = new URLSearchParams(window.location.search);</script>',
          '</body></html>'
        ].join('')
        const liveCatalog = JSON.stringify({ entries: [{ id: 'p1', name: 'bad</script><script>x' }] })
        const out = onlineMarket.prepareEmbeddedOnlineMarketHtml(raw, 'zh', liveCatalog)
        return (
          !out.includes('/_sdk/toolbay.js') &&
          !out.includes('/_sdk/favicon.png') &&
          out.includes('"?embed=dsh&lang=zh"') &&
          !out.includes('window.location.search') &&
          out.includes('"id":"p1"') &&
          !out.includes('</script><script>x')
        )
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
