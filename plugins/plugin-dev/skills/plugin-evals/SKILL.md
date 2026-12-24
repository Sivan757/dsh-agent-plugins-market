---
name: plugin-evals
description: This skill should be used when the user asks to "test my plugin", "write plugin evals", "benchmark a plugin", "measure plugin triggering", or needs DSH-native evaluation using subagent_role, extension_preset none baselines, and persisted session JSONL logs.
---

# Plugin Evals on DeepSeek Harness

Measure what a plugin reliably contributes by running realistic cases in two arms — **with the plugin** and **without plugins** (`extension_preset: none`) — and scoring persisted DSH session JSONL logs plus output artifacts.

## Suite Layout

Store evaluation cases under `evals/` in the plugin root (add `evals/results/` to `.gitignore`):

```text
<plugin>/
├── plugin.json
├── skills/...
└── evals/
    ├── <case>/
    │   ├── prompt.md           # Natural user prompt + case frontmatter
    │   ├── graders/            # Deterministic + rubric checks
    │   └── fixtures/           # Optional workspace input files
    └── results/                # Ephemeral run outputs (gitignored)
```

## Step 1 — Design Realistic Cases

Use `ask_user_question` to confirm which skill, command, agent, or MCP server is under test, concrete success criteria, and near-miss negative cases that should NOT trigger.

Write `prompt.md` naturally **without naming the skill** (naming the skill tests obedience, not triggering):

```markdown
---
name: validate-hook-case
runs: 3
allowed_tools: [read, glob, grep, bash, skill]
---

Check whether our PreToolUse hook configuration is valid for DSH and fix any event name or matcher mistakes.
```

## Step 2 — Run Isolated Arms with `subagent_role` & `extension_preset`

DSH isolates evaluation runs using agent role cards and extension presets rather than an external CLI:

1. **Create a temporary scratch workspace** per run (copying any `fixtures/`) so arms never mutate shared state or leak outputs across runs.
2. **Baseline arm (`extension_preset: none`)**: Define a role card with `extension_preset: none` (zero managed plugins) and dispatch it via `subagent_role` with a self-contained prompt pointing to the scratch workspace.
3. **Treatment arm (plugin enabled)**: Dispatch a role card bound to a workspace extension preset that enables **only** the plugin under test (use `agent_plugins_manage` to inspect/create the evaluation preset).
4. **Launch parallel runs**: Spawn both arms for each case in one turn (`run_in_background: true` or concurrent calls), then wait for completion.

## Step 3 — Inspect Persisted DSH Session Logs

DSH records every run to `$DSH_HOME/sessions/<workspace>/<session-id>/session.v*.jsonl[.zstd]`:

- **Skill triggering**: Look for `{"type": "tool/call", "data": {"name": "skill", "arguments": "{\"name\":\"<skill>\"}"}}`.
- **Tool usage & PTC**: Check `tool/call` (`read`, `write`, `edit`, `apply_patch`, `bash`, `glob`, `grep`, `mcp__plugin_<plugin>_<server>__<tool>`) and `tool/ptc-dispatch` events.
- **Cost & latency**: Read `assistant/message` `usage.outputTokens` alongside `usage.totalTokens` and event `time` timestamps.

Reuse `skill-creator/scripts/run_eval.py` (`check` / `score`) to read `.jsonl` and `.jsonl.zstd` logs deterministically, and `skill-creator/scripts/aggregate_benchmark.py` to compute treatment vs baseline deltas (`with_skill` - `without_skill`).

## Step 4 — Grade Outcomes & Compute Delta

Combine two grader types per case:
- **Deterministic checks**: File existence, regex/AST/schema checks on created files, exit codes, and `tool/call` checks (`tool: skill`, `name: <skill>`).
- **Blind LLM judge** (for qualitative rubrics): Use an isolated judge role with `extension_preset: none`, feeding anonymized outputs A/B (see `skill-creator/agents/comparator.md`).

Compute `Δ = WITH - W/OUT` across pass rate, `output_tokens`, and wall time.

## Step 5 — Gate & Report

- Reject changes when `Δ <= 0` on core cases or when negative near-miss cases trigger the plugin (`false_positive > 0`).
- Report the summary table (`CASE | WITH | W/OUT | Δ | RUNS | OUTPUT_TOKENS | NOTES`), failing assertions, and concrete description or instruction fixes.
