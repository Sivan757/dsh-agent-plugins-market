#!/usr/bin/env node
/**
 * UI design-token and stylesheet discipline gate.
 *
 * The Web UI rides the host's `--dsw-*` tokens and radius scale (`--dsw-radius-*`).
 * An undefined `--dsw-*` variable silently falls back or breaks dark mode; a raw
 * pixel radius drifts from the platform geometry; a pill/circle without
 * `corner-shape: round` renders square-edged; and a visible focus outline on a
 * text input doubles the border glow.
 *
 * Rules:
 *   T1  unknown-dsw-token    every `var(--dsw-...)` appears in `scripts/host-theme-tokens.json`
 *   T2  raw-border-radius    `border-radius` uses only `var(--dsw-radius-*)`, `0`, `inherit`, `999px`, `50%`
 *   T3  pill-corner-shape    blocks with `border-radius: 999px` or `50%` also declare `corner-shape: round`
 *   T4  input-focus-outline  `input`/`textarea` `:focus`/`:focus-visible` rules do not paint an `outline`
 *
 * Usage:
 *   node scripts/check-ui-design-tokens.mjs [--json] [--self-test]
 *
 * Exit codes: 0 gate green, 1 findings (or self-test failure), 2 gate error.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const UI_SRC_DIR = join(ROOT, 'packages', 'market-ui', 'src')
const TOKEN_MANIFEST = join(ROOT, 'scripts', 'host-theme-tokens.json')

const argv = process.argv.slice(2)
const useJson = argv.includes('--json')
const runSelfTest = argv.includes('--self-test')

/** Recursively collect sorted CSS files under `dir`. */
function collectCssFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collectCssFiles(full, out)
    else if (entry.name.endsWith('.css')) out.push(full)
  }
  return out
}

/** Strip block comments while preserving newlines so line numbers stay accurate. */
function stripCommentsPreservingLines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '))
}

/** Allowed non-token corner radius keywords/values. */
const ALLOWED_RADIUS_LITERAL = /^(?:0|inherit|999px|50%)$/

/** Check whether every corner token in a `border-radius` value is permitted. */
function isAllowedRadiusValue(rawValue) {
  const value = rawValue.replace(/\s*!important\s*$/i, '').trim()
  if (value === '') return true
  // Split at whitespace outside parentheses (supports `var(--dsw-radius-sm, 4px) 0 0 var(--dsw-radius-sm)`).
  const tokens = []
  let depth = 0
  let current = ''
  for (const ch of value) {
    if (ch === '(') depth += 1
    else if (ch === ')' && depth > 0) depth -= 1
    if (depth === 0 && (/\s/.test(ch) || ch === '/')) {
      if (current !== '') {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }
  if (current !== '') tokens.push(current)

  return tokens.every(token => ALLOWED_RADIUS_LITERAL.test(token) || /^var\(\s*--dsw-radius-[a-z0-9-]+(?:\s*,[^)]+)?\)$/.test(token))
}

/** Evaluate T1-T4 on an in-memory map of `{ filePath -> cssText }`. */
export function evaluateCssRules(files, definedTokens) {
  const findings = []
  for (const [filePath, rawText] of [...files.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const text = stripCommentsPreservingLines(rawText)
    const lineAt = index => text.slice(0, index).split('\n').length

    // T1: unknown `--dsw-*` token references
    for (const match of text.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)/g)) {
      if (!definedTokens.has(match[1])) {
        findings.push({
          rule: 'T1',
          code: 'unknown-dsw-token',
          file: filePath,
          line: lineAt(match.index),
          message: `${filePath}:${lineAt(match.index)} references undefined theme token ${match[1]}`
        })
      }
    }

    // Parse simple rule blocks `{ ... }`
    for (const blockMatch of text.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      const selector = blockMatch[1].trim()
      const body = blockMatch[2]
      const blockLine = lineAt(blockMatch.index)

      // T2: raw border-radius values
      let hasPillOrCircle = false
      for (const rad of body.matchAll(/border-radius\s*:\s*([^;]+)/gi)) {
        const val = rad[1].trim()
        if (/\b(?:999px|50%)\b/.test(val)) hasPillOrCircle = true
        if (!isAllowedRadiusValue(val)) {
          const ln = blockLine + body.slice(0, rad.index).split('\n').length - 1
          findings.push({
            rule: 'T2',
            code: 'raw-border-radius',
            file: filePath,
            line: ln,
            message: `${filePath}:${ln} uses non-token border-radius "${val}"; use var(--dsw-radius-*) or 0/999px/50%`
          })
        }
      }

      // T3: pill/circle must pair with corner-shape: round
      if (hasPillOrCircle && !/corner-shape\s*:\s*round\b/i.test(body)) {
        findings.push({
          rule: 'T3',
          code: 'pill-corner-shape',
          file: filePath,
          line: blockLine,
          message: `${filePath}:${blockLine} uses border-radius 999px/50% without corner-shape: round`
        })
      }

      // T4: text inputs must not draw a visible focus outline
      if (/(?:^|[\s,>~+])(?:input|textarea)\b[^,]*:focus(?:-visible)?\b/i.test(selector)) {
        for (const out of body.matchAll(/(?:^|[;\s])outline\s*:\s*([^;]+)/gi)) {
          const val = out[1].trim().toLowerCase()
          if (val !== 'none' && val !== '0') {
            const ln = blockLine + body.slice(0, out.index).split('\n').length - 1
            findings.push({
              rule: 'T4',
              code: 'input-focus-outline',
              file: filePath,
              line: ln,
              message: `${filePath}:${ln} paints focus outline "${out[1].trim()}" on text input (${selector}); use border-color + box-shadow`
            })
          }
        }
      }
    }
  }
  return findings
}

function selfTest() {
  const assert = (cond, msg) => {
    if (!cond) {
      console.error('self-test failed:', msg)
      process.exitCode = 1
    }
  }
  const tokens = new Set(['--dsw-radius-sm', '--dsw-radius-md', '--dsw-alias-border-primary'])
  const clean = new Map([
    [
      'ok.css',
      `
      .pill { border-radius: 999px; corner-shape: round; border-color: var(--dsw-alias-border-primary); }
      .card { border-radius: var(--dsw-radius-sm) 0 0 var(--dsw-radius-sm); }
      input:focus { outline: none; }
    `
    ]
  ])
  assert(evaluateCssRules(clean, tokens).length === 0, 'clean CSS yields 0 findings')

  const bad = new Map([
    [
      'bad.css',
      `
      .x { color: var(--dsw-nonexistent-token); border-radius: 6px; }
      .pill { border-radius: 999px; }
      input:focus-visible { outline: 2px solid red; }
    `
    ]
  ])
  const res = evaluateCssRules(bad, tokens)
  assert(
    res.some(f => f.rule === 'T1'),
    'T1 catches undefined --dsw-* token'
  )
  assert(
    res.some(f => f.rule === 'T2'),
    'T2 catches raw pixel border-radius'
  )
  assert(
    res.some(f => f.rule === 'T3'),
    'T3 catches 999px without corner-shape: round'
  )
  assert(
    res.some(f => f.rule === 'T4'),
    'T4 catches visible outline on input:focus-visible'
  )
}

function main() {
  if (runSelfTest) {
    selfTest()
    if (process.exitCode !== 1) console.log('check-ui-design-tokens self-test: ok')
    return
  }

  let manifest
  try {
    manifest = JSON.parse(readFileSync(TOKEN_MANIFEST, 'utf8'))
  } catch (err) {
    console.error('check-ui-design-tokens: cannot read token manifest:', err.message)
    process.exit(2)
  }
  const definedTokens = new Set(manifest.tokens ?? [])
  const cssPaths = collectCssFiles(UI_SRC_DIR)
  const files = new Map(cssPaths.map(p => [relative(ROOT, p).split(sep).join('/'), readFileSync(p, 'utf8')]))
  const findings = evaluateCssRules(files, definedTokens)

  if (useJson) {
    console.log(JSON.stringify({ hostFloor: manifest.hostFloor, stylesheets: files.size, tokenCount: definedTokens.size, findings }, null, 2))
    if (findings.length > 0) process.exitCode = 1
    return
  }

  console.log(`ui design tokens: ${files.size} stylesheet(s), ${definedTokens.size} host token(s), ${findings.length} finding(s)`)
  if (findings.length === 0) {
    console.log('  ok every stylesheet obeys host tokens, radius scale, pill shape, and input focus rules')
    return
  }
  for (const f of findings) console.error(`  x [${f.rule}:${f.code}] ${f.message}`)
  process.exitCode = 1
}

main()
