---
name: agents-md-audit
description: Audit and improve AGENTS.md / CLAUDE.md instruction files across the full DeepSeek Harness chain. Use when the user asks to check, audit, optimize, or clean up AGENTS.md or CLAUDE.md files, or mentions instruction byte budgets and project memory optimization.
---

# AGENTS.md Audit

Audit, score, and refine the DeepSeek Harness instruction chain to keep context crisp, accurate, and within byte budgets.

> **Scope distinction:** Use `/agents-md-audit` for a **comprehensive quality & byte-budget audit** across all instruction files. Use `/revise-agents-md` for **incremental end-of-session learnings** discovered during a task, or `/remember` for **proactive single-item capture** of user preferences and pitfalls mid-session.

**This skill can edit instruction files.** Always output the full quality report and obtain user confirmation before applying changes.

## Phase 1: Discovery & Byte-Budget Check

Inspect the full DSH instruction chain — user-global roots first, then project root down to the session directory (per directory order: `AGENTS.md` → `CLAUDE.md` → `AGENTS.local.md` → `CLAUDE.local.md`):

```bash
ls -la ~/.dsh/AGENTS.md ~/.agents/AGENTS.md 2>/dev/null
find . -maxdepth 5 \( -name "AGENTS.md" -o -name "CLAUDE.md" -o -name "AGENTS.local.md" -o -name "CLAUDE.local.md" \) 2>/dev/null | sort
```

Measure byte sizes (`wc -c` on discovered files) against DSH's shipped caps:
- **65,536 bytes total** injected baseline (over budget: broader files are omitted first; only the most specific file is truncated)
- **1,048,576 bytes per file** (files exceeding this never load)
- **Deduplication**: identical trimmed content within a group (the two user-global roots, or one project directory) loads once; flag duplicates (`CLAUDE.md` repeating `AGENTS.md`) unless intentionally symlinked.

## Phase 2: Quality Assessment

Evaluate each discovered file against [references/quality-criteria.md](references/quality-criteria.md). The rubric aligns with `/init` so minimal, high-signal `/init` files score **A (90-100)**:

| Criterion | Weight | Check |
|-----------|--------|-------|
| Commands & workflows | 20 | Non-obvious build, test, lint, and verification commands documented |
| Architecture clarity | 20 | Concise map of key directories, boundaries, and entry points (no exhaustive file dumps) |
| Non-obvious patterns | 15 | Gotchas, invariants, env prerequisites, and quirks captured |
| Conciseness | 15 | Every line earns its place ("would omitting this cause mistakes?"); no generic advice or tone bloat |
| Currency | 15 | Commands, paths, and references match current codebase |
| Actionability | 15 | Concrete, copy-pasteable commands and real paths |

**Grades:** **A** (90-100) · **B** (70-89) · **C** (50-69) · **D** (30-49) · **F** (0-29).

## Phase 3: Quality Report Output

**ALWAYS present the report BEFORE making any edits.**

```markdown
## AGENTS.md Chain Quality Report

### Summary
- Files found: X (Total bytes: Y / 65,536)
- Average score: X/100
- Red flags: [budget risks, duplicate content, stale paths, generic filler]

### File-by-File Assessment
#### 1. ./AGENTS.md (Project Root) — XX/100 (Grade X, Y bytes)
| Criterion | Score | Notes |
|---|---|---|
| Commands & workflows | X/20 | ... |
| Architecture clarity | X/20 | ... |
| Non-obvious patterns | X/15 | ... |
| Conciseness | X/15 | ... |
| Currency | X/15 | ... |
| Actionability | X/15 | ... |

**Issues / Red Flags:** ...
**Recommended Changes:** ...
```

## Phase 4: Targeted Updates & Approval

Propose minimal, targeted diffs (add missing non-obvious commands/gotchas; prune stale refs, duplicate content, or generic advice; move response-tone preferences to DSH **Output Styles**). Ask for explicit approval, then apply via `agent_plugins_author(action: "instruction", subAction: "save", ...)` or direct file edits (`edit`/`apply_patch`).

See [references/templates.md](references/templates.md) for minimal templates and [references/update-guidelines.md](references/update-guidelines.md) for diff formatting.
