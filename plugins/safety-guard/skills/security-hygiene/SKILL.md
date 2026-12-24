---
name: security-hygiene
description: Understand safety-guard PreToolUse protections, verify or extend hooks with agent_plugins_author, and replace hardcoded secrets with ${credential:REF} placeholders.
---

# Security Hygiene (`safety-guard`)

`safety-guard` ships two deterministic `PreToolUse` command hooks under `com.deepseek.harness/hooks/hooks.json` that run before tool execution and fail closed on high-risk operations.

## Active Protections

1. **Catastrophic Bash Guard** (`matcher: "bash"`, `guard-bash.mjs`)
   - Blocks `rm -rf /`, `rm -rf /*`, `rm -rf ~`, `rm -rf $HOME` (and flag variants like `-fr`, `--recursive --force`).
   - Blocks `git push --force` / `-f` targeting `main` or `master`.
   - Blocks filesystem formatters (`mkfs.*`), raw block device writes (`dd if=... of=/dev/...` excluding `/dev/null`), and remote pipe-to-shell commands (`curl|wget ... | sh|bash`).
   - Fails open silently (exit `0`) on safe commands or unparsable input.

2. **Hardcoded Secret Guard** (`matcher: "write|edit|apply_patch"`, `guard-secrets.mjs`)
   - Inspects `content`, `new_string`, `newText`, added lines in `patch`, and `edits` before writes.
   - Blocks high-confidence patterns: AWS Access Key IDs (`AKIA...`), GitHub PATs (`ghp_...`, `github_pat_...`), PEM private key headers (`-----BEGIN ... PRIVATE KEY-----`), Anthropic keys (`sk-ant-...`), and OpenAI project keys (`sk-proj-...`).
   - Ignores `${credential:...}` / `${...}` placeholders and obvious test markers (`EXAMPLE`, `YOUR_KEY`).
   - Reports only the secret category when blocking — raw secret values are never echoed.

## Verifying and Customizing Hooks

Use `agent_plugins_author` to inspect, test, or extend hooks:

- **List active hooks**:
  `agent_plugins_author(action: "list", kind: "hooks")`
- **Dry-run a hook safely** (preview first, then pass `confirm: true` to run):
  `agent_plugins_author(action: "hook", subAction: "dry_run", sourceId: "<sourceId>", suiteId: "safety-guard", event: "PreToolUse", hookIndex: 0)`
- **Add a custom project/user hook** (preview first, then confirm):
  `agent_plugins_author(action: "hook", subAction: "append", event: "PreToolUse", matcher: "bash", command: "node /path/to/custom-check.mjs")`

To customize `safety-guard` rules for your environment, fork the plugin or add complementary user hooks via `agent_plugins_author` rather than disabling all guards.

## Why Use `${credential:REF}`

Never embed raw API keys, tokens, or private keys in source files, MCP configs, or LSP `env` blocks:

- **Secret separation**: `${credential:REF}` (e.g. `${credential:GITHUB_TOKEN}`) tells DeepSeek Harness to resolve the secret from the host credential store at runtime instead of storing plaintext on disk.
- **Safe sharing & logs**: Configurations using `${credential:REF}` can be committed, shared, and inspected without leaking credentials in git history, tool outputs, or diagnostics.
- **Hook & tool compatibility**: Both `guard-secrets.mjs` and `agent_plugins_author` recognize `${credential:REF}` placeholders and allow them through cleanly.
