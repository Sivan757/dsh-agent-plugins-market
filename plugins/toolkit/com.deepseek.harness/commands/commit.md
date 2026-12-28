---
description: "Inspect changes, run a quick sanity check, and create a Conventional Commit after confirmation"
argument-hint: "[optional-scope-or-message-hint]"
---

# Commit Changes

Review current git changes, verify they are clean, draft a Conventional Commit message, and commit only after explicit user confirmation. **Never push without asking.**

**Hint (optional):** "$ARGUMENTS"

## Workflow

1. **Inspect repository state**
   - Run `git status --short`, `git diff --stat`, `git diff --cached --stat`, and `git log -n 10 --oneline` (to match repo commit style).
   - Read the actual staged/unstaged diff (`git diff` / `git diff --cached`) to understand intent and verify no secrets, debug leftovers, or unintended files are included.
   - If there are no changes to commit, inform the user and stop.

2. **Run a cheap verification check (if applicable)**
   - If `package.json` or repo `AGENTS.md` defines a fast check (e.g., typecheck, lint, or targeted test on touched files), run the lightest relevant check before committing. Do not invent slow full-repo suites unless requested.

3. **Draft the Conventional Commit message**
   - Format: `<type>(<optional-scope>): <imperative summary>` (e.g., `feat(toolkit):`, `fix(insight):`, `refactor(ui):`, `docs:`, `chore:`).
   - Add a concise body only if the "why" or breaking-change note needs explanation.
   - List exact files to be staged and committed.

4. **Confirm and commit**
   - Present the proposed files to stage, check result, and exact commit message, and ask the user to confirm before running `git add` / `git commit`.
   - Never run `git push`, `git tag`, or `--amend` unless the user explicitly asks.
