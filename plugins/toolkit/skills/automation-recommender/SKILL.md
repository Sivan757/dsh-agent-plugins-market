---
name: automation-recommender
description: Analyze a codebase and recommend DeepSeek Harness automations (plugins, presets, MCP connectors, LSP servers, skills, hooks, subagent roles, output styles). Use when the user asks for automation recommendations, wants to optimize their DeepSeek Harness setup, or asks what DSH extensibility features fit a project.
---

# Automation Recommender

Analyze codebase patterns to recommend tailored DeepSeek Harness 0.3 automations. **This skill is read-only**: it analyzes the repo and outputs top recommendations without modifying files. Once the user picks items to implement, they can ask the agent to apply them via `agent_plugins_manage` / `agent_plugins_author` or workspace edits.

## Output Guidelines

- **Recommend 1-2 per relevant category** (skip irrelevant categories so output stays focused).
- **If the user asks for one category**, provide 3-5 tailored options for that category.
- **Note context cost**: remind users that **Workspace Presets** (`agent_plugins_manage`) and `on-demand` MCP (`load_tools`) prevent prompt/tool bloat.

## DSH 0.3 Extensibility Overview

| Capability | Where Configured / Managed | Best For |
|------------|----------------------------|----------|
| **Plugins & Presets** | `agent_plugins_manage` / Workspace Presets | Installing first-party suites (`toolkit`, `plugin-dev`, `engineering`, `legacy-modernization`, `safety-guard`, `lsp-essentials`) and scoping active resources per workspace |
| **MCP Connectors** | Agent Plugins MCP panel / `~/.agents/mcp.json` for personal standalone; plugin `mcp.json` (`on-demand` `load_tools`, `${credential:REF}`) or project `.mcp.json`/`.agents/mcp.json` | External APIs, databases, browsers, live docs |
| **LSP Servers** | `lsp-essentials` plugin or `~/.agents/lsp.json` (`agent_plugins_author` `lsp`) | Type-checked symbol navigation & diagnostics (user/plugin level; project LSP is diagnosed, not mounted) |
| **Skills & Commands** | `~/.agents/{skills,commands}/` (`agent_plugins_author`) or `.agents/{skills,commands}/` (requires `scanProjectLayouts`) | On-demand workflows (`/skill-name`) and domain guides |
| **Hooks** | `~/.agents/hooks/hooks.json` (`agent_plugins_author`) or `.agents/hooks/hooks.json` (requires `scanProjectLayouts`) | Deterministic checks across DSH's 10 lifecycle events (`PreToolUse`, `PostToolUse`, `Stop`, etc.) |
| **Agent Roles** | `~/.agents/agents/*.md` or `.agents/agents/*.md` (`subagent_role`) | Parallel reviewers/specialists with optional `provider`/`model`/`reasoning_effort` and `extension_preset` |
| **Output Styles** | Output Styles tab (`~/.agents/output-styles/*.md`, plugin `output-styles/`, or `.claude/output-styles/`) | Consistent response formatting/tone without bloating `AGENTS.md` |

## Workflow

### Phase 1: Read-Only Codebase Scan

Inspect manifests, configs, and existing DSH/Agent layouts without modifying anything:

```bash
ls -la package.json pyproject.toml Cargo.toml go.mod pom.xml tsconfig.json 2>/dev/null
ls -la .agents/ .claude/ .mcp.json AGENTS.md CLAUDE.md 2>/dev/null
ls -la src/ app/ lib/ tests/ components/ 2>/dev/null
```

Check key indicators: language/framework, formatter/linter configs (`.prettierrc`, `eslint.config.*`, `ruff.toml`), test runners, databases/cloud SDKs, GitHub/CI workflows, and sensitive files (`.env`, lockfiles).

### Phase 2: Select Top Recommendations

Consult the detailed reference files as needed:
- **Plugins & Presets**: [references/plugins-reference.md](references/plugins-reference.md) — recommend from the 6 first-party suites (`toolkit`, `plugin-dev`, `engineering`, `legacy-modernization`, `safety-guard`, `lsp-essentials`) and suggest a scoped **Workspace Preset** when multiple heavy plugins apply.
- **MCP Connectors**: [references/mcp-servers.md](references/mcp-servers.md) — recommend the Agent Plugins MCP panel (`~/.agents/mcp.json`) for personal servers, plugin `mcp.json` (`on-demand` `load_tools`, `${credential:REF}`) for packaged integrations, or project `.mcp.json`/`.agents/mcp.json` (when `scanProjectLayouts` is on).
- **Skills & Commands**: [references/skills-reference.md](references/skills-reference.md) — recommend first-party skills/commands plus 1-2 custom repo workflows (`disable-model-invocation: true` for side effects, `${CLAUDE_SKILL_DIR}` for bundled scripts).
- **Hooks**: [references/hooks-patterns.md](references/hooks-patterns.md) — use DSH's 10 events and lowercase tool matchers (`write|edit|apply_patch`, `bash`).
- **Agent Roles (Subagents)**: [references/subagent-templates.md](references/subagent-templates.md) — recommend `subagent_role` cards with `extension_preset` scoping; note `tools:` is preserved for portability but not enforced at runtime.

Also consider **LSP** (`lsp-essentials` for TypeScript, Python, Go, Rust) and **Output Styles** (`concise` / `explanatory` from `toolkit`, or a custom style via `agent_plugins_author`).

### Phase 3: Output Recommendations Report

Present a concise, actionable report:

```markdown
## DeepSeek Harness Automation Recommendations

### Codebase Profile
- **Stack**: [language / framework / package manager]
- **Signals**: [linters, tests, DBs, CI, sensitive files]

### Recommended First-Party Suites & Presets
- **[suite-name]**: [why it fits; install via `agent_plugins_manage`]
- **Workspace Preset**: [suggested scoped preset if multiple plugins/MCPs are used]

### MCP Connectors & LSP
- **[server/LSP]**: [why; configure in the Agent Plugins MCP panel (`~/.agents/mcp.json`), `~/.agents/lsp.json`, or `lsp-essentials`]

### Hooks, Skills & Agent Roles
- **Hook (`PostToolUse` / `PreToolUse`)**: [matcher `write|edit|apply_patch` or `bash`, exact value]
- **Skill / Command**: [name, invocation mode, where to author via `agent_plugins_author` or `.agents/`]
- **Agent Role (`subagent_role`)**: [role + suggested `extension_preset`]
- **Output Style**: [if relevant: `concise` / `explanatory`]

Want more options in one category, or want me to implement any of these with `agent_plugins_manage` / `agent_plugins_author`?
```

Note clearly: project-local `.agents/` / `.claude/` / `.mcp.json` resources are discovered only when **Scan project Agent layouts** (`scanProjectLayouts`, off by default) is enabled in Agent Plugins settings.
