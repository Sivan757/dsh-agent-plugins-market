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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
  const toolObserver = await importLib('packages/market-runtime/src/runtime/host/tool-registry-observer.js')
  const manifests = await importLib('packages/market-catalog/src/scanning/manifests.js')
  const lspSpec = await importLib('packages/market-catalog/src/scanning/lsp-spec.js')
  const scanResolvers = await importLib('packages/market-catalog/src/scanning/scan-resolvers.js')
  const marketTools = await importLib('packages/market-runtime/src/runtime/host/market-assistant-tools.js')
  const marketRuntime = await importLib('packages/market-runtime/src/index.js')
  const marketAuthor = await importLib('packages/market-runtime/src/runtime/host/market-author-tool.js')
  const marketApproval = await importLib('packages/market-runtime/src/runtime/host/market-tool-approval.js')
  const marketLsp = await importLib('packages/market-lsp/src/index.js')
  const importLink = await importLib('packages/market-contracts/src/contracts/import-link.js')
  const policy = await importLib('packages/market-contracts/src/contracts/policy.js')
  const marketMcp = await importLib('packages/market-mcp/src/index.js')
  const marketMcpConfig = await importLib('packages/market-mcp/src/application/mcp/mcp-config.js')
  const settingsContract = await importLib('packages/market-contracts/src/contracts/settings.js')
  const textMasking = await importLib('packages/market-translation/src/runtime/host/text-masking.js')

  const createToolHarness = (overrides = {}) => {
    const calls = { addSource: 0, refreshSource: 0, install: 0, setEnabled: 0, savePreset: 0 }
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
      name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME,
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
          h1.tool?.name === marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME &&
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
      'market-assistant: plugin install dry-run never mutates and rejects non-https sourceUrl',
      async () => {
        const h = createToolHarness()
        const badProto = await h.run({ action: 'plugin', subAction: 'install', sourceUrl: 'http://insecure.example.com/repo.git', confirm: true })
        const dryRun = await h.run({
          action: 'plugin',
          subAction: 'install',
          sourceUrl: 'https://github.com/example/plugins.git',
          pluginId: 'mcp-suite',
          confirm: false
        })
        const callsAfterDryRun = { ...h.calls }
        const confirmed = await h.run({ action: 'plugin', subAction: 'install', sourceId: 'official', pluginId: 'mcp-suite', confirm: true })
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
      'market-assistant: agent_plugins_manage rejects removed legacy actions cleanly and manages presets via inspect + preset',
      async () => {
        const h = createToolHarness()
        const legacyRejected = []
        for (const badArgs of [
          { action: 'install_plugin', sourceId: 'official', pluginId: 'mcp-suite' },
          { action: 'create_personal_resource', kind: 'skill', name: 'x', description: 'y', body: 'z' },
          { action: 'mcp_status' },
          { action: 'manage_preset', subAction: 'list' },
          { action: 'toggle', scope: 'surface', surface: 'mcp', enabled: false }
        ]) {
          try {
            const out = await h.run(badArgs)
            legacyRejected.push(out?.ok === false)
          } catch (error) {
            legacyRejected.push(String(error?.message ?? error).includes('invalid arguments'))
          }
        }
        const listed = await h.run({ action: 'inspect', target: 'presets' })
        const drySave = await h.run({
          action: 'preset',
          subAction: 'create',
          name: 'Focused',
          enabledIds: ['official/lsp-suite'],
          confirm: false
        })
        const callsAfterDrySave = h.calls.savePreset
        const saved = await h.run({
          action: 'preset',
          subAction: 'create',
          name: 'Focused',
          enabledIds: ['official/lsp-suite'],
          confirm: true
        })
        h.dispose()
        return (
          legacyRejected.length === 5 &&
          legacyRejected.every(Boolean) &&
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
      'tool-registry-observer: inspectToolRegistry reads getAll() and falls back to schemas()',
      () => {
        const fromGetAll = toolObserver.inspectToolRegistry({
          getAll: () => [
            { name: 'read_file', description: 'Non-MCP tool' },
            { name: 'mcp__suite__echo', description: 'Echo tool', parameters: { type: 'object' } }
          ]
        })
        const fromFallback = toolObserver.inspectToolRegistry({
          getAll: () => {
            throw new Error('scoped getAll unsupported')
          },
          schemas: () => [{ name: 'mcp__legacy__ping', description: 'Ping' }]
        })
        const fromLegacyOnly = toolObserver.inspectToolRegistry({
          schemas: () => [{ name: 'mcp__old__pong', description: 'Pong' }]
        })
        return (
          fromGetAll.length === 1 &&
          fromGetAll[0]?.name === 'mcp__suite__echo' &&
          fromGetAll[0]?.description === 'Echo tool' &&
          fromFallback.length === 1 &&
          fromFallback[0]?.name === 'mcp__legacy__ping' &&
          fromLegacyOnly.length === 1 &&
          fromLegacyOnly[0]?.name === 'mcp__old__pong'
        )
      }
    ],
    [
      'manifests: parses extensions["com.deepseek.harness"].mcpServers.<name>.toolLoading and fails closed on invalid values',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-market-manifest-'))
        try {
          writeFileSync(
            join(dir, 'plugin.json'),
            JSON.stringify({
              $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
              name: 'tool-loading-demo',
              version: '1.0.0',
              description: 'Tool loading test',
              extensions: {
                'com.deepseek.harness': {
                  schemaVersion: '1.0.0',
                  mcpServers: {
                    eager_srv: { toolLoading: 'eager' },
                    ondemand_srv: { toolLoading: 'on-demand' },
                    bad_srv: { toolLoading: 'always', startupTimeoutMs: 5000 }
                  }
                }
              }
            })
          )
          const errors = []
          const notes = []
          const parsed = await manifests.readManifest(dir, errors, undefined, [], notes)
          const servers = parsed?.harness?.mcpServers ?? {}
          return (
            errors.length === 0 &&
            servers.eager_srv?.toolLoading === 'eager' &&
            servers.ondemand_srv?.toolLoading === 'on-demand' &&
            servers.bad_srv?.toolLoading === undefined &&
            servers.bad_srv?.startupTimeoutMs === 5000 &&
            notes.some(n => n.includes('bad_srv.toolLoading'))
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    ],
    [
      'scan-resolvers: agent-plugin-v1 discovers com.deepseek.harness/output-styles/*.md only when namespace schemaVersion 1.0.0 is declared',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-market-ns-styles-'))
        try {
          const openRoot = join(dir, 'open-suite')
          mkdirSync(join(openRoot, 'com.deepseek.harness', 'output-styles'), { recursive: true })
          writeFileSync(
            join(openRoot, 'plugin.json'),
            JSON.stringify({
              $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
              name: 'open-suite',
              version: '1.0.0',
              description: 'Open namespace output styles',
              extensions: {
                'com.deepseek.harness': { schemaVersion: '1.0.0' }
              }
            })
          )
          writeFileSync(
            join(openRoot, 'com.deepseek.harness', 'output-styles', 'concise.md'),
            '---\nname: concise-reviewer\ndescription: Short reviews\nkeep-coding-instructions: true\n---\n\nLead with severity.'
          )

          const closedRoot = join(dir, 'closed-suite')
          mkdirSync(join(closedRoot, 'com.deepseek.harness', 'output-styles'), { recursive: true })
          mkdirSync(join(closedRoot, 'output-styles'), { recursive: true })
          writeFileSync(
            join(closedRoot, 'plugin.json'),
            JSON.stringify({
              $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
              name: 'closed-suite',
              version: '1.0.0',
              description: 'Undeclared namespace'
            })
          )
          writeFileSync(join(closedRoot, 'com.deepseek.harness', 'output-styles', 'ignored.md'), '---\ndescription: Ignored\n---\n\nShould not mount.')
          writeFileSync(join(closedRoot, 'output-styles', 'root-ignored.md'), '---\ndescription: Root ignored\n---\n\nShould note unread root dir.')

          const openNotes = []
          const openSuite = await scanResolvers.readSuite(openRoot, 'test-src', 'user', undefined, openNotes)
          const closedNotes = []
          const closedSuite = await scanResolvers.readSuite(closedRoot, 'test-src', 'user', undefined, closedNotes)

          return (
            openSuite?.manifest.layout === 'agent-plugin-v1' &&
            openSuite.styles?.length === 1 &&
            openSuite.styles[0]?.name === 'concise-reviewer' &&
            openSuite.styles[0]?.description === 'Short reviews' &&
            openSuite.styles[0]?.keepCodingInstructions === true &&
            openSuite.styles[0]?.body === 'Lead with severity.' &&
            openSuite.surfaces.outputStyles === 1 &&
            closedSuite?.manifest.layout === 'agent-plugin-v1' &&
            closedSuite.styles === undefined &&
            closedSuite.surfaces.outputStyles === undefined &&
            closedNotes.some(n => n.includes('"output-styles/" is outside the portable layout'))
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    ],
    [
      'mcp-health: McpHealthMonitor skips owner === undefined and forget() clears uninstalled plugin servers',
      () => {
        const events = []
        let owned = true
        const monitor = new marketMcp.McpHealthMonitor({
          owner: serverName => (owned && serverName === 'plugin__srv' ? { suiteId: 'official/plugin', serverKey: 'srv' } : undefined),
          minAttempts: 1,
          minUptimeMs: 0,
          schedule: run => {
            run()
            return () => {}
          }
        })
        monitor.subscribe(event => events.push(event))
        monitor.observe({ serverName: 'host__srv', phase: 'failed', since: 1, attempt: 1, maxAttempts: 1, error: 'host down' })
        monitor.observe({ serverName: 'host__srv', phase: 'reconnecting', since: 2, attempt: 3, maxAttempts: 5, error: 'host retry' })
        const hostIgnored = monitor.unhealthy().length === 0 && events.length === 0
        monitor.observe({ serverName: 'plugin__srv', phase: 'failed', since: 3, attempt: 1, maxAttempts: 1, error: 'plugin down' })
        const pluginRecorded = monitor.unhealthy().length === 1 && events.length === 1 && events[0]?.kind === 'stopped'
        owned = false
        monitor.forget('plugin__srv')
        const forgottenClean = monitor.unhealthy().length === 0
        monitor.observe({ serverName: 'plugin__srv', phase: 'connected', since: 4, attempt: 0, maxAttempts: 0 })
        const noFalseRecovery = events.length === 1
        monitor.dispose()
        return hostIgnored && pluginRecorded && forgottenClean && noFalseRecovery
      }
    ],
    [
      'mcp-mounts: fingerprintOf ignores disabledTools (updates guard in-place) and forceRemount avoids retiring foreign-mount race',
      async () => {
        let guardHandler
        let registerCalls = 0
        let unregisterCalls = 0
        const activeRegistered = new Set()
        const retiring = new Set()
        let disabledTools = ['tool_a']
        const fakeCtx = {
          get: name => {
            if (name === 'mcpManager') {
              return {
                list: () => [
                  { name: 'host__owned', configured: true, status: { state: 'connected', toolCount: 1, connectedAt: 1 } },
                  ...[...activeRegistered].map(n => ({ name: n, configured: true, status: { state: 'connected', toolCount: 2, connectedAt: 1 } })),
                  ...[...retiring].map(n => ({ name: n, configured: false, status: { state: 'closed' } }))
                ],
                register: name => {
                  registerCalls += 1
                  activeRegistered.add(name)
                  retiring.delete(name)
                  return () => {
                    unregisterCalls += 1
                    activeRegistered.delete(name)
                    retiring.add(name)
                  }
                }
              }
            }
            if (name === 'tools') {
              return {
                guard: handler => {
                  guardHandler = handler
                  return () => {}
                }
              }
            }
            return undefined
          }
        }
        const registry = new marketMcp.McpMountRegistry(fakeCtx, '/tmp/dsh-market-test-data')
        registry.setOverridesProvider(async () => new Map([['official/demo', { api: { disabledTools } }]]))
        const suite = {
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
          mcp: { $schema: '1.1.0', portable: false, servers: { api: { type: 'streamable-http', url: 'https://mcp.example.com/v1' } } }
        }
        const hostConflictSuite = {
          ...suite,
          id: 'host',
          mcp: { $schema: '1.1.0', portable: false, servers: { owned: { type: 'streamable-http', url: 'https://mcp.example.com/host' } } }
        }
        const diag1 = await registry.reconcile([suite, hostConflictSuite])
        const hostRejected = diag1.some(d => d.suiteId === 'official/host' && d.serverKey === 'owned' && d.code === 'foreign-mount')
        const blockedA1 = typeof guardHandler?.({ name: 'mcp__demo__api__tool_a' }) === 'string'
        const allowedB1 = guardHandler?.({ name: 'mcp__demo__api__tool_b' }) === undefined
        disabledTools = ['tool_b']
        const diag2 = await registry.reconcile([suite])
        const inPlaceNoRemount = registerCalls === 1 && unregisterCalls === 0 && diag2.length === 0
        const allowedA2 = guardHandler?.({ name: 'mcp__demo__api__tool_a' }) === undefined
        const blockedB2 = typeof guardHandler?.({ name: 'mcp__demo__api__tool_b' }) === 'string'
        marketMcp.recordMcpConnection({ serverName: 'demo__api', phase: 'failed', since: 1, attempt: 1, maxAttempts: 1, error: 'down' })
        registry.forceRemount('official/demo', 'api')
        const diag3 = await registry.reconcile([suite])
        const remountedCleanly = registerCalls === 2 && unregisterCalls === 1 && diag3.length === 0
        await registry.reconcile([])
        const connectionCleared = !marketMcp.mcpConnectionSnapshot().some(obs => obs.serverName === 'demo__api')
        await registry.disposeAll()
        return (
          hostRejected &&
          diag1.filter(d => d.suiteId === 'official/demo').length === 0 &&
          blockedA1 &&
          allowedB1 &&
          inPlaceNoRemount &&
          allowedA2 &&
          blockedB2 &&
          remountedCleanly &&
          connectionCleared
        )
      }
    ],
    [
      'mcp-service: canReauthorize stays false for unreachable http_down and true for configured/challenged OAuth',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-market-mcp-service-'))
        try {
          mkdirSync(dir, { recursive: true })
          const suites = [
            {
              id: 'http',
              sourceId: 'official',
              dimension: 'user',
              root: dir,
              manifestPath: join(dir, 'plugin.json'),
              manifest: { name: 'http' },
              enabled: true,
              installedAt: '2026-01-01T00:00:00Z',
              activeSurfaces: { mcp: true },
              skills: [],
              commands: [],
              agents: [],
              mcp: {
                $schema: '1.1.0',
                portable: false,
                servers: {
                  http_down: { type: 'streamable-http', url: 'http://127.0.0.1:19999/mcp' },
                  http_401: { type: 'streamable-http', url: 'https://context7.example.com/mcp' },
                  http_oauth: { type: 'streamable-http', url: 'https://oauth.example.com/mcp', auth: { enabled: true } }
                }
              }
            }
          ]
          const service = new marketMcp.McpService(
            {
              dataRoot: dir,
              snapshots: { readUserCatalog: async () => ({ suites }), readInstalledCatalog: async () => ({ suites }) }
            },
            {
              localePreference: () => 'en',
              mcpToolSnapshot: () => [],
              mcpDemandedMounts: () => [],
              mcpConnections: () => [
                { serverName: 'http__http_down', phase: 'reconnecting', since: 1, attempt: 2, maxAttempts: 10, error: 'connect ECONNREFUSED' },
                { serverName: 'http__http_401', phase: 'reconnecting', since: 2, attempt: 2, maxAttempts: 10, error: 'HTTP 401 Unauthorized' }
              ],
              mcpHostServers: () => [],
              mcpHostAuthorize: async () => ({}),
              mcpBackend: async () => 'host'
            },
            {},
            (_kind, _id, fields) => ({ pending: 0, fields })
          )
          const status = await service.status()
          const byKey = new Map(status.entries.map(e => [e.serverKey, e]))
          return (
            byKey.get('http_down')?.canReauthorize === false &&
            byKey.get('http_401')?.state === 'degraded' &&
            byKey.get('http_401')?.canReauthorize === true &&
            byKey.get('http_oauth')?.canReauthorize === true
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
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
      'bundle: cordis.patch.yml declares all 6 components with daily defaults enabled and optional ones disabled',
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
          ['market-auto-update', 'dsh-agent-plugins-market/auto-update', true]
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
      'translation-masking: protects product/brand nouns (ego-browser, Claude Code, Aikido, AI Agents) while allowing plain prose words',
      () => {
        const maskedBrand = textMasking.maskText('Prefer ego-browser and Claude Code for AI Agents over Aikido, or move the cursor.')
        const restoredBrand = textMasking.unmaskText(maskedBrand.text, maskedBrand.placeholders)
        const values = [...maskedBrand.placeholders.values()]
        return (
          values.includes('ego-browser') &&
          values.includes('Claude Code') &&
          values.includes('AI Agents') &&
          values.includes('Aikido') &&
          !values.includes('cursor') &&
          maskedBrand.text.includes('cursor') &&
          restoredBrand === 'Prefer ego-browser and Claude Code for AI Agents over Aikido, or move the cursor.'
        )
      }
    ],
    [
      'market-assistant: validateMarkdownResourceName and agent_plugins_author upsert_markdown enforce per-surface naming and dry-run rules',
      async () => {
        const cmdOk = marketTools.validateMarkdownResourceName('commands', 'git/commit_msg') === undefined
        const agentOk = marketTools.validateMarkdownResourceName('agents', 'review/code-audit') === undefined
        const agentBadUnderscore = marketTools.validateMarkdownResourceName('agents', 'review/bad_name') !== undefined
        const skillNestedBad = marketTools.validateMarkdownResourceName('skills', 'nested/skill') !== undefined
        const skillUnderscoreBad = marketTools.validateMarkdownResourceName('skills', 'bad_skill') !== undefined
        const styleTraversalBad = marketTools.validateMarkdownResourceName('output_styles', '../x') !== undefined

        let authorTool = null
        let createCount = 0
        const panel = {
          list: async () => [],
          get: async () => undefined,
          create: async n => {
            createCount += 1
            return { path: `/tmp/agents/${n}.md`, name: n }
          },
          update: async () => {},
          remove: async () => {}
        }
        const dispose = marketAuthor.mountMarketAuthorTool(
          {
            get: name =>
              name === 'tools'
                ? {
                    register: def => {
                      authorTool = def
                      return () => {}
                    }
                  }
                : undefined
          },
          {
            agentsRoot: '/tmp/agents',
            defaultWorkspace: '/tmp/workspace',
            panels: { skills: panel, commands: panel, agents: panel },
            notifyPanelsChanged: async () => {},
            outputStyles: async () => ({ workspace: '/tmp/workspace', selected: '', styles: [] }),
            selectOutputStyle: async () => {},
            saveUserOutputStyle: async () => {},
            removeUserOutputStyle: async () => {},
            readInstructions: async () => ({ available: true, budget: 32768, maxSourceBytes: 16384, total: 0, rows: [] }),
            saveInstruction: async () => {},
            deleteInstruction: async () => ({ aliases: [], targetIsLink: false }),
            readHooksOverview: async () => ({ rows: [] }),
            appendUserHook: async () => '/tmp/agents/hooks/hooks.json',
            runHookDryRun: async () => ({ cwd: '/tmp/workspace', exitCode: 0, stdout: '', stderr: '', durationMs: 0, timedOut: false, truncated: false }),
            mcpStatus: async () => ({
              entries: [],
              totals: { all: 0, connected: 0, degraded: 0, failed: 0, needsCredentials: 0, orphaned: 0, disabled: 0, foreign: 0 },
              backend: 'host'
            }),
            serverConfig: async (kind, id) => ({ kind, id, key: 's', editable: true, config: {} }),
            saveServerConfig: async () => {},
            setMcpOverride: async () => {},
            setMcpServerEnabled: async () => {},
            setMcpServerToolEnabled: async () => {},
            restartMcpServer: async () => {},
            probeMcpServer: async () => ({ ok: true }),
            lspStatus: async () => ({ entries: [], totals: { all: 0, mounted: 0, disabled: 0, failed: 0, conflict: 0 } }),
            lspServers: async () => ({}),
            addLspServer: async () => {},
            setLspServerEnabled: async () => {},
            restartLspServers: async () => {},
            removeDirectLspServer: async () => {}
          }
        )
        const execCtx = {
          callId: 'c1',
          rootCallId: 'c1',
          name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME,
          arguments: {},
          signal: new AbortController().signal,
          deferContext: () => {},
          concludeTurn: () => {}
        }
        const skillPreview = await authorTool.execute(
          { action: 'upsert_markdown', kind: 'skills', mode: 'create', name: 'code-audit', description: 'Audit code', body: 'Check edges.', confirm: false },
          execCtx
        )
        const createsBeforeConfirm = createCount
        const cmdCreate = await authorTool.execute(
          {
            action: 'upsert_markdown',
            kind: 'commands',
            mode: 'create',
            name: 'git/commit_msg',
            description: 'Draft commit message',
            body: 'Summarize staged changes.',
            confirm: true
          },
          execCtx
        )
        const agentCreate = await authorTool.execute(
          { action: 'upsert_markdown', kind: 'agents', mode: 'create', name: 'review/code-audit', description: 'Review code', body: 'Inspect diffs carefully.', confirm: true },
          execCtx
        )
        const agentReject = await authorTool.execute(
          { action: 'upsert_markdown', kind: 'agents', mode: 'create', name: 'review/bad_name', description: 'Bad agent', body: 'Nope.', confirm: true },
          execCtx
        )
        dispose()
        return (
          cmdOk &&
          agentOk &&
          agentBadUnderscore &&
          skillNestedBad &&
          skillUnderscoreBad &&
          styleTraversalBad &&
          skillPreview.ok === true &&
          skillPreview.dryRun === true &&
          typeof skillPreview.previewMarkdown === 'string' &&
          skillPreview.previewMarkdown.includes('name: code-audit') &&
          createsBeforeConfirm === 0 &&
          cmdCreate.ok === true &&
          cmdCreate.name === 'git/commit_msg' &&
          agentCreate.ok === true &&
          agentCreate.name === 'review/code-audit' &&
          agentReject.ok === false
        )
      }
    ],
    [
      'market-assistant: agent_plugins_manage inspect, source, plugin, and preset enforce dry-run vs confirm:true',
      async () => {
        const extCalls = {
          addSource: 0,
          uninstall: 0,
          setEnabled: 0,
          savePreset: 0,
          updatePreset: 0,
          deletePreset: 0,
          setDefaultPreset: 0
        }
        let presetsState = {
          revision: 2,
          defaultPresetId: 'p1',
          presets: [{ id: 'p1', name: 'Default', revision: 1, enabledIds: ['market:official/lsp-suite'] }]
        }
        const h = createToolHarness({
          addSource: async input => {
            extCalls.addSource += 1
            return { id: 'local-src', url: input.url, kind: input.kind ?? 'git', local: input.local === true }
          },
          uninstall: async () => {
            extCalls.uninstall += 1
          },
          setEnabled: async () => {
            extCalls.setEnabled += 1
          },
          inventory: async () => [{ id: 'market:official/lsp-suite', face: 'market', name: 'TypeScript Intelligence', source: 'official', available: true }],
          listPresets: async () => presetsState,
          savePreset: async (_ws, input) => {
            extCalls.savePreset += 1
            presetsState = {
              revision: presetsState.revision + 1,
              defaultPresetId: presetsState.defaultPresetId,
              presets: [...presetsState.presets, { id: 'p2', name: input.name, revision: 1, enabledIds: input.enabledIds }]
            }
            return presetsState
          },
          updatePreset: async (_ws, _rev, id, input) => {
            extCalls.updatePreset += 1
            presetsState = {
              revision: presetsState.revision + 1,
              defaultPresetId: presetsState.defaultPresetId,
              presets: presetsState.presets.map(p => (p.id === id ? { ...p, name: input.name, enabledIds: input.enabledIds, revision: p.revision + 1 } : p))
            }
            return presetsState
          },
          deletePreset: async (_ws, _rev, id) => {
            extCalls.deletePreset += 1
            presetsState = {
              revision: presetsState.revision + 1,
              defaultPresetId: presetsState.defaultPresetId === id ? null : presetsState.defaultPresetId,
              presets: presetsState.presets.filter(p => p.id !== id)
            }
            return presetsState
          },
          setDefaultPreset: async (_ws, _rev, id) => {
            extCalls.setDefaultPreset += 1
            presetsState = { ...presetsState, revision: presetsState.revision + 1, defaultPresetId: id }
            return presetsState
          }
        })

        const inspectSources = await h.run({ action: 'inspect', target: 'sources' })
        const inspectInv = await h.run({ action: 'inspect', target: 'inventory' })
        const inspectPresets = await h.run({ action: 'inspect', target: 'presets' })

        const srcDryLocal = await h.run({ action: 'source', subAction: 'add', kind: 'local', url: '/tmp/local-plugins', confirm: false })
        const srcDryHttps = await h.run({ action: 'source', subAction: 'add', url: 'https://github.com/example/more.git' })
        const srcDryZero = extCalls.addSource === 0
        const srcConfirmed = await h.run({ action: 'source', subAction: 'add', kind: 'local', url: '/tmp/local-plugins', confirm: true })

        const pluginDry = await h.run({ action: 'plugin', subAction: 'enable', sourceId: 'official', suiteId: 'mcp-suite' })
        const pluginEnable = await h.run({ action: 'plugin', subAction: 'enable', sourceId: 'official', suiteId: 'mcp-suite', confirm: true })
        const pluginDisable = await h.run({ action: 'plugin', subAction: 'disable', sourceId: 'official', suiteId: 'mcp-suite', confirm: true })
        const pluginUninstall = await h.run({ action: 'plugin', subAction: 'uninstall', sourceId: 'official', suiteId: 'mcp-suite', confirm: true })

        const presetDryCreate = await h.run({ action: 'preset', subAction: 'create', name: 'Focused', enabledIds: ['official/lsp-suite'] })
        const presetNoMutationBeforeConfirm = extCalls.savePreset === 0
        const presetCreate = await h.run({ action: 'preset', subAction: 'create', name: 'Focused', enabledIds: ['official/lsp-suite'], confirm: true })
        const presetDryUpdate = await h.run({ action: 'preset', subAction: 'update', id: 'p2', name: 'Focused v2' })
        const presetUpdate = await h.run({ action: 'preset', subAction: 'update', id: 'p2', name: 'Focused v2', confirm: true })
        const presetDryDefault = await h.run({ action: 'preset', subAction: 'set_default', id: 'p2' })
        const presetSetDefault = await h.run({ action: 'preset', subAction: 'set_default', id: 'p2', confirm: true })
        const presetDryDelete = await h.run({ action: 'preset', subAction: 'delete', id: 'p2' })
        const presetDelete = await h.run({ action: 'preset', subAction: 'delete', id: 'p2', confirm: true })

        h.dispose()
        return (
          inspectSources.ok === true &&
          inspectSources.sources?.length === 1 &&
          inspectInv.ok === true &&
          inspectInv.count === 1 &&
          inspectPresets.ok === true &&
          inspectPresets.presets?.length === 1 &&
          srcDryLocal.ok === true &&
          srcDryLocal.dryRun === true &&
          srcDryHttps.ok === true &&
          srcDryHttps.dryRun === true &&
          srcDryZero &&
          srcConfirmed.ok === true &&
          srcConfirmed.dryRun === false &&
          extCalls.addSource === 1 &&
          pluginDry.dryRun === true &&
          pluginEnable.ok === true &&
          pluginDisable.ok === true &&
          extCalls.setEnabled === 2 &&
          pluginUninstall.ok === true &&
          extCalls.uninstall === 1 &&
          presetDryCreate.dryRun === true &&
          presetNoMutationBeforeConfirm &&
          presetCreate.ok === true &&
          presetCreate.preset?.name === 'Focused' &&
          presetDryUpdate.dryRun === true &&
          presetUpdate.ok === true &&
          presetUpdate.preset?.name === 'Focused v2' &&
          presetDryDefault.dryRun === true &&
          presetSetDefault.ok === true &&
          presetSetDefault.defaultPresetId === 'p2' &&
          presetDryDelete.dryRun === true &&
          presetDelete.ok === true &&
          extCalls.savePreset === 1 &&
          extCalls.updatePreset === 1 &&
          extCalls.deletePreset === 1 &&
          extCalls.setDefaultPreset === 1
        )
      }
    ],
    [
      'agent_plugins_author: deferLoading, redaction, strict instruction matching, hook dry-run, personal MCP add/delete, host-managed read-only, and lsp fail-closed validation',
      async () => {
        let registeredTool = null
        const authorCalls = { saveInstruction: 0, appendHook: 0, runHookDryRun: 0, addLsp: 0, removeLsp: 0, addMcp: 0, removeMcp: 0, saveOutputStyle: 0 }
        const directMcp = {
          kuboard: { type: 'stdio', command: 'npx', args: ['-y', 'kuboard-mcp'] }
        }
        const directLsp = {
          ts: { command: 'typescript-language-server', args: ['--stdio'], extensionToLanguage: { '.ts': 'typescript' } }
        }
        const fakeCtx = {
          get: name =>
            name === 'tools'
              ? {
                  register: def => {
                    registeredTool = def
                    return () => {}
                  }
                }
              : undefined
        }
        const emptyPanel = {
          list: async () => [],
          get: async () => undefined,
          create: async (n, _m) => ({ path: `/tmp/${n}.md`, name: n }),
          update: async () => {},
          remove: async () => {}
        }
        const ports = {
          agentsRoot: '/tmp/agents',
          defaultWorkspace: '/tmp/workspace',
          panels: { skills: emptyPanel, commands: emptyPanel, agents: emptyPanel },
          notifyPanelsChanged: async () => {},
          outputStyles: async () => ({ workspace: '/tmp/workspace', selected: '', styles: [] }),
          selectOutputStyle: async () => {},
          saveUserOutputStyle: async () => {
            authorCalls.saveOutputStyle += 1
          },
          removeUserOutputStyle: async () => {},
          readInstructions: async () => ({
            available: true,
            budget: 32768,
            maxSourceBytes: 16384,
            total: 1,
            rows: [
              {
                scope: 'project',
                directory: '.',
                candidate: 'AGENTS.md',
                displayPath: './AGENTS.md',
                exists: false,
                status: 'missing'
              }
            ]
          }),
          saveInstruction: async () => {
            authorCalls.saveInstruction += 1
          },
          deleteInstruction: async () => ({ aliases: [], targetIsLink: false }),
          readHooksOverview: async () => ({ rows: [] }),
          appendUserHook: async () => {
            authorCalls.appendHook += 1
            return '/tmp/agents/hooks/hooks.json'
          },
          runHookDryRun: async () => {
            authorCalls.runHookDryRun += 1
            return { cwd: '/tmp/workspace', exitCode: 0, stdout: 'ok', stderr: '', durationMs: 5, timedOut: false, truncated: false }
          },
          mcpStatus: async () => ({
            entries: Object.entries(directMcp).map(([name, config]) => ({
              id: `plugin:@user-mcp/user-mcp/${name}`,
              name,
              kind: 'plugin',
              managed: true,
              state: 'connected',
              suiteId: '@user-mcp/user-mcp',
              serverKey: name,
              transport: config.type,
              tools: []
            })),
            totals: { all: 0, connected: 0, degraded: 0, failed: 0, needsCredentials: 0, orphaned: 0, disabled: 0, foreign: 0 },
            backend: 'host'
          }),
          serverConfig: async (kind, id) => ({
            kind,
            id,
            key: 'srv',
            editable: true,
            config: {
              command: 'node',
              env: { API_KEY: 'super-secret-token', REF: '${credential:MY_TOKEN}' },
              headers: { Authorization: 'Bearer top-secret' }
            }
          }),
          saveServerConfig: async () => {},
          validateMcpServer: async (name, config) => {
            if (config === null || typeof config !== 'object' || Array.isArray(config)) throw new Error('configuration must be an object')
            if (config.type === 'stdio' && (typeof config.command !== 'string' || config.command.trim() === '')) {
              throw new Error(`server "${name}" requires a command`)
            }
          },
          addMcpServer: async (name, config) => {
            authorCalls.addMcp += 1
            directMcp[name] = config
          },
          removeMcpServer: async name => {
            authorCalls.removeMcp += 1
            delete directMcp[name]
          },
          setMcpOverride: async () => {},
          setMcpServerEnabled: async () => {},
          setMcpServerToolEnabled: async () => {},
          restartMcpServer: async () => {},
          probeMcpServer: async () => ({ ok: true }),
          lspStatus: async () => ({ entries: [], totals: { all: 0, mounted: 0, disabled: 0, failed: 0, conflict: 0 } }),
          lspServers: async () => ({ ...directLsp }),
          addLspServer: async (name, config) => {
            authorCalls.addLsp += 1
            directLsp[name] = config
          },
          setLspServerEnabled: async () => {},
          restartLspServers: async () => {},
          removeDirectLspServer: async name => {
            authorCalls.removeLsp += 1
            delete directLsp[name]
          }
        }
        const dispose = marketAuthor.mountMarketAuthorTool(fakeCtx, ports)
        const execCtx = {
          callId: 'c2',
          rootCallId: 'c2',
          name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME,
          arguments: {},
          signal: new AbortController().signal,
          deferContext: () => {},
          concludeTurn: () => {}
        }
        const run = args => registeredTool.execute(args, execCtx)

        const styleTraversal = await run({ action: 'upsert_markdown', kind: 'output_styles', mode: 'create', name: '../x', description: 'bad', body: 'bad' })
        const mcpGet = await run({ action: 'get', kind: 'mcp', idOrName: 'plugin:official/demo/srv' })
        const lspGet = await run({ action: 'get', kind: 'lsp', idOrName: 'direct/ts' })

        const instrBadPath = await run({ action: 'instruction', subAction: 'save', scope: 'project', directory: '../escape', candidate: 'AGENTS.md', content: 'hi', confirm: true })
        const instrUnknownCandidate = await run({
          action: 'instruction',
          subAction: 'save',
          scope: 'project',
          directory: '.',
          candidate: 'CLAUDE.md',
          content: 'hi',
          confirm: true
        })
        const instrDry = await run({ action: 'instruction', subAction: 'save', scope: 'project', directory: '.', candidate: 'AGENTS.md', content: '# Rules' })
        const instrSave = await run({ action: 'instruction', subAction: 'save', scope: 'project', directory: '.', candidate: 'AGENTS.md', content: '# Rules', confirm: true })

        const hookAppendDry = await run({ action: 'hook', subAction: 'append', event: 'PreToolUse', matcher: 'bash', command: 'echo ok' })
        const hookRunDry = await run({ action: 'hook', subAction: 'dry_run', event: 'PreToolUse', sourceId: 'official', suiteId: 'demo', hookIndex: 0 })
        const hookNoSideEffects = authorCalls.appendHook === 0 && authorCalls.runHookDryRun === 0

        const mcpHostPrefixed = await run({ action: 'mcp', subAction: 'save_override', id: 'host:corp__srv', config: { command: 'npx' } })
        const mcpHostGet = await run({ action: 'get', kind: 'mcp', idOrName: 'host:corp__srv' })
        const mcpProbe = await run({ action: 'mcp', subAction: 'probe', serverName: 'demo__srv' })
        const mcpProbeConcurrencySafe = registeredTool?.isConcurrencySafe?.({ action: 'mcp', subAction: 'probe', serverName: 'demo__srv' }) === true
        const mcpAddBad = await run({ action: 'mcp', subAction: 'add_direct', name: 'note', config: { type: 'stdio', command: '' } })
        const mcpAddDry = await run({ action: 'mcp', subAction: 'add_direct', name: 'note', config: { type: 'stdio', command: 'npx', args: ['-y', 'mcp-note'] } })
        const mcpAddNoWrite = Object.hasOwn(directMcp, 'note') === false
        const mcpAddConfirm = await run({
          action: 'mcp',
          subAction: 'add_direct',
          name: 'note',
          config: { type: 'stdio', command: 'npx', args: ['-y', 'mcp-note'] },
          confirm: true
        })
        const mcpDeleteDry = await run({ action: 'mcp', subAction: 'delete_direct', name: 'kuboard' })
        const mcpDeleteNoWrite = Object.hasOwn(directMcp, 'kuboard')
        const mcpDeleteConfirm = await run({ action: 'mcp', subAction: 'delete_direct', name: 'kuboard', confirm: true })

        const lspBadName = await run({ action: 'lsp', subAction: 'add_direct', name: '../evil', config: { command: 'pyright', extensionToLanguage: { '.py': 'python' } } })
        const lspBadConfig = await run({ action: 'lsp', subAction: 'add_direct', name: 'pyright', config: { command: '', extensionToLanguage: { '.py': 'python' } } })
        const lspAddDry = await run({
          action: 'lsp',
          subAction: 'add_direct',
          name: 'pyright',
          config: { command: 'pyright-langserver', args: ['--stdio'], extensionToLanguage: { '.py': 'python' } }
        })
        const lspAddConfirm = await run({
          action: 'lsp',
          subAction: 'add_direct',
          name: 'pyright',
          config: { command: 'pyright-langserver', args: ['--stdio'], extensionToLanguage: { '.py': 'python' } },
          confirm: true
        })
        const lspDelUnknown = await run({ action: 'lsp', subAction: 'delete_direct', name: 'missing' })
        const lspDelDry = await run({ action: 'lsp', subAction: 'delete_direct', name: 'pyright' })
        const lspDelConfirm = await run({ action: 'lsp', subAction: 'delete_direct', name: 'pyright', confirm: true })

        dispose()
        return (
          registeredTool?.name === marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME &&
          registeredTool?.deferLoading === true &&
          styleTraversal.ok === false &&
          mcpGet.ok === true &&
          mcpGet.config?.env?.API_KEY !== 'super-secret-token' &&
          mcpGet.config?.env?.REF === '${credential:MY_TOKEN}' &&
          mcpGet.config?.headers?.Authorization !== 'Bearer top-secret' &&
          lspGet.ok === true &&
          lspGet.config?.env?.API_KEY !== 'super-secret-token' &&
          instrBadPath.ok === false &&
          instrUnknownCandidate.ok === false &&
          instrDry.ok === true &&
          instrDry.dryRun === true &&
          instrSave.ok === true &&
          authorCalls.saveInstruction === 1 &&
          hookAppendDry.ok === true &&
          hookAppendDry.dryRun === true &&
          hookRunDry.ok === true &&
          hookRunDry.dryRun === true &&
          hookNoSideEffects &&
          mcpHostPrefixed.ok === false &&
          mcpHostPrefixed.code === 'host-managed-mcp' &&
          mcpHostGet.ok === false &&
          mcpHostGet.code === 'host-managed-mcp' &&
          mcpProbe.ok === true &&
          mcpProbe.subAction === 'probe' &&
          mcpProbe.result?.ok === true &&
          mcpProbeConcurrencySafe &&
          mcpAddBad.ok === false &&
          mcpAddDry.ok === true &&
          mcpAddDry.dryRun === true &&
          mcpAddNoWrite &&
          mcpAddConfirm.ok === true &&
          authorCalls.addMcp === 1 &&
          mcpDeleteDry.ok === true &&
          mcpDeleteDry.dryRun === true &&
          mcpDeleteNoWrite &&
          mcpDeleteConfirm.ok === true &&
          authorCalls.removeMcp === 1 &&
          directMcp.note?.command === 'npx' &&
          directMcp.kuboard === undefined &&
          lspBadName.ok === false &&
          lspBadConfig.ok === false &&
          lspAddDry.ok === true &&
          lspAddDry.dryRun === true &&
          lspAddConfirm.ok === true &&
          authorCalls.addLsp === 1 &&
          lspDelUnknown.ok === false &&
          lspDelDry.ok === true &&
          lspDelDry.dryRun === true &&
          lspDelConfirm.ok === true &&
          authorCalls.removeLsp === 1
        )
      }
    ],
    [
      'market-tool-approval: tools/pre-execute asks on high-risk confirm:true mutations and passes through dry-runs & reads',
      async () => {
        let handler = null
        let disposed = false
        const dispose = marketApproval.mountMarketToolApproval({
          on: (event, fn) => {
            if (event === 'tools/pre-execute') handler = fn
            return () => {
              disposed = true
            }
          }
        })
        const nextPass = async () => ({ kind: 'allow' })
        const askCases = [
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'source', subAction: 'add', url: 'https://github.com/a/b', confirm: true } },
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'source', subAction: 'remove', id: 's1', deleteCheckout: true, confirm: true } },
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'plugin', subAction: 'uninstall', sourceId: 'official', suiteId: 'demo', confirm: true } },
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'preset', subAction: 'delete', id: 'p1', confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'hook', subAction: 'append', event: 'PreToolUse', command: 'echo 1', confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'mcp', subAction: 'save_override', id: 'plugin:a/b/c', config: {}, confirm: true } },
          {
            name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME,
            arguments: { action: 'mcp', subAction: 'add_direct', name: 'note', config: { type: 'stdio', command: 'npx' }, confirm: true }
          },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'mcp', subAction: 'delete_direct', name: 'kuboard', confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'lsp', subAction: 'add_direct', name: 'pyright', config: {}, confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'lsp', subAction: 'delete_direct', name: 'pyright', confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'delete_markdown', kind: 'skills', name: 'demo', confirm: true } },
          {
            name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME,
            arguments: { action: 'instruction', subAction: 'delete', scope: 'project', directory: '.', candidate: 'AGENTS.md', confirm: true }
          }
        ]
        const passCases = [
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'source', subAction: 'add', url: 'https://github.com/a/b', confirm: false } },
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'search', query: 'mcp' } },
          { name: marketTools.AGENT_PLUGINS_MANAGE_TOOL_NAME, arguments: { action: 'source', subAction: 'remove', id: 's1', deleteCheckout: false, confirm: true } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'hook', subAction: 'append', event: 'PreToolUse', command: 'echo 1' } },
          { name: marketAuthor.AGENT_PLUGINS_AUTHOR_TOOL_NAME, arguments: { action: 'list', kind: 'lsp' } },
          { name: 'unrelated_tool', arguments: { confirm: true } }
        ]
        const askResults = await Promise.all(askCases.map(exec => handler(exec, nextPass)))
        const passResults = await Promise.all(passCases.map(exec => handler(exec, nextPass)))
        dispose()
        return (
          typeof handler === 'function' &&
          disposed &&
          askResults.every(r => r?.kind === 'ask' && typeof r.displayReason?.en === 'string' && typeof r.displayReason?.zh === 'string') &&
          passResults.every(r => r?.kind === 'allow')
        )
      }
    ],
    [
      'lsp-service: removeDirectServer deletes existing lsp.json entry and fails closed for unknown or invalid names',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-market-lsp-remove-'))
        try {
          const agentsRoot = join(dir, 'agents')
          const dataRoot = join(dir, 'data')
          mkdirSync(agentsRoot, { recursive: true })
          mkdirSync(dataRoot, { recursive: true })
          writeFileSync(
            join(agentsRoot, 'lsp.json'),
            JSON.stringify({
              lspServers: {
                pyright: { command: 'pyright-langserver', args: ['--stdio'], extensionToLanguage: { '.py': 'python' } },
                gopls: { command: 'gopls', extensionToLanguage: { '.go': 'go' } }
              }
            })
          )
          let changedCount = 0
          const service = new marketLsp.LspService(
            {
              agentsRoot,
              dataRoot,
              enqueue: fn => fn(),
              notifyChanged: async () => {
                changedCount += 1
              },
              refreshSettled: async () => {},
              snapshots: { readUserCatalog: async () => ({ suites: [] }), readInstalledCatalog: async () => ({ suites: [] }) }
            },
            { localePreference: () => 'en', lspStatusSource: () => [] },
            v => v
          )
          await service.removeDirectServer('pyright')
          const afterRemove = await service.servers()
          let invalidRejected = false
          try {
            await service.removeDirectServer('../evil')
          } catch {
            invalidRejected = true
          }
          let unknownRejected = false
          try {
            await service.removeDirectServer('missing-server')
          } catch {
            unknownRejected = true
          }
          const persisted = JSON.parse(readFileSync(join(agentsRoot, 'lsp.json'), 'utf8'))
          return (
            changedCount === 1 &&
            afterRemove.pyright === undefined &&
            Boolean(afterRemove.gopls) &&
            persisted.lspServers.pyright === undefined &&
            Boolean(persisted.lspServers.gopls) &&
            invalidRejected &&
            unknownRejected
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    ],
    [
      'reconciler: setSurfaceGates({ allows: face => face !== "mcp" }) unmounts both global and committed session-demanded MCP servers while keeping LSP alive',
      async () => {
        let mcpAllowed = true
        const mountedMcp = new Map()
        const mountedLsp = new Map()
        const reconciler = new marketRuntime.RuntimeReconciler({ get: () => undefined }, '/tmp/dsh-market-reconciler-test', {
          mcp: {
            setOverridesProvider() {},
            setBackendProvider() {},
            setToolNamesProvider() {},
            setPolicyFilter() {},
            setEntryFilter() {},
            usesCredential: () => false,
            forceRemount() {},
            forceRemountAll() {},
            serverOwner: name => mountedMcp.get(name),
            reconcile: async suites => {
              mountedMcp.clear()
              for (const s of suites) {
                const key = `${s.sourceId}/${s.id}`
                for (const serverKey of Object.keys(s.mcp?.servers ?? {})) {
                  mountedMcp.set(`${s.id}__${serverKey}`, { suiteId: key, serverKey })
                }
              }
              return []
            },
            disposeAll: async () => {
              mountedMcp.clear()
            },
            toolOwnership: () => [],
            assertMounted: suite => {
              const key = `${suite.sourceId}/${suite.id}`
              for (const serverKey of Object.keys(suite.mcp?.servers ?? {})) {
                if (mountedMcp.get(`${suite.id}__${serverKey}`)?.suiteId !== key) {
                  throw new Error(`extension-shared-mcp-unavailable: ${key}/${serverKey}`)
                }
              }
            }
          },
          lsp: {
            setPluginDataRoot() {},
            setDemandedProviderIdsProvider() {},
            setPolicyFilter() {},
            forceRemount() {},
            forceRemountAll() {},
            globalDisabledProviderIds: async () => new Set(),
            providerOwnership: () => [...mountedLsp.keys()].map(resourceId => ({ resourceId })),
            observe() {},
            reconcile: async suites => {
              mountedLsp.clear()
              for (const s of suites) {
                const key = `${s.sourceId}/${s.id}`
                for (const spec of Object.values(s.lsp?.servers ?? {})) {
                  mountedLsp.set(`lsp:${key}/${spec.key}`, spec)
                }
              }
              return []
            },
            disposeAll: async () => {
              mountedLsp.clear()
            }
          }
        })
        reconciler.setSurfaceGates({ allows: face => (face === 'mcp' ? mcpAllowed : true) })
        const suite = {
          id: 'demo',
          sourceId: 'official',
          dimension: 'user',
          root: '/tmp/dsh-market-reconciler-test/demo',
          manifestPath: '/tmp/dsh-market-reconciler-test/demo/plugin.json',
          manifest: { name: 'demo' },
          enabled: true,
          installedAt: '2026-01-01T00:00:00Z',
          activeSurfaces: { skills: true, commands: true, agents: true, hooks: true, mcp: true, lsp: true },
          skills: [],
          commands: [],
          agents: [],
          mcp: { $schema: '1.1.0', portable: false, servers: { api: { type: 'streamable-http', url: 'https://mcp.example.com/mcp' } } },
          lsp: { servers: { ts: { key: 'ts', command: 'tsserver', args: [], extensionToLanguage: { '.ts': 'typescript' } } } }
        }
        const candidate = { suite, validSurfaces: { mcp: true, lsp: true } }
        await reconciler.refreshCatalog([candidate], [])
        const sessionOwner = {}
        const receipt = await reconciler.stageSessionDemand(sessionOwner, [suite])
        receipt.commit()
        const initialMounted = mountedMcp.has('demo__api') && mountedLsp.has('lsp:official/demo/ts') && reconciler.demandedMcpMounts().length === 1

        mcpAllowed = false
        await reconciler.refreshCatalog([candidate], [])
        const gatedOffCleared = !mountedMcp.has('demo__api') && mountedLsp.has('lsp:official/demo/ts') && reconciler.demandedMcpMounts().length === 0

        let gatedStageRejected = false
        try {
          await reconciler.stageSessionDemand({}, [suite])
        } catch (err) {
          gatedStageRejected = String(err?.message ?? err).includes('extension-shared-mcp-unavailable')
        }

        mcpAllowed = true
        await reconciler.refreshCatalog([candidate], [])
        const reEnabledMounted = mountedMcp.has('demo__api') && mountedLsp.has('lsp:official/demo/ts') && reconciler.demandedMcpMounts().length === 1

        await reconciler.dispose()
        return initialMounted && gatedOffCleared && gatedStageRejected && reEnabledMounted
      }
    ],
    [
      'mountAgentPluginsSkill registers bundled user-only /agent-plugins skill and cleans up on dispose',
      async () => {
        const registered = new Map()
        const fakeCtx = {
          get: name =>
            name === 'skills'
              ? {
                  register: skill => {
                    registered.set(skill.name, skill)
                    return () => registered.delete(skill.name)
                  }
                }
              : undefined
        }
        const missingDispose = marketTools.mountAgentPluginsSkill({ get: () => undefined })
        missingDispose()
        const dispose = marketTools.mountAgentPluginsSkill(fakeCtx)
        const skill = registered.get(marketTools.AGENT_PLUGINS_SKILL_NAME)
        dispose()
        return (
          skill?.name === 'agent-plugins' &&
          skill?.source === 'bundled' &&
          skill?.invocation?.modelInvocable === false &&
          skill?.invocation?.userInvocable === true &&
          typeof skill?.description === 'string' &&
          skill.description.length > 0 &&
          typeof skill?.content === 'string' &&
          skill.content.includes('agent_plugins_manage') &&
          skill.content.includes('agent_plugins_author') &&
          registered.size === 0
        )
      }
    ],
    [
      'mcp-host-alignment: preserveCredentialTemplates delegates ${NAME} as ${credential:NAME}, preserves ${credential:REF} refs, and falls back when mixed with non-credential templates',
      async () => {
        const baseSuite = {
          id: 'demo',
          sourceId: 'official',
          dimension: 'user',
          root: '/tmp/dsh-mcp-cred-suite',
          manifestPath: '/tmp/dsh-mcp-cred-suite/plugin.json',
          manifest: { name: 'demo', layout: 'claude-code' },
          enabled: true,
          installedAt: '2026-01-01T00:00:00Z',
          activeSurfaces: { skills: true, commands: true, agents: true, hooks: true, mcp: true, lsp: true },
          skills: [],
          commands: [],
          agents: [],
          mcp: {
            schema: 'claude-code',
            servers: {
              api: {
                type: 'streamable-http',
                url: 'https://mcp.example.com/v1?k=${API_KEY}',
                headers: { Authorization: 'Bearer ${credential:EXISTING_TOKEN}' }
              },
              mixed: {
                type: 'stdio',
                command: 'node',
                args: ['${unknown:literal}'],
                env: { TOKEN: '${API_KEY}', FALLBACK: '${OPT_VAR:-default-val}' }
              }
            }
          }
        }
        let resolveCalls = 0
        const resolver = {
          resolve: async ref => {
            resolveCalls += 1
            return ref === 'API_KEY' ? { value: 'plain-secret', source: 'store' } : undefined
          }
        }
        const res = await marketMcpConfig.toMcpMounts(baseSuite, '/tmp/dsh-mcp-data', {}, resolver, { preserveCredentialTemplates: true })
        const apiMount = res.mounts.find(m => m.serverKey === 'api')
        const mixedMount = res.mounts.find(m => m.serverKey === 'mixed')
        const refs = marketMcpConfig.credentialRefsInServer(baseSuite.mcp.servers.api)
        return (
          res.failures.length === 0 &&
          apiMount?.config.transport === 'streamable-http' &&
          apiMount.config.url === 'https://mcp.example.com/v1?k=${credential:API_KEY}' &&
          apiMount.config.headers.Authorization === 'Bearer ${credential:EXISTING_TOKEN}' &&
          !apiMount.config.url.includes('plain-secret') &&
          mixedMount?.config.transport === 'stdio' &&
          mixedMount.config.env.TOKEN === 'plain-secret' &&
          mixedMount.config.env.FALLBACK === 'default-val' &&
          refs.includes('API_KEY') &&
          refs.includes('EXISTING_TOKEN') &&
          resolveCalls >= 1
        )
      }
    ],
    [
      'mcp-host-alignment: load_tools guard blocks disabled tools, session gates apply allowsMcpTool restrict and catch agent-scoped on-demand tools',
      async () => {
        const guards = []
        let restrictedDeny = []
        const registeredDefs = new Map()
        const loadDef = { name: 'mcp__demo__api__load_tools' }
        const dangerDef = { name: 'mcp__demo__api__drop_db' }
        const safeDef = { name: 'mcp__demo__api__read_db' }
        registeredDefs.set(loadDef.name, loadDef)
        registeredDefs.set(dangerDef.name, dangerDef)
        registeredDefs.set(safeDef.name, safeDef)
        const fakeAgent = {
          ctx: {
            on: () => () => {},
            tools: {
              get: name => registeredDefs.get(name),
              restrict: filter => {
                restrictedDeny = [...(filter.deny ?? [])]
                return () => {}
              },
              guard: fn => {
                guards.push(fn)
                return () => {}
              }
            }
          }
        }
        let resourceAllowed = true
        const gate = marketRuntime.attachExtensionToolGates(
          fakeAgent,
          {
            mcpTools: () => [
              { name: loadDef.name, definition: loadDef, resourceId: 'mcp:plugin:official/demo/api', suiteId: 'official/demo', scope: undefined },
              { name: dangerDef.name, definition: dangerDef, resourceId: 'mcp:plugin:official/demo/api', suiteId: 'official/demo', scope: undefined },
              { name: safeDef.name, definition: safeDef, resourceId: 'mcp:plugin:official/demo/api', suiteId: 'official/demo', scope: undefined }
            ],
            mcpServerOwners: () => [{ serverName: 'demo__api', resourceId: 'mcp:plugin:official/demo/api', suiteId: 'official/demo' }],
            allowsMcpTool: toolName => toolName !== dangerDef.name,
            lspProviders: () => [],
            ownsLspTool: () => false
          },
          {
            ready: () => true,
            allows: () => resourceAllowed
          }
        )
        const globalPolicyDeniedInRestrict = restrictedDeny.includes(dangerDef.name) && !restrictedDeny.includes(safeDef.name)
        // Simulate a dynamic on-demand tool registered inside the agent child scope (distinct ToolDefinition identity).
        const dynamicAgentScopedDef = { name: 'mcp__demo__api__loaded_later' }
        registeredDefs.set(dynamicAgentScopedDef.name, dynamicAgentScopedDef)
        resourceAllowed = false
        gate.refresh()
        const dynamicGuardResult = guards[0]?.({ agent: fakeAgent, name: dynamicAgentScopedDef.name, arguments: {} })
        gate.dispose()
        return globalPolicyDeniedInRestrict && typeof dynamicGuardResult === 'string' && dynamicGuardResult.includes('extension-resource-disabled')
      }
    ],
    [
      'mcp-host-alignment: buildMcpStatus exposes host advertisedToolCount for on-demand servers and connecting observation',
      async () => {
        const suite = {
          id: 'demo',
          sourceId: 'official',
          dimension: 'user',
          root: '/tmp/dsh-mcp-status',
          manifestPath: '/tmp/dsh-mcp-status/plugin.json',
          manifest: { name: 'demo', layout: 'agent-plugin-v1' },
          enabled: true,
          installedAt: '2026-01-01T00:00:00Z',
          activeSurfaces: { skills: true, commands: true, agents: true, hooks: true, mcp: true, lsp: true },
          skills: [],
          commands: [],
          agents: [],
          mcp: {
            schema: '1.1.0',
            servers: {
              srv: { type: 'streamable-http', url: 'https://mcp.example.com/mcp' },
              boot: { type: 'streamable-http', url: 'https://boot.example.com/mcp' }
            }
          }
        }
        const status = marketMcp.buildMcpStatus(
          [suite],
          [],
          [{ name: 'mcp__demo__srv__load_tools', description: 'loader' }],
          new Map(),
          undefined,
          [],
          [],
          [
            { name: 'demo__srv', configured: true, status: { state: 'connected', toolCount: 14, connectedAt: Date.now() } },
            { name: 'demo__boot', configured: true, status: { state: 'connecting', attempt: 0 } }
          ]
        )
        const srvRow = status.entries.find(e => e.serverKey === 'srv')
        const bootRow = status.entries.find(e => e.serverKey === 'boot')
        return (
          srvRow?.state === 'connected' &&
          srvRow.advertisedToolCount === 14 &&
          srvRow.tools.length === 1 &&
          bootRow?.state === 'connecting' &&
          bootRow.connection?.phase === 'connecting'
        )
      }
    ],
    [
      'user-mcp-store: loadUserMcpSuite isolates malformed entries, keeps top-level names, and does not let a same-named host server hide a personal entry',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-user-mcp-compat-'))
        try {
          writeFileSync(
            join(dir, 'mcp.json'),
            JSON.stringify({
              mcpServers: {
                kuboard: { type: 'streamable-http', url: 'https://kuboard.example.com/mcp' },
                broken: { type: 'streamable-http' },
                signoz: { type: 'streamable-http', url: 'https://signoz.example.com/mcp' }
              }
            })
          )
          const userSuite = await marketMcp.loadUserMcpSuite(dir)
          const kuboardName = marketMcp.deriveServerName(userSuite, 'kuboard')
          const signozName = marketMcp.deriveServerName(userSuite, 'signoz')
          const status = marketMcp.buildMcpStatus(
            [userSuite],
            [{ suiteId: '@user-mcp/user-mcp', serverKey: 'kuboard', code: 'foreign-mount', reason: 'host owns kuboard' }],
            [],
            new Map(),
            undefined,
            [],
            [],
            [
              { name: 'kuboard', configured: true, status: { state: 'connected', toolCount: 5, connectedAt: Date.now() } },
              { name: 'signoz', configured: true, status: { state: 'connected', toolCount: 8, connectedAt: Date.now() } }
            ]
          )
          const kuboardRows = status.entries.filter(e => e.name === 'kuboard')
          const signozRows = status.entries.filter(e => e.name === 'signoz')
          return (
            Object.keys(userSuite.mcp.servers).sort().join(',') === 'kuboard,signoz' &&
            userSuite.errors.length === 1 &&
            kuboardName === 'kuboard' &&
            signozName === 'signoz' &&
            kuboardRows.length === 1 &&
            kuboardRows[0].id === 'plugin:@user-mcp/user-mcp/kuboard' &&
            kuboardRows[0].state === 'foreign' &&
            signozRows.length === 1 &&
            signozRows[0].suiteId === '@user-mcp/user-mcp' &&
            signozRows[0].hostManaged === undefined &&
            signozRows[0].advertisedToolCount === undefined
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    ],
    [
      'user-mcp-store: add/save/remove personal servers in ~/.agents/mcp.json preserves siblings and unknown fields, writes edits to the file, and clears stored config overrides',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'dsh-user-mcp-write-'))
        try {
          const agentsRoot = join(dir, 'agents')
          const dataRoot = join(dir, 'data')
          const overridesDir = join(dataRoot, 'overrides')
          mkdirSync(agentsRoot, { recursive: true })
          mkdirSync(overridesDir, { recursive: true })
          const file = join(agentsRoot, 'mcp.json')
          const overrideFile = join(overridesDir, '_user-mcp_user-mcp.json')
          writeFileSync(
            file,
            JSON.stringify({
              $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
              customTop: 'keep-me',
              mcpServers: {
                kuboard: { type: 'streamable-http', url: 'https://kuboard.example.com/mcp', headers: { Authorization: 'Bearer old' } },
                signoz: { type: 'streamable-http', url: 'https://signoz.example.com/mcp' }
              }
            })
          )
          writeFileSync(
            overrideFile,
            JSON.stringify({
              kuboard: { config: { type: 'streamable-http', url: 'https://stale.example.com/mcp' }, enabled: false },
              note: { disabledTools: ['blocked'] }
            })
          )
          const service = new marketMcp.McpService(
            {
              agentsRoot,
              dataRoot,
              enqueue: fn => fn(),
              notifyChanged: async () => {},
              refreshSettled: async () => {},
              snapshots: { readUserCatalog: async () => ({ suites: [] }), readInstalledCatalog: async () => ({ suites: [] }) }
            },
            { localePreference: () => 'en', mcpBackend: async () => 'host' },
            {},
            (_kind, _id, fields) => ({ pending: 0, fields })
          )
          await service.addServer('note', { type: 'stdio', command: 'npx', args: ['-y', 'mcp-note'], env: { TOKEN: '${TOKEN}' } })
          const afterAdd = JSON.parse(readFileSync(file, 'utf8'))
          await service.saveServerConfig('plugin:@user-mcp/user-mcp/kuboard', {
            type: 'streamable-http',
            url: 'https://kuboard.example.com/v2/mcp',
            headers: { Authorization: 'Bearer new' }
          })
          const afterSave = JSON.parse(readFileSync(file, 'utf8'))
          const overridesAfterSave = JSON.parse(readFileSync(overrideFile, 'utf8'))
          await service.removeServer('note')
          const afterRemove = JSON.parse(readFileSync(file, 'utf8'))
          const overridesAfterRemove = JSON.parse(readFileSync(overrideFile, 'utf8'))
          return (
            afterAdd.customTop === 'keep-me' &&
            Object.keys(afterAdd.mcpServers).sort().join(',') === 'kuboard,note,signoz' &&
            afterAdd.mcpServers.note.command === 'npx' &&
            afterSave.customTop === 'keep-me' &&
            afterSave.mcpServers.kuboard.url === 'https://kuboard.example.com/v2/mcp' &&
            afterSave.mcpServers.signoz.url === 'https://signoz.example.com/mcp' &&
            overridesAfterSave.kuboard?.config === undefined &&
            overridesAfterSave.kuboard?.enabled === false &&
            afterRemove.customTop === 'keep-me' &&
            Object.keys(afterRemove.mcpServers).sort().join(',') === 'kuboard,signoz' &&
            overridesAfterRemove.note === undefined &&
            overridesAfterRemove.kuboard?.enabled === false
          )
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    ],
    [
      'timer-seat: reads the 0.4 std:timer service key',
      async () => {
        const timerSeat = await importLib('packages/market-runtime/src/runtime/core/timer-seat.js')
        const called = []
        const makeSeat = label => ({
          interval: (cb, ms) => {
            called.push([label, 'interval', ms])
            return () => {}
          },
          timeout: (cb, ms) => {
            called.push([label, 'timeout', ms])
            cb()
            return () => {}
          },
          debounce: (cb, ms) => {
            called.push([label, 'debounce', ms])
            const fn = () => {}
            fn.dispose = () => {}
            return fn
          }
        })
        const host = { get: name => (name === 'std:timer' ? makeSeat('std') : undefined) }
        let fired = 0
        timerSeat.defer(
          host,
          () => {
            fired += 1
          },
          1
        )
        return fired === 1 && called.some(c => c[0] === 'std' && c[1] === 'timeout')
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
