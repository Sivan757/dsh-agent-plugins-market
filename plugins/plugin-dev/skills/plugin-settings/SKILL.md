---
name: plugin-settings
description: This skill should be used when the user asks about "plugin settings", "store plugin configuration", "${PLUGIN_DATA}", ".local.md files", "read YAML frontmatter", "per-project plugin settings", or wants to persist plugin state across DeepSeek Harness sessions.
---

# Plugin Settings & State for DeepSeek Harness

DeepSeek Harness provides two distinct mechanisms for plugin state and configuration:

1. **Managed plugin storage (`${PLUGIN_DATA}`)**: The built-in DSH directory (`$DSH_HOME/agent-plugins/data/<plugin>/`, exported to hook and MCP processes as `CLAUDE_PLUGIN_DATA`) for durable plugin state across upgrades.
2. **Project-local `.agents/<plugin>.local.md` files**: A **plugin-local convention** (NOT a built-in host settings seam) where a plugin's own hooks or commands read per-project YAML frontmatter and Markdown instructions from the workspace.

For workspace-level plugin/hook/MCP toggling and preset selection, DSH provides the built-in **Extension Presets** and plugin switches (managed in UI or via `agent_plugins_manage`).

## Using `${PLUGIN_DATA}` (Host-Managed Plugin Data)

Use `${PLUGIN_DATA}` (or `$CLAUDE_PLUGIN_DATA` inside scripts) for caches, SQLite/JSON state, or generated artifacts that belong to the plugin rather than a git repo:

```bash
STATE_DIR="${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}/my-plugin-data}"
mkdir -p "$STATE_DIR"
```

## The `.agents/<plugin>.local.md` Convention

When users need per-project rules or toggles committed/ignored in a repository, store them in `.agents/<plugin-name>.local.md` (and add `.agents/*.local.md` to `.gitignore`):

```markdown
---
enabled: true
strict_mode: false
max_file_size: 100000
---

# Project Rules

Prefer strict error checks for files under `src/core/`.
```

## Safe Parsing in Hook & Command Scripts

Always extract **only the opening YAML frontmatter block** with `awk` (stopping at the second `---` so horizontal rules `---` in the Markdown body do not corrupt parsing), and guard optional `grep`s with `|| true` under `set -euo pipefail`:

```bash
#!/bin/bash
set -euo pipefail

SETTINGS_FILE="${CLAUDE_PROJECT_DIR:-.}/.agents/my-plugin.local.md"
[ -f "$SETTINGS_FILE" ] || exit 0

FRONTMATTER=$(tr -d '\r' < "$SETTINGS_FILE" | awk '
  NR==1 && $0=="---" { in_fm=1; next }
  in_fm && $0~/^---[[:space:]]*$/ { exit }
  in_fm { print }
')
[ -n "$FRONTMATTER" ] || exit 0

ENABLED=$(printf '%s\n' "$FRONTMATTER" | grep '^enabled:' | head -1 | sed 's/^enabled:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)
[ "$ENABLED" = "true" ] || exit 0
```

To read the Markdown body after the closing `---`:

```bash
BODY=$(tr -d '\r' < "$SETTINGS_FILE" | awk 'BEGIN{c=0} $0~/^---[[:space:]]*$/{c++; next} c>=2 {print}')
```

When blocking or asking from a `PreToolUse` hook, format JSON with `jq -n --arg ...` so special characters in settings values are safely escaped.

## Utilities & Resources

- `scripts/parse-frontmatter.sh <file.md> [field]` — Safely extract opening YAML frontmatter or a single field.
- `scripts/validate-settings.sh <file.local.md>` — Validate `.local.md` frontmatter and structure.
- `examples/read-settings-hook.sh`, `examples/example-settings.md`, `examples/create-settings-command.md` — Working hook, template, and setup command patterns.
- `references/parsing-techniques.md` & `references/real-world-examples.md` — Safe parsing helpers and multi-field patterns.
