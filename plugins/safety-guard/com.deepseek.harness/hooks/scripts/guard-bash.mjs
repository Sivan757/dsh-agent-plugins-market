/**
 * PreToolUse hook for `bash`: blocks catastrophic shell commands and emits a
 * clean DSH hook-protocol denial JSON on stdout, or exits 0 silently.
 */

const READ_LIMIT_BYTES = 1024 * 1024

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

/** Split a shell string into top-level command segments separated by ;, &&, ||, |, or newlines. */
function splitSegments(command) {
  return command
    .split(/\r?\n|&&|\|\||[;|]/g)
    .map(segment => segment.trim())
    .filter(Boolean)
}

function hasRecursiveAndForceRmFlags(tokens) {
  let recursive = false
  let force = false
  for (const token of tokens) {
    if (token === '--') break
    if (token === '--recursive') recursive = true
    else if (token === '--force') force = true
    else if (/^-[A-Za-z]+$/.test(token)) {
      if (token.includes('r') || token.includes('R')) recursive = true
      if (token.includes('f')) force = true
    }
  }
  return recursive && force
}

function extractRmTargets(tokens) {
  const targets = []
  let afterDoubleDash = false
  for (const token of tokens) {
    if (afterDoubleDash) {
      targets.push(token)
      continue
    }
    if (token === '--') {
      afterDoubleDash = true
      continue
    }
    if (token.startsWith('-')) continue
    targets.push(token)
  }
  return targets
}

function isCatastrophicRmTarget(rawTarget) {
  const target = rawTarget.replace(/^['"]|['"]$/g, '')
  if (target === '/' || target === '/*') return true
  if (/^(?:~|\$HOME|\$\{HOME\})(?:\/\*|\/)?$/.test(target)) return true
  return false
}

function isGitForcePushToMain(segment) {
  const cleaned = segment.replace(/^(?:sudo\s+)+/, '')
  const tokens = cleaned.split(/\s+/).filter(Boolean)
  if (tokens[0] !== 'git') return false
  let idx = 1
  // Skip global git flags before subcommand (e.g. git -C /path push ...)
  while (idx < tokens.length && tokens[idx].startsWith('-')) {
    const flag = tokens[idx]
    idx += flag === '-C' || flag === '-c' || flag === '--git-dir' || flag === '--work-tree' ? 2 : 1
  }
  if (tokens[idx] !== 'push') return false

  const rest = tokens.slice(idx + 1)
  const hasForce = rest.some(t => t === '--force' || t === '-f' || /^-[A-Za-z]*f[A-Za-z]*$/.test(t))
  if (!hasForce) return false

  return rest.some(t => {
    const unquoted = t.replace(/^['"]|['"]$/g, '')
    return /(?:^|:|\+)(?:refs\/heads\/)?(?:main|master)$/.test(unquoted)
  })
}

function checkCommand(command) {
  if (/\b(?:curl|wget)\b[^\r\n;|&]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash)\b/.test(command)) {
    return 'Blocked remote pipe-to-shell execution (curl/wget | sh/bash).'
  }

  for (const segment of splitSegments(command)) {
    const withoutSudo = segment.replace(/^(?:sudo\s+)+/, '')
    const tokens = withoutSudo.split(/\s+/).filter(Boolean)
    if (tokens.length === 0) continue

    if (tokens[0] === 'rm') {
      const rest = tokens.slice(1)
      if (hasRecursiveAndForceRmFlags(rest) && extractRmTargets(rest).some(isCatastrophicRmTarget)) {
        return 'Blocked catastrophic rm command targeting root or home directory.'
      }
    }

    if (isGitForcePushToMain(segment)) {
      return 'Blocked force-push targeting main or master branch.'
    }

    if (/^mkfs\.[A-Za-z0-9_+-]+$/.test(tokens[0])) {
      return 'Blocked filesystem formatting command (mkfs.*).'
    }

    if (tokens[0] === 'dd') {
      const hasIf = tokens.some(t => /^if=\S+/.test(t))
      const hasDevOf = tokens.some(t => /^of=\/dev\/(?!null$).+/.test(t))
      if (hasIf && hasDevOf) {
        return 'Blocked raw device write with dd (of=/dev/*).'
      }
    }
  }

  return undefined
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

  const command = payload?.tool_input?.command
  if (typeof command !== 'string' || command.trim() === '') return

  const reason = checkCommand(command)
  if (reason !== undefined) deny(reason)
}

await main()
