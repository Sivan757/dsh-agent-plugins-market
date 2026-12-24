---
name: init
description: Set up a minimal AGENTS.md (and optionally skills, hooks, or output styles) for this repo. Use when the user asks to "initialize the project", "generate AGENTS.md", "set up project instructions", or runs /init.
---

Set up a minimal `AGENTS.md` (and optionally skills, hooks, or output styles) for this repo. `AGENTS.md` is injected into every session (within DSH's 65,536-byte total / 1,048,576-byte per-file baseline), so keep it concise — only include what the agent would get wrong without it.

## Phase 1: Ask what to set up

When the invocation names `--local`, `--skills`, or `--hooks`, preselect the matching choice below instead of asking that question; otherwise ask both questions.

Use `ask_user_question` to find out what the user wants:

- "Which instruction files should /init set up?"
  Options: "Project AGENTS.md" | "Personal AGENTS.local.md" | "Both project + personal"
  - Project: "Team-shared instructions checked into git — commands, concise architecture map, conventions, gotchas."
  - Personal: "Your private per-repo overrides (gitignored) — personal sandbox URLs, local test setup, workflow quirks."
- "Also set up skills and hooks?"
  Options: "Skills + hooks" | "Skills only" | "Hooks only" | "Neither, just AGENTS.md"
  - Skills: "On-demand workflows invoked with `/skill-name`."
  - Hooks: "Deterministic shell commands on tool events (e.g., format after edits)."

If `AGENTS.md` already exists, read it first and ask whether to improve it in place as targeted diffs or rewrite it.

## Phase 2: Explore the codebase

Delegate a read-only survey via `subagent` to inspect key files: manifests (`package.json`, `Cargo.toml`, `pyproject.toml`, `go.mod`, etc.), `README.md`, build/CI configs, existing `AGENTS.md` / `CLAUDE.md` chain, `.agents/` / `.mcp.json`, and formatter/linter configs (`prettier`, `biome`, `ruff`, `gofmt`, `rustfmt`).

Capture:
- Non-obvious build, test, lint, and verification commands
- Languages, frameworks, package manager, and concise directory/entry-point layout
- Code style rules that differ from language defaults
- Required env vars, ordering constraints, or gotchas
- Existing `.agents/skills/` and nested `AGENTS.md` files

Note what cannot be determined from code alone — these become Phase 3 questions.

## Phase 3: Fill in the gaps

Use `ask_user_question` only for gaps the code cannot answer:

- **If setting up `AGENTS.md`**: ask about team practices — non-obvious commands, gotchas, branch/PR conventions, env setup, testing quirks. Do not mark any option as recommended.
- **If setting up `AGENTS.local.md`**: ask about personal context — role, familiarity with the codebase, local sandbox URLs or test accounts, and personal workflow notes.
  - For **tone/formatting preferences** (e.g., "be terse", "explain tradeoffs"): recommend DSH **Output Styles** (`concise` or `explanatory` from `toolkit`, or a custom style via `agent_plugins_author(action: "upsert_markdown", kind: "output_styles", ...)`) rather than bloating `AGENTS.local.md`.
  - If the repo uses multiple sibling git worktrees, note that `AGENTS.local.md` is resolved per worktree directory; put cross-worktree user defaults in `~/.dsh/AGENTS.md` or `~/.agents/AGENTS.md` (via `agent_plugins_author(action: "instruction", ...)`) rather than unsupported import directives.

Synthesize a concrete proposal from Phase 2 + Phase 3, **strictly filtered by Phase 1's skills/hooks choice**:
- **Hook**: fast, deterministic per-edit checks (formatting, linting, blocking sensitive files). Downgrade to a skill or note if hooks were not selected.
- **Skill**: on-demand multi-step workflows (deep verify, deploy). Downgrade to a hook or note if skills were not selected.
- **AGENTS.md / AGENTS.local.md note**: durable rules and commands.

Present the proposal and get explicit confirmation before writing files.

## Phase 4: Write AGENTS.md (if selected)

Write a minimal `AGENTS.md` at the repo root (or propose diffs if it already exists). Every line must pass: *"Would omitting this cause the agent to make mistakes?"*

Include:
- **Commands**: copy-pasteable build, test, lint, and typecheck commands (especially non-standard flags or workspace scripts)
- **Architecture**: concise map of key directories, package boundaries, and entry points (not an exhaustive file-by-file dump)
- **Code Style**: only conventions that differ from language defaults
- **Testing & Environment**: required env vars, setup prerequisites, test quirks
- **Gotchas**: non-obvious pitfalls, invariants, or repo etiquette

Exclude generic advice ("write clean code"), obvious manifest defaults, and volatile details that belong in source docs. Start with `# <Project Name>` or `# AGENTS.md`. For monorepos or distinct modules, offer nested `<subdir>/AGENTS.md` files where directory-scoped rules help.

## Phase 5: Write AGENTS.local.md (if selected)

Write a concise `AGENTS.local.md` at the project root and ensure `AGENTS.local.md` is listed in `.gitignore`. Keep it focused on personal local URLs, test data, and private workflow notes. If it already exists, propose targeted additions instead of overwriting.

## Phase 6: Create skills (if "Skills + hooks" or "Skills only")

Review existing `.agents/skills/` first so nothing is overwritten. Create new skills at `.agents/skills/<skill-name>/SKILL.md` (or via `agent_plugins_author(action: "upsert_markdown", kind: "skills", ...)` for user-global `~/.agents/skills/`):

```yaml
---
name: <skill-name>
description: <what the skill does and when to use it>
---
```

Use `disable-model-invocation: true` for side-effecting workflows (`/deploy`, `/release`) and `$ARGUMENTS` for user inputs. Remind the user that project `.agents/skills/` load when `scanProjectLayouts` is enabled in Agent Plugins settings.

## Phase 7: Create hooks (if "Skills + hooks" or "Hooks only")

Write project hooks to `.agents/hooks/hooks.json` (active when `scanProjectLayouts` is enabled), or create user hooks via `agent_plugins_author(action: "hook", subAction: "append", ...)`:

- After edits → `PostToolUse` with lowercase matcher `"write|edit|apply_patch"`
- Before shell commands → `PreToolUse` with lowercase matcher `"bash"`
- Turn completion alerts → `Stop` (no matcher; runs at end of every turn)
- Literal `git commit` gate → use `.git/hooks/pre-commit` (since tool matchers match tool names, not bash command strings)

Validate any new hook command against a synthetic JSON stdin payload (`hook_event_name`, `tool_name`, `tool_input`) before finishing, and report exact paths and events wired.

## Phase 8: Summary and next steps

Summarize all written/updated files and remind the user they can audit or evolve them anytime with `/agents-md-audit` or `/revise-agents-md`. Suggest only relevant follow-ups:
- Browser automation MCP (e.g., Playwright) if frontend UI is present
- Linter/formatter or minimal test entry point if missing
- Creating or updating `README.md` if missing or stale
- Selecting a DSH Output Style (`concise` / `explanatory`) in the Output Styles tab for preferred response tone
