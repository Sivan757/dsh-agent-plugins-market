# AGENTS.md Update Guidelines

## Core Principle

Only add facts that prevent concrete mistakes in future sessions. Keep the entire DSH chain (`~/.dsh/AGENTS.md`, `~/.agents/AGENTS.md`, and project `AGENTS.md` / `CLAUDE.md` / `AGENTS.local.md` / `CLAUDE.local.md`) concise and well under the 65,536-byte baseline cap.

## What TO Add

- **Non-obvious commands/flags**: e.g., `pnpm run check:bundle` or `pytest -k 'name' --no-cov`
- **Architecture boundaries**: key directories, layer rules, reusable shared helpers
- **Gotchas & ordering invariants**: e.g., "run codegen before tests" or "tests share DB state; run sequentially"
- **Required env setup**: env vars, toolchains (e.g. Node version), or isolation rules

## What NOT to Add

- **Obvious manifest defaults** (`npm test`, `cargo build`) or **exhaustive file-by-file listings**
- **Generic best practices** ("write tests", "handle errors cleanly")
- **One-off bug narratives** unlikely to recur
- **Response tone preferences** ("be concise", "explain steps") — configure a DSH **Output Style** instead
- **Unsupported `@import` stubs** — DSH walks directories automatically; put shared personal rules in `~/.dsh/AGENTS.md` or `~/.agents/AGENTS.md`
- **Duplicate content** across `AGENTS.md` and `CLAUDE.md` in the same directory

## Diff Format for Proposed Updates

```markdown
### Update: ./AGENTS.md

**Why:** [one-line reason]

```diff
+ - `<command or rule>` — <brief why/when>
```
```

Apply approved changes using `agent_plugins_author(action: "instruction", subAction: "save", ...)` (for managed chain entries) or direct `edit`/`apply_patch`.
