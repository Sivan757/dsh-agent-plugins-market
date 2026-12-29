# dsh-agent-plugins

First-party plugin collection for [dsh-agent-plugins-market](https://github.com/Sivan757/dsh-agent-plugins-market), the DeepSeek Harness plugin that installs agent plugins in place. This repository (`Sivan757/dsh-agent-plugins-market`) is the unified home for both the market plugin and this first-party collection, and the market plugin ships a pre-registered source record pointing at it — a fresh install lists these plugins without anyone pasting a URL.

Every directory under `plugins/` conforms to the [Agent Plugins v1 specification](https://agent-plugins.org/specification): a root `plugin.json`, skills under `skills/`, optional MCP servers in `mcp.json`, and DeepSeek Harness-specific surfaces (commands, agent roles, output styles, hooks, and LSP declarations) under the `com.deepseek.harness/` extension namespace.

## Plugins

### `toolkit` (`0.7.0`) — everyday session toolset

Core workflow skills, slash commands, review/simplification agent roles, and output styles for DeepSeek Harness sessions. **10 skills, 5 commands, 2 agent roles, 2 output styles.**

| Surface | Assets |
| --- | --- |
| Skills | `init`, `remember` (proactive preference & pitfall capture with preview confirmation), `plan-task`, `explore`, `verify`, `simplify`, `insight` (offline session-history dashboard with pure-Node fallback and capability health), `agents-md-audit`, `automation-recommender`, `dsh-market-guide` |
| Commands | `/code-reviewer`, `/commit`, `/fix-ci`, `/pr`, `/revise-agents-md` |
| Agent roles | `code-reviewer`, `code-simplifier` |
| Output styles | `concise`, `explanatory` |

Every skill is already a slash entry under its own name (`/init`, `/remember`, `/plan-task`, `/explore`, `/verify`, `/simplify`, `/insight`, `/agents-md-audit`, `/automation-recommender`, `/dsh-market-guide`). The standalone commands exist for multi-step orchestration (`/code-reviewer`, `/commit`, `/pr`, `/fix-ci`, `/revise-agents-md`).

### `plugin-dev` (`0.2.0`) — authoring toolkit

Authoring guides, templates, validation scripts, and skill evaluation tooling aligned with DeepSeek Harness 0.3 and the `com.deepseek.harness` namespace. **8 skills, 1 command, 3 agent roles.**

| Surface | Assets |
| --- | --- |
| Authoring skills | `plugin-structure`, `agent-development`, `command-development`, `hook-development`, `mcp-integration`, `plugin-settings` |
| Creation + evaluation | `skill-creator` (create, improve, benchmark, and optimize skill triggering), `plugin-evals` (native `subagent_role` + `extension_preset: none` evaluation) |
| Commands | `/create-plugin` |
| Agent roles | `agent-creator`, `plugin-validator`, `skill-reviewer` |

### `engineering` (`0.2.0`) — feature & design workflows

Guided feature development, security review, visual design direction, and interactive HTML playgrounds. **2 skills, 1 command, 4 agent roles.**

| Surface | Assets |
| --- | --- |
| Skills | `playground` (self-contained interactive HTML explorers), `frontend-design` (visual design direction) |
| Commands | `/feature-dev` (orchestrates `code-explorer`, `code-architect`, and `feature-reviewer`) |
| Agent roles | `code-architect`, `code-explorer`, `feature-reviewer`, `security-reviewer` |

### `legacy-modernization` (`0.1.0`) — legacy modernization suite

End-to-end legacy system assessment, dependency topology mapping, business-rule extraction, security hardening, same-stack version uplift, strangler-fig transformation, and greenfield reimagining. **0 skills, 10 commands, 8 agent roles, 6 workflow scripts.**

| Surface | Assets |
| --- | --- |
| Commands | `/modernize-preflight`, `/modernize-assess`, `/modernize-map`, `/modernize-extract-rules`, `/modernize-brief`, `/modernize-reimagine`, `/modernize-transform`, `/modernize-uplift`, `/modernize-harden`, `/modernize-status` |
| Agent roles | `architecture-critic`, `business-rules-extractor`, `legacy-analyst`, `scaffolder`, `security-auditor`, `test-engineer`, `uplift-migrator`, `version-delta-analyst` |
| Workflows | `workflows/*.js` + `assets/topology-viewer.html` |

### `safety-guard` (`0.1.0`) — hooks showcase

First-party DeepSeek Harness hooks showcase that blocks catastrophic shell commands (`guard-bash.mjs`) and hardcoded secrets (`guard-secrets.mjs`) via `PreToolUse` command hooks before tool execution. **1 skill, 2 hooks.**

| Surface | Assets |
| --- | --- |
| Skills | `security-hygiene` |
| Hooks | `com.deepseek.harness/hooks/hooks.json` (`PreToolUse` matchers `"bash"` and `"write\|edit\|apply_patch"`) |

### `lsp-essentials` (`0.1.0`) — LSP showcase

First-party DeepSeek Harness LSP showcase providing preconfigured language server declarations for TypeScript/JavaScript, Python, Go, and Rust. **1 skill, 4 LSP servers.**

| Surface | Assets |
| --- | --- |
| Skills | `lsp-setup` |
| LSP servers | `com.deepseek.harness/lsp.json` (`typescript`, `python`, `go`, `rust`) |

## Installing

Installing [dsh-agent-plugins-market](https://github.com/Sivan757/dsh-agent-plugins-market) presets a source record pointing at `https://github.com/Sivan757/dsh-agent-plugins-market.git`. Refresh that source in the market UI (or via `agent_plugins_manage`) to fetch and install any of these 6 plugins. Adding this repository URL as a source manually also works if the preset record was removed or while developing locally.

## Repository rules

- `plugins/<name>/` is one plugin: the directory itself is what the market installs, authored by hand.
- `plugin.json` follows the Agent Plugins v1 schema (`$schema` names the release); the `com.deepseek.harness` namespace is declared in `extensions` (`"schemaVersion": "1.0.0"`) and only then is the namespace directory read — see [the namespace guide](../docs/reference/harness-namespace-authoring.md).
- Skills live at `skills/<name>/SKILL.md` — one level deep, matching the specification.
- Namespaced extension surfaces: `com.deepseek.harness/commands/*.md`, `com.deepseek.harness/agents/*.md`, `com.deepseek.harness/output-styles/*.md`, `com.deepseek.harness/hooks/hooks.json`, and `com.deepseek.harness/lsp.json`.
- Credentials are never written as literal values: personal MCP servers live in `~/.agents/mcp.json` (maintained from the plugin's MCP panel), and secret values use `${credential:REF}` (or `${NAME}` inside `com.deepseek.harness` policy/override seams).

## License

[MIT](../LICENSE). `plugins/plugin-dev`, `plugins/engineering`, and `plugins/legacy-modernization` port content distributed under the Apache-2.0 license — each carries its own copy ([plugin-dev](plugin-dev/LICENSE), [engineering](engineering/LICENSE), [legacy-modernization](legacy-modernization/LICENSE)), and bundled skills with upstream notices keep their own copies ([skill-creator](plugin-dev/skills/skill-creator/LICENSE.txt), [frontend-design](engineering/skills/frontend-design/LICENSE.txt), [insight](toolkit/skills/insight/LICENSE)).
