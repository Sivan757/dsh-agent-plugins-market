---
name: dsh-market-guide
description: Self-help and troubleshooting guide for DeepSeek Harness (DSH) Agent Plugins. Use when the user asks how plugins, skills, commands, agents, hooks, MCP connectors, LSP servers, output styles, workspace presets, or enterprise policy work, or asks why a plugin/server/hook failed to load.
---

# DeepSeek Harness Agent Plugins Guide

Quick reference and troubleshooting guide for `dsh-agent-plugins-market` and DeepSeek Harness 0.3 extensibility.

## 1. The Six Components (+ Styles & Instructions)

| Component | Purpose | User Root (`~/.agents/`) | Plugin Location |
|---|---|---|---|
| **Skills** | On-demand workflows & domain knowledge (`/name`) | `skills/<name>/SKILL.md` | `skills/<name>/SKILL.md` |
| **Commands** | Explicit slash prompts with `$ARGUMENTS` / `$1` | `commands/*.md` | `com.deepseek.harness/commands/*.md` |
| **Agents** | Role cards invoked via `subagent_role` | `agents/*.md` | `com.deepseek.harness/agents/*.md` |
| **Hooks** | Shell commands on 10 lifecycle events | `hooks/hooks.json` or `hooks.json` | `com.deepseek.harness/hooks/hooks.json` |
| **MCP** | External tool servers (`stdio` / `streamable-http`) | `mcp.json` (`~/.agents/mcp.json`, Agent Plugins MCP panel) | `mcp.json` (+ `extensions["com.deepseek.harness"].mcpServers`) |
| **LSP** | Language server diagnostics & navigation | `lsp.json` (`~/.agents/lsp.json`) | `com.deepseek.harness/lsp.json` |

- **Output Styles**: Markdown files with `description` frontmatter under `~/.agents/output-styles/`, plugin `com.deepseek.harness/output-styles/`, or `.claude/output-styles/` (nearest wins). Selecting `default` turns styles off.
- **Instructions (`AGENTS.md` / `CLAUDE.md`)**: Loaded in order: `~/.dsh/AGENTS.md` → `~/.agents/AGENTS.md` → per-directory `AGENTS.md` → `CLAUDE.md` → `AGENTS.local.md` → `CLAUDE.local.md` from project root down to cwd. Caps: **65,536 bytes total** / **1,048,576 bytes per file** (broader files drop first; only most specific file truncates).

## 2. Conversational Tools: `agent_plugins_manage` vs `agent_plugins_author`

- **`agent_plugins_manage`**: Marketplace & preset management — `search`, `inspect` (`suite`, `sources`, `presets`, `inventory`), `source` (`add`/`remove`/`refresh`), `plugin` (`install`/`uninstall`/`enable`/`disable`), and `preset` (`create`/`update`/`delete`/`set_default`/`select_session`).
- **`agent_plugins_author`**: Authoring & service config — `list`, `get`, `upsert_markdown`/`delete_markdown` (`skills`, `agents`, `commands`, `output_styles`), `select_output_style`, `instruction` (`save`/`delete`), `hook` (`append`/`dry_run`), `mcp` (`probe`/`add_direct`/`delete_direct`/`save_override`/`set_enabled`/`set_tool`/`restart`), and `lsp` (`add_direct`/`save_config`/`set_enabled`/`restart`/`delete_direct`).
- Both tools default mutating calls to **dry-run previews** until you confirm (`confirm: true`).

## 3. Personal, Plugin, and Host-managed MCP

- **Personal standalone MCP servers**: Stored in `~/.agents/mcp.json` and maintained by the Agent Plugins extension (MCP panel or `agent_plugins_author` `mcp` `add_direct` / `delete_direct` / `save_override`); editing writes back to that file.
- **Plugin MCP servers**: Defined in `mcp.json` (`stdio` or `streamable-http`; legacy `sse` fails closed with `unsupported-transport`). Global plugin MCP servers mount **`on-demand` by default** so only `load_tools` enters context until requested.
- **Host-managed MCP servers**: Registered with the host MCP manager; they appear read-only in the panel for status, `Probe`, `Retry`, and OAuth login.
- **Secrets**: Never put raw tokens in `mcp.json`, `~/.agents/mcp.json`, or overrides — use **`${credential:REF}`** placeholders (`agent_plugins_author` `mcp` `save_override` or the MCP Credential editor).

## 4. LSP, Output Styles, Workspace Presets & Agent Routing

- **LSP**: Plugins ship `com.deepseek.harness/lsp.json` (`lsp-essentials` covers TS/JS, Python, Go, Rust); users only need the language server binary on `PATH`. Use **Restart server** (or `agent_plugins_author` `lsp` `restart`) if a server exits. Project-local LSP files are diagnosed and **not mounted** because the host LSP registry is global.
- **Workspace Presets**: Save per-workspace resource selections (Marketplace chip / Preset Manager) to keep context lean. A session with no preset follows global toggles.
- **Agent Roles (`subagent_role`)**: Set `model: inherit` or explicit **both** `provider` and `model`, plus `reasoning_effort`. Use **`extension_preset: "<id-or-name>"`** (or `"none"` for zero managed plugins) to isolate subagent capabilities. Note: `tools` / `disallowedTools` are preserved for portability but **not enforced at runtime**.

## 5. Enterprise Policy

When an enterprise policy is active:
- Locked sources/suites cannot be modified, uninstalled, or disabled; enforced surfaces stay on.
- `strictKnownMarketplaces` / disallowed source URLs or `http://` archives (without `allowHttpArchives`) block unapproved sources.
- High-risk policy updates require explicit approval before taking effect.

## 6. Common Troubleshooting

- **Project `.agents/` files not showing up**: Enable **Scan project Agent layouts** (`scanProjectLayouts`, off by default) in **Plugins -> Installed -> Agent Plugins**.
- **MCP `needs-credentials`**: Configure the referenced `${credential:REF}` secret in the MCP Credential editor.
- **Stdio binary not found in GUI app**: DSH resolves login-shell `PATH` automatically, or verify the binary is installed (`which <cmd>`).
- **Plugin `com.deepseek.harness/` ignored**: Ensure `plugin.json` declares `"extensions": { "com.deepseek.harness": { "schemaVersion": "1.0.0" } }`.
