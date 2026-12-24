---
name: agent-development
description: This skill should be used when the user asks to "create an agent", "add an agent", "write a subagent", "agent frontmatter", "configure subagent_role", "set reasoning_effort or extension_preset", or needs guidance on agent structure, model routing, and system prompts for DeepSeek Harness plugins.
---

# Agent Development for DeepSeek Harness Plugins

Agents are specialized subagent role cards invoked via `subagent_role`. Each child starts a fresh session with the card body injected as its `deployment:persona-prefix` system prompt and does not inherit the parent conversation.

## Agent File Format

Place plugin agents in `com.deepseek.harness/agents/<name>.md` (and user-authored agents in `~/.agents/agents/<name>.md`).

```markdown
---
name: code-reviewer
description: Review uncommitted changes for correctness, edge cases, and regressions. Use proactively after implementation edits or when the user asks for a code review.
# Optional routing (omit or use model: inherit to follow the parent session):
# provider: deepseek
# model: deepseek-reasoner
# reasoning_effort: high
# extension_preset: none
---

You are an expert code reviewer specializing in correctness and regression analysis.

## Responsibilities
1. Inspect changed files and surrounding call sites.
2. Verify edge cases, error paths, and test coverage.

## Process
1. Read the diff and modified files.
2. Check callers, contracts, and tests.
3. Report concrete findings with file paths and line numbers.

## Output Format
- **Findings**: severity, file:line, concrete issue, and fix.
- **Verification**: commands run and exact observed results.
```

## Frontmatter Contract

| Field | Required | DSH 0.3 Behavior |
| --- | --- | --- |
| `name` | Yes | Lowercase kebab-case (`^[a-z0-9][a-z0-9-]*[a-z0-9]$`), 3–50 chars |
| `description` | Yes | Shown in `subagent-catalog` so the parent knows when to delegate; no `<example>` tags required |
| `model` + `provider` | No | Exact pair routes the child model; omitting `model` or setting `model: inherit` (without `provider`) inherits the parent route |
| `reasoning_effort` | No | Sets reasoning intensity (`reasoningEffort` also accepted, must not conflict); omitted inherits parent when route is unchanged |
| `extension_preset` | No | Binds child to a saved workspace/user preset (`extensionPreset` also accepted), or `none` for zero managed extensions (fails closed if missing/ambiguous) |
| `disabled` | No | `true` hides the card without deleting the file |
| `tools` / `disallowedTools` | No | Preserved in YAML for compatibility, **not enforced** by DSH runtime |

**Routing caveat:** A bare `model` ID, a `provider/model` string, or a lone `provider` without `model` is ignored with a diagnostic and falls back to the parent route. Never combine `model: inherit` with `provider`.

## System Prompt Design

Write the Markdown body in second person (`You are...`) and make it **self-contained** (the child never sees parent history):
- **Role & boundaries**: State domain expertise and read-only vs authoring scope.
- **Step-by-step process**: Use lowercase DSH tool names (`read`, `glob`, `grep`, `edit`, `write`, `apply_patch`, `bash`) when instructing tool use.
- **Quality & output format**: Specify exact evidence requirements (`file:line`, command output) and edge-case handling.
- **Portable paths**: Reference bundled scripts or templates via `${PLUGIN_ROOT}` and persistent plugin storage via `${PLUGIN_DATA}`.

## Delegation & Runtime Behavior

- Parents dispatch roles by calling `subagent_role` with the exact catalog `agent` name and a self-contained `prompt` (foreground or background).
- DSH snapshots the role instructions and validated route at creation time; later card edits apply only to new spawns.
- `extension_preset: none` is ideal for isolated evaluation judges or lightweight tasks that should not load heavy workspace MCP servers.

## Validation & Resources

Validate every agent card before shipping:

```bash
bash ${PLUGIN_ROOT}/skills/agent-development/scripts/validate-agent.sh path/to/agent.md
```

- `references/system-prompt-design.md` — System prompt patterns and templates.
- `references/triggering-examples.md` — Writing crisp `description` triggers for `subagent-catalog`.
- `references/agent-creation-system-prompt.md` — Prompt template for generating agent roles.
- `examples/agent-creation-prompt.md` & `examples/complete-agent-examples.md` — End-to-end role examples.
