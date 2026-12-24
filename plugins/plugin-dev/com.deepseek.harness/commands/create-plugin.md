---
description: Guided end-to-end plugin creation workflow with component design, implementation, and validation for DeepSeek Harness
argument-hint: Optional plugin description
---

# Plugin Creation Workflow (DSH 0.3)

Guide the user through creating a complete DeepSeek Harness plugin in **8 phases**: discover requirements, plan components, clarify details, scaffold structure, implement components, validate, test, and document.

## Core Principles

- **Clarify before building**: Ask concrete questions via `ask_user_question` when requirements are ambiguous.
- **Load plugin-dev skills on demand**: Use the `skill` tool to load `plugin-structure`, `skill-creator`, `command-development`, `agent-development`, `hook-development`, `mcp-integration`, `plugin-settings`, and `plugin-evals`.
- **Use specialized agents**: Dispatch `agent-creator`, `plugin-validator`, and `skill-reviewer` via `subagent_role`.
- **Use DSH 0.3 contracts**: Agent Plugins v1 root (`plugin.json`, `skills/`, `mcp.json`) + `com.deepseek.harness/` namespace (`commands/`, `agents/`, `hooks/hooks.json`, `lsp.json`, `output-styles/`), lowercase DSH tools (`read`, `write`, `edit`, `apply_patch`, `bash`, `glob`, `grep`, `skill`), `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`.

**Initial request:** $ARGUMENTS

---

## Phase 1: Discovery

1. Track all 8 phases in a checklist.
2. Summarize the plugin goal from `$ARGUMENTS`, or ask what problem it solves, who uses it, and what existing workflows or APIs it integrates with.
3. Confirm the summary with the user before planning components.

## Phase 2: Component Planning

Load `plugin-structure` with `skill`, then map requirements to components:

- **Skills** (`skills/<name>/SKILL.md`): Domain knowledge, procedures, and scripts.
- **Commands** (`com.deepseek.harness/commands/*.md`): User-invoked `/command` shortcuts (`arguments:`, `argument-hint`, `` !`cmd` ``).
- **Agents** (`com.deepseek.harness/agents/*.md`): Autonomous subagent roles for `subagent_role`.
- **Hooks** (`com.deepseek.harness/hooks/hooks.json`): Deterministic command hooks on DSH's 10 events.
- **MCP** (`mcp.json` + `extensions["com.deepseek.harness"].mcpServers`): `stdio` or `streamable-http` servers (`on-demand` `load_tools`).
- **LSP / Output Styles** (`com.deepseek.harness/{lsp.json,output-styles/*.md}`): Language servers or response personas.
- **Settings**: Plugin-local `.agents/<plugin>.local.md` or `${PLUGIN_DATA}` state.

Present a component table and get user confirmation.

## Phase 3: Detailed Design & Clarifying Questions

Resolve ambiguities for each planned component (triggers, arguments, tool permissions, hook events/matchers, MCP auth/`${credential:REF}`, settings schema) and wait for user confirmation before scaffolding.

## Phase 4: Plugin Structure Creation

1. Confirm target directory and kebab-case plugin name.
2. Create only needed directories (`skills/<name>/`, `com.deepseek.harness/{commands,agents,hooks,output-styles}/`).
3. Write root `plugin.json`:
   ```json
   {
     "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
     "name": "plugin-name",
     "version": "0.1.0",
     "description": "<brief description>",
     "author": { "name": "<author>" },
     "license": "Apache-2.0",
     "extensions": {
       "com.deepseek.harness": { "schemaVersion": "1.0.0" }
     }
   }
   ```
4. Add `README.md` and `.gitignore` (ignore `.agents/*.local.md`, `evals/results/`, `.DS_Store`).

## Phase 5: Component Implementation

Load the corresponding `plugin-dev` skill before writing each component type:

- **Skills** (`skill-creator`): Write `SKILL.md` <= 260 lines (hard cap 300), third-person `description`, imperative body, details in `references/`/`scripts/`. Review with `skill-reviewer`.
- **Commands** (`command-development`): Write `com.deepseek.harness/commands/*.md` for the agent; quote `argument-hint` starting with `[` and use `${PLUGIN_ROOT}` / `${PLUGIN_DATA}`.
- **Agents** (`agent-development`): Generate `com.deepseek.harness/agents/*.md` via `agent-creator` (`inherit` or exact `provider`+`model`, self-contained prompt) and run `validate-agent.sh`.
- **Hooks** (`hook-development`): Write command hooks (`type: "command"` only) in `com.deepseek.harness/hooks/hooks.json` with lowercase tool matchers (`bash`, `write|edit|apply_patch`). Validate with `validate-hook-schema.sh` and `test-hook.sh`.
- **MCP / LSP** (`mcp-integration`): Configure `stdio` or `streamable-http` in `mcp.json` (never `sse` or `ws`), per-server policy in `plugin.json`, secrets via `${credential:REF}` in overrides/connectors, and LSP servers in `com.deepseek.harness/lsp.json`.
- **Settings** (`plugin-settings`): Document `.agents/<plugin>.local.md` and parse safely with `awk` + `|| true`.

## Phase 6: Validation & Quality Check

1. Dispatch `plugin-validator` via `subagent_role` against the new plugin root.
2. Run `quick_validate.py`, `validate-agent.sh`, `validate-hook-schema.sh`, `hook-linter.sh`, and `bash -n` on all scripts.
3. Fix all critical issues and report remaining warnings to the user.

## Phase 7: Testing & Verification

1. Add the plugin directory as a local source in DSH (`agent_plugins_manage` or **Plugins -> Sources**), refresh, and install/enable it.
2. Verify each component: trigger skills and check logs with `skill-creator/scripts/run_eval.py`, test `/command` invocations, dry-run hooks in the Hooks tab, and probe MCP/LSP servers in the MCP/LSP panels.
3. Optionally create an `evals/` suite using `plugin-evals` (`extension_preset: none` baseline vs plugin arm).

## Phase 8: Documentation & Next Steps

1. Verify `README.md` documents features, installation, required `${credential:REF}` / env configuration, and `.local.md` settings templates.
2. If publishing to a collection: either place the plugin under a rooted collection's `plugins/` directory or register it in `.claude-plugin/marketplace.json` / `marketplace.json`.
3. Present a concise summary of created files, validation results, and next steps.
