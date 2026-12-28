/**
 * PreToolUse hook for `write|edit|apply_patch`: blocks high-confidence hardcoded
 * secrets while ignoring `${credential:...}` / `${...}` placeholders and
 * obvious test tokens (`EXAMPLE`, `YOUR_KEY`). Never echoes raw secrets.
 */

const READ_LIMIT_BYTES = 2 * 1024 * 1024
const PLACEHOLDER_RE = /\$\{[^}]*\}/g
const TEST_TOKEN_RE = /EXAMPLE|YOUR_KEY/i

const SECRET_RULES = [
  {
    category: 'AWS Access Key ID',
    pattern: /\bAKIA[0-9A-Z]{16}\b/g
  },
  {
    category: 'GitHub Personal Access Token',
    pattern: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,})\b/g
  },
  {
    category: 'PEM Private Key',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
    checkContext: true
  },
  {
    category: 'Anthropic API Key',
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g
  },
  {
    category: 'OpenAI API Key',
    pattern: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/g
  }
]

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason
      }
    }) + '\n'
  )
  process.exit(0)
}

async function readStdin(limitBytes) {
  const chunks = []
  let total = 0
  for await (const chunk of process.stdin) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    total += buf.length
    if (total > limitBytes) break
    chunks.push(buf)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function collectStrings(value, out) {
  if (typeof value === 'string') {
    out.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out)
    return
  }
  if (value !== null && typeof value === 'object') {
    for (const field of ['new_string', 'newText', 'content', 'replacement', 'text', 'patch']) {
      if (field in value) collectStrings(value[field], out)
    }
  }
}

function extractPatchAdditions(patchText) {
  const lines = patchText.split(/\r?\n/)
  const hasDiffMarkers = lines.some(line => line.startsWith('+') || line.startsWith('-') || line.startsWith('@@'))
  if (!hasDiffMarkers) return patchText
  return lines
    .filter(line => line.startsWith('+') && !line.startsWith('+++'))
    .map(line => line.slice(1))
    .join('\n')
}

function extractInspectableTexts(toolInput) {
  if (toolInput === null || typeof toolInput !== 'object' || Array.isArray(toolInput)) return []
  const texts = []
  for (const field of ['content', 'new_string', 'newText']) {
    if (typeof toolInput[field] === 'string') texts.push(toolInput[field])
  }
  if (typeof toolInput.patch === 'string') {
    texts.push(extractPatchAdditions(toolInput.patch))
  }
  if (toolInput.edits !== undefined) {
    collectStrings(toolInput.edits, texts)
  }
  return texts
}

function findSecretCategories(texts) {
  const categories = new Set()
  for (const rawText of texts) {
    // Mask ${credential:...} and ${...} template placeholders with equal-length
    // spaces so character indices stay aligned with rawText and prefixes cannot concatenate.
    const sanitized = rawText.replace(PLACEHOLDER_RE, m => ' '.repeat(m.length))
    for (const rule of SECRET_RULES) {
      rule.pattern.lastIndex = 0
      let match
      while ((match = rule.pattern.exec(sanitized)) !== null) {
        const matchedText = match[0]
        const contextWindow = rule.checkContext
          ? rawText.slice(match.index, Math.min(rawText.length, match.index + matchedText.length + 200))
          : matchedText
        if (TEST_TOKEN_RE.test(contextWindow)) continue
        if (rule.checkContext && PLACEHOLDER_RE.test(contextWindow)) continue
        categories.add(rule.category)
        break
      }
    }
  }
  return [...categories]
}

async function main() {
  const raw = await readStdin(READ_LIMIT_BYTES)
  if (!raw.trim()) return

  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    return
  }

  const texts = extractInspectableTexts(payload?.tool_input)
  if (texts.length === 0) return

  const detected = findSecretCategories(texts)
  if (detected.length > 0) {
    deny(
      `Blocked write/edit: detected potential hardcoded secret (${detected.join(', ')}). Use \${credential:REF} placeholders instead of raw secrets.`
    )
  }
}

await main()
