---
description: Incrementally update AGENTS.md or AGENTS.local.md with learnings from this session
---

Review the current session for concrete learnings about working in this codebase and incrementally add missing facts to the appropriate instruction file.

> **Scope distinction:** Use `/remember` for **proactive, single-item capture** of user preferences or non-obvious pitfalls mid-session. Use `/revise-agents-md` for **incremental, end-of-session learnings** discovered while working (a newly discovered test flag, env quirk, or gotcha). Use `/agents-md-audit` for a **full quality audit** of the entire instruction chain (`~/.dsh/AGENTS.md`, `~/.agents/AGENTS.md`, `AGENTS.md`, `CLAUDE.md`, `AGENTS.local.md`, `CLAUDE.local.md`), byte budgets, and structural cleanup.

## Step 1: Reflect on Session Learnings

Identify facts that were missing and caused friction or discovery work in this session:
- Non-obvious build, test, or verification commands/flags
- Project-specific code style rules differing from defaults
- Testing setup, isolation requirements, or quirks
- Environment variables, paths, or configuration gotchas
- Module boundaries or ordering constraints

Skip one-off fixes unlikely to recur, obvious manifest defaults, and generic advice.

## Step 2: Choose the Target Layer

Inspect existing files in the DSH instruction chain:

```bash
find . -maxdepth 4 \( -name "AGENTS.md" -o -name "AGENTS.local.md" -o -name "CLAUDE.md" -o -name "CLAUDE.local.md" \) 2>/dev/null
```

Choose where each addition belongs:
- **Team-shared (`AGENTS.md` or `<subdir>/AGENTS.md`)** — repo-wide or module-specific commands, architecture invariants, and conventions checked into git.
- **Personal per-repo (`AGENTS.local.md`, gitignored)** — local sandbox URLs, private setup quirks, personal workflow notes.
- **User-global (`~/.dsh/AGENTS.md` or `~/.agents/AGENTS.md`)** — cross-project preferences (remember DSH's 65,536-byte total chain cap).
- **Tone/style preferences** — recommend a DSH Output Style (`concise`, `explanatory`, or custom) instead of adding prose rules to `AGENTS.md`.

## Step 3: Draft Concise Diffs

Keep each addition to one crisp line (`<command or pattern> — <why/when>`). Propose targeted diffs:

```markdown
### Update: ./AGENTS.md

**Why:** [one-line reason from this session]

```diff
+ - `<pattern or command>` — <brief rule>
```
```

## Step 4: Apply with Approval

Ask the user for confirmation before modifying any file. Once approved, apply via `agent_plugins_author(action: "instruction", subAction: "save", ...)` (for managed chain entries) or direct file edit (`edit`/`apply_patch`).
