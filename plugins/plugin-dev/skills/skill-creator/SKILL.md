---
name: skill-creator
description: Create new skills, modify and improve existing skills, and measure skill performance on DeepSeek Harness. Use when users want to create a skill from scratch, edit or optimize an existing skill, validate DSH frontmatter, run effect evals and benchmarks, or tune a skill description for better triggering accuracy.
---

# Skill Creator (DSH-Native)

Create, validate, and empirically iterate on DeepSeek Harness **Skills** using real subagent runs and persisted session logs.

## Authoring Location & DSH Contract

- **Where Skills live**: Author personal Skills at `~/.agents/skills/<name>/SKILL.md` (or inside a Plugin at `<plugin>/skills/<name>/SKILL.md`). When creating, updating, or toggling personal Skills conversationally, coordinate with `agent_plugins_author` (and `agent_plugins_manage` for catalog or Preset sync).
- **Frontmatter acceptance rules** (enforced by `scripts/quick_validate.py`):
  - `name` (required): kebab-case `^[a-z0-9]+(-[a-z0-9]+)*$`, **3–50 characters**, matching the folder name (preserve original `name` when updating an existing Skill).
  - `description` (required): non-empty string (no `<` or `>`, ≤1024 chars; ~50–500 chars ideal). State **what** the Skill does and **when** to trigger in third person (e.g., `"This skill should be used when..."` or `"<Action>s <target>. Use when..."`, avoiding second-person `"you"`/`"your"`), naming concrete user intents and edge contexts to prevent undertriggering.
  - Optional booleans: `disable-model-invocation` (`true`/`false`), `user-invocable` (`true`/`false`).
  - Optional metadata: `license`, `allowed-tools`, `metadata`, `compatibility` (≤500 chars).
- **Validate early**: Run `python3 <skill-dir>/scripts/quick_validate.py <path/to/skill>` after drafting or editing (works with or without PyYAML).

## Context-Budget & Empirical Ablation

Skills load in three levels: (1) `name` + `description` always in catalog, (2) `SKILL.md` body on load, (3) `scripts/`, `references/`, and `assets/` only when needed.

- **Keep `SKILL.md` under 300 lines** (`quick_validate.py` flags >300 lines; 500 is the hard ceiling). Move long schemas or domain variants into `references/` with a clear pointer on when to read them, and bundle repeated helper code into `scripts/`.
- **Prefer deterministic gates over prose**: Replace heavy `ALWAYS`/`NEVER` instruction walls with scripts, linters, schema checks, or unit tests whenever behavior is verifiable. Explain *why* a rule matters rather than stacking rigid imperatives.
- **Ablate before shipping bloat**: Check trigger open-rates and token overhead (`scripts/run_eval.py check` or the `insight` skill's `capability_health` view) before keeping bulky `references/`. Read subagent transcripts—if a paragraph makes runs waste tool calls or never changes outputs, delete it.
- **Safety**: Never include exploit code, hidden exfiltration, or behavior that surprises the user relative to `description`.

## Workflow: Draft → Eval → Iterate

Adapt to where the user is (new draft, existing Skill iteration, or quick vibe edit if they skip formal evals). Explain technical terms (`JSON`, `assertion`, `benchmark`) briefly if the user seems unfamiliar.

### 1. Capture Intent & Draft

1. If a workflow already exists in the current chat, extract tools, sequence, corrections, and I/O formats first; confirm gaps (triggers, edge cases, dependencies, output format) with the user.
2. Research available MCP tools or existing Skills in parallel if helpful.
3. Draft `SKILL.md` using imperative instructions and concise input/output examples, then check `description` against: concrete trigger phrases, third-person voice, specific scenarios, 50–500 chars, and anti-undertriggering coverage.
4. Draft 2–3 realistic user prompts in `evals/evals.json` (prompts and `expected_output` first; full schema in `references/schemas.md`) and confirm them with the user.

### 2. Run Effect Evals (With-Skill vs. Baseline)

Place artifacts in `<skill-name>-workspace/iteration-<N>/` as a sibling to the Skill directory.

1. **Spawn all runs in one turn** (with-skill AND baseline simultaneously):
   - **With-skill**: pass Skill path, task prompt, input files, and output dir `<workspace>/iteration-<N>/eval-<name>/with_skill/run-1/outputs/`.
   - **Baseline**: for new Skills, run without the Skill (`without_skill/`); for edits, snapshot the prior version first (`cp -r <skill> <workspace>/skill-snapshot/`) and run against `old_skill/`.
   - Write `eval_metadata.json` (`eval_id`, descriptive `eval_name`, `prompt`, `assertions: []`) per eval directory.
2. **Draft assertions while runs execute**: Write objectively verifiable checks into `eval_metadata.json` and `evals/evals.json` (skip forced assertions for purely subjective style tasks).
3. **Capture timing and tokens from DSH logs**: Totals are persisted per subagent session—read them after runs settle:
   ```bash
   python -m scripts.run_eval check <session-id> --skill <name>
   ```
   This reports `seconds`, `total_tokens`, `output_tokens`, and `tool_calls`. Because context is re-sent every step, `total_tokens` is dominated by cache reads—always report `output_tokens` alongside `total_tokens`.
4. **Grade, aggregate, and review**:
   - **Grade**: Evaluate each run inline or via `agents/grader.md` and save `grading.json` next to `outputs/` using exact keys `text`, `passed`, and `evidence` (prefer programmatic checks for objective assertions).
   - **Aggregate**: Run from this Skill's directory:
     ```bash
     python -m scripts.aggregate_benchmark <workspace>/iteration-N --skill-name <name>
     ```
     `aggregate_benchmark.py` requires the `eval-*/<config>/run-*/grading.json` layout; if you omit `run-N/`, build `benchmark.json` directly per `references/schemas.md` (with `with_skill` before baseline).
   - **Analyze & launch viewer**: Review patterns via `agents/analyzer.md`, then start the review UI as a managed background job (and stop it when done):
     ```bash
     python <skill-dir>/eval-viewer/generate_review.py <workspace>/iteration-N \
       --skill-name "<name>" --benchmark <workspace>/iteration-N/benchmark.json
     ```
     Pass `--previous-workspace <workspace>/iteration-<N-1>` on iteration 2+, or `--static <out.html>` in headless environments.
5. **Read feedback & generalize**: Read `feedback.json` (from workspace or `~/Downloads/feedback.json` in static mode). Fix root causes rather than overfitting to single examples, extract repeated subagent scripts into `scripts/`, rerun into `iteration-<N+1>/`, and stop when feedback is empty or improvements plateau. For rigorous A/B checks, see `agents/comparator.md` and `agents/analyzer.md`.

### 3. Description Optimization Loop

Triggering is *observed* in DSH subagent session logs (`{"type":"tool/call","data":{"name":"skill","arguments":"{\"name\":\"<skill>\"}"}}`), never self-reported.

1. **Create 20 trigger queries** (`evals/trigger-eval.json`): 8–10 realistic should-trigger prompts (varied phrasing, implicit need, backstory/paths) and 8–10 tricky near-miss should-not-trigger prompts (adjacent domains, not trivial negatives). Note that simple one-step queries rarely trigger any Skill.
2. **Review with the user**: Populate `assets/eval_review.html` (`__EVAL_DATA_PLACEHOLDER__`, `__SKILL_NAME_PLACEHOLDER__`, `__SKILL_DESCRIPTION_PLACEHOLDER__`), open `/tmp/eval_review_<skill-name>.html`, and pick up the exported `~/Downloads/eval_set.json`.
3. **Run the loop** from this Skill's directory:
   ```bash
   python -m scripts.run_loop init loop/ --skill-path <path-to-skill> --eval-set <eval-set.json>
   ```
   Per iteration:
   - Spawn one bounded subagent per train query (`"proceed only until the next action is clear, using at most 3 tool calls"`—triggering happens before the first tool call).
   - Bind & score: `python -m scripts.run_eval bind loop/train-runs.json --query <id> --session <session-id>`, then `python -m scripts.run_eval score loop/train-runs.json --json loop/train-report.json`.
   - Record: `python -m scripts.run_loop record loop/ --iteration <n> --train-report loop/train-report.json`.
   - Propose only if there are failures: `python -m scripts.improve_description prompt --report loop/train-report.json --skill-path <path> --out loop/prompt.txt`, write `<new_description>` to a file, and run `python -m scripts.improve_description accept --report loop/train-report.json --skill-path <path> --candidate <file> --out-history loop/history.json --out loop/next.txt`.
   - Evaluate the winner on held-out `loop/test-runs.json` (`--test-report`), extract `python -m scripts.run_loop best loop/ --out best.txt`, and render `python -m scripts.run_loop report loop/ --out report.html`.
   - Remember: workspace contents and competing Skills affect trigger verdicts; do not rewrite an all-correct description.

## Fallbacks & Packaging

- **Without subagents**: Follow `SKILL.md` inline per test case and lean on human review; skip baseline, benchmark, blind comparison, and trigger evals (never simulate trigger guesses).
- **Updating read-only Skills**: Copy to `/tmp/<skill-name>/`, preserve `name`, edit and validate there.
- **Package**: Run `python -m scripts.package_skill <path/to/skill-folder> [out-dir]` (validates via `quick_validate.py` and excludes `evals/`, `__pycache__/`, `node_modules/`).

## Reference Files

- `agents/grader.md`, `agents/comparator.md`, `agents/analyzer.md` — Specialized eval subagent instructions.
- `references/schemas.md` — Exact schemas for `evals.json`, `grading.json`, `benchmark.json`, and `eval_metadata.json`.
