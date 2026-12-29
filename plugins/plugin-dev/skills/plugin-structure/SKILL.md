---
name: plugin-structure
description: This skill should be used when the user asks to "create a plugin", "scaffold a plugin", "understand plugin structure", "organize plugin components", "set up plugin.json", "use ${PLUGIN_ROOT}", "use ${PLUGIN_DATA}", "configure com.deepseek.harness", or needs guidance on Agent Plugins v1 layout and DeepSeek Harness plugin architecture.
---

# Plugin Structure for DeepSeek Harness

DeepSeek Harness (DSH 0.3) loads portable **Agent Plugins v1** suites (`plugin.json`, `skills/`, `mcp.json`) and unlocks DSH-native components through the `com.deepseek.harness` extension namespace.

## Directory Layout

```text
my-plugin/
├── plugin.json                     # Required: Agent Plugins v1 manifest
├── mcp.json                        # Optional: portable MCP definitions
├── skills/                         # Optional: portable skills (one level deep)
│   └── my-skill/
│       ├── SKILL.md                # Required per skill (<= 300 lines)
│       ├── references/             # Detailed docs loaded on demand
│       ├── examples/               # Working examples
│       └── scripts/                # Executable helpers
└── com.deepseek.harness/           # Optional DSH extension namespace
    ├── commands/*.md               # Slash commands
    ├── agents/*.md                 # Subagent role cards
    ├── hooks/hooks.json            # Command hooks (10 DSH events)
    ├── lsp.json                    # LSP server declarations
    └── output-styles/*.md          # Output style cards
```

**Critical rules:**
1. `plugin.json` MUST sit at the plugin root and declare a supported `$schema` (`1.0.0` or `1.1.0`).
2. `com.deepseek.harness/` is read ONLY when `plugin.json` declares `extensions["com.deepseek.harness"].schemaVersion: "1.0.0"`. Without it, only `skills/` and `mcp.json` load.
3. Skills live exactly one level deep at `skills/<name>/SKILL.md`.
4. Root-level `commands/`, `agents/`, `hooks/`, or `.mcp.json` outside `com.deepseek.harness/` are ignored for `agent-plugin-v1` suites with a scan note.
5. Use kebab-case for plugin, skill, command, and agent names.

## Manifest (`plugin.json`)

The portable v1 manifest schema is closed (`additionalProperties: false`). Inline top-level `commands`, `agents`, `hooks`, `mcpServers`, or `lspServers` keys are reported as unknown and ignored.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-plugin",
  "version": "0.1.0",
  "description": "Concise summary of what the plugin does",
  "author": { "name": "Author Name" },
  "license": "Apache-2.0",
  "keywords": ["workflow", "automation"],
  "extensions": {
    "com.deepseek.harness": {
      "schemaVersion": "1.0.0",
      "mcpServers": {
        "api": {
          "auth": { "enabled": true },
          "enabledTools": ["search", "fetch"],
          "startupTimeoutMs": 30000,
          "toolCallTimeoutMs": 45000
        }
      }
    }
  }
}
```

- **`name`** (required): `1–64` chars, lowercase alphanumeric with `.` or `-` (no `--` or `..`).
- **`extensions["com.deepseek.harness"]`**: Carries `schemaVersion: "1.0.0"` and optional per-server `mcpServers` policy (`auth`, `enabledTools`, `disabledTools`, `startupTimeoutMs`, `toolCallTimeoutMs`) for servers declared in `mcp.json`.

## Component Summary

| Component | Path | Purpose |
| --- | --- | --- |
| Skills | `skills/<name>/SKILL.md` | Auto-activating expertise and procedures |
| MCP servers | `mcp.json` | `stdio` and `streamable-http` tool servers (`on-demand` `load_tools` by default) |
| Commands | `com.deepseek.harness/commands/*.md` | User-invoked `/command` shortcuts (`$ARGUMENTS`, named `arguments:`, `` !`cmd` ``) |
| Agent roles | `com.deepseek.harness/agents/*.md` | Subagent personas for `subagent_role` (`provider`+`model`, `reasoning_effort`, `extension_preset`) |
| Hooks | `com.deepseek.harness/hooks/hooks.json` | Deterministic command hooks on 10 lifecycle events |
| LSP | `com.deepseek.harness/lsp.json` | `lspServers` map (`command`, `args`, `extensionToLanguage`) |
| Output styles | `com.deepseek.harness/output-styles/*.md` | Tone/formatting personas (`name`, `description`, `keep-coding-instructions`) |

## Portable Path Variables

Use plugin path variables instead of hardcoded paths (and validate all paths stay inside the plugin root):

| Variable | Resolves to | Where available |
| --- | --- | --- |
| `${PLUGIN_ROOT}` | Installed plugin directory | `mcp.json`, `com.deepseek.harness/*`, skill/command/agent prose (`CLAUDE_PLUGIN_ROOT` in hook/MCP env) |
| `${PLUGIN_DATA}` | Persistent plugin data dir under `$DSH_HOME/agent-plugins/data/` | `mcp.json`, `com.deepseek.harness/*`, skill/command/agent prose (`CLAUDE_PLUGIN_DATA` in hook/MCP env) |
| `${CLAUDE_SKILL_DIR}` | Directory containing the active `SKILL.md` | Skill bodies |
| `${CLAUDE_PROJECT_DIR}` | Calling session's workspace directory | Commands, hooks, skills (`CLAUDE_PROJECT_DIR` in hook env) |

## Authoring, Management & Enterprise Policy

- **Conversational tools**: `agent_plugins_manage` manages marketplace sources, installs, updates, and workspace extension presets; `agent_plugins_author` creates/edits user resources under `~/.agents/` and configures MCP overrides or LSP declarations.
- **User-authored resources**: Personal entries live in `~/.agents/{skills,commands,agents,hooks.json,mcp.json,lsp.json}`. Personal MCP servers are maintained in `~/.agents/mcp.json` from the Agent Plugins MCP panel.
- **Enterprise policy**: Organizations may enforce `strictKnownMarketplaces`, lock sources/plugins, inject `managedInstructions`, or block external hooks (`allowExternalHooks: false`, `strictPluginOnlyCustomization`). Always fail closed on invalid manifests or configs.

## Additional Resources

- `references/manifest-reference.md` — Complete `plugin.json` and `com.deepseek.harness` schema details.
- `references/component-patterns.md` — Component design patterns and DSH integration rules.
- `examples/minimal-plugin.md`, `examples/standard-plugin.md`, `examples/advanced-plugin.md` — Complete plugin layouts.
