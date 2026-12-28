# Plugin Suites & Workspace Presets (DSH 0.3)

First-party plugin suites live in this marketplace and can be searched, installed, enabled, and scoped into **Workspace Presets** with `agent_plugins_manage`.

## First-Party Suites

| Suite | Best For | Key Capabilities |
|-------|----------|------------------|
| **`toolkit`** | Every DSH workspace | `/init`, `/remember`, `/plan-task`, `/verify`, `/explore`, `/simplify`, `/insight`, `/agents-md-audit`, `/revise-agents-md`, `/automation-recommender`, `/dsh-market-guide`, `/commit`, `/pr`, `/fix-ci`, `code-reviewer` + `code-simplifier` agents, `concise` + `explanatory` output styles |
| **`plugin-dev`** | Authoring plugins, skills, hooks, MCPs | `skill-creator`, `skill-development` / `command-development` / `agent-development` / `hook-development` / `mcp-integration` / `plugin-settings` / `plugin-structure`, `plugin-evals` |
| **`engineering`** | Feature development & UI/playground workflows | `/feature-dev` with `code-explorer` / `code-architect` / `feature-reviewer` / `security-reviewer` agents, `frontend-design` skill, `playground` interactive HTML skill |
| **`legacy-modernization`** | Auditing & migrating legacy codebases | `modernize-*` workflows & commands (`modernize-assess`, `modernize-extract-rules`, `modernize-harden`, `modernize-uplift`, etc.) with 8 specialized agents |
| **`safety-guard`** | Guarding bash commands & secrets | `PreToolUse` hooks blocking catastrophic `bash` commands and hardcoded secrets in `write\|edit\|apply_patch`, plus `security-hygiene` skill |
| **`lsp-essentials`** | Code intelligence & diagnostics | Preconfigured `com.deepseek.harness/lsp.json` for TypeScript/JS (`typescript-language-server`), Python (`pyright-langserver`), Go (`gopls`), Rust (`rust-analyzer`), plus `lsp-setup` skill |

## Quick Reference: Codebase Signal → Suite

| Codebase Signal | Recommended Suite |
|---|---|
| General repo / new DSH setup | `toolkit` |
| Developing plugins, skills, or hooks | `plugin-dev` |
| Active feature work, React/UI, or interactive prototyping | `engineering` |
| Legacy monolith, migration, or dependency uplift | `legacy-modernization` |
| Production repo, `.env`/credentials, or strict bash guardrails | `safety-guard` |
| TypeScript, Python, Go, or Rust codebase | `lsp-essentials` |

## Workspace Presets & Output Styles

- **Workspace Presets**: Use `agent_plugins_manage(action: "preset", subAction: "create" | "set_default" | "select_session", ...)` to enable only the plugins, skills, and MCP servers a specific workspace needs. This keeps context prefixes lean and cache hit rates high.
- **Output Styles**: Recommend selecting `concise` or `explanatory` (shipped in `toolkit`), or authoring a custom style with `agent_plugins_author(action: "upsert_markdown", kind: "output_styles", ...)`.
- **Installation**: Search and install suites via `agent_plugins_manage(action: "search" | "plugin", ...)` or the Marketplace tab in Agent Plugins.
