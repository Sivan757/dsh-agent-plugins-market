---
description: "Strictly read-only code review of current changes using the canonical code-reviewer agent"
argument-hint: "[focus-or-files]"
---

# Code Review

Review the current changes using the canonical `code-reviewer` agent role. **This command is strictly read-only**: it reports high-confidence findings without modifying code. (To refactor or apply cleanups after reviewing, run `/simplify`.)

**Review focus (optional):** "$ARGUMENTS"

## Review Workflow

1. **Determine review scope**
   - Check `git status --short` and `git diff --name-only` (plus `git diff --cached --name-only` if staged) to identify changed files
   - If the user passed a focus or file list in `$ARGUMENTS`, scope the review accordingly
   - In a pull-request context, inspect the PR diff too: `gh pr diff`
   - If there are no changes to review, say so and stop

2. **Delegate to `code-reviewer` via `subagent_role`**

   Invoke the single canonical `code-reviewer` agent using `subagent_role`:

   ```
   subagent_role(agent: "code-reviewer", prompt: "Review these changes strictly read-only (never modify files). Focus: <$ARGUMENTS or default diff>. Changed files: <list>. Diff:\n<diff or instructions to inspect git diff>", run_in_background: false)
   ```

   Do NOT spawn `code-simplifier` or make edits inside `/code-reviewer`. If refactoring is warranted after reviewing, direct the user to run `/simplify`.

3. **Present the Code Review Summary**

   Filter out pre-existing untouched issues, linter/typechecker noise, and low-confidence nitpicks, then present:

   ```markdown
   # Code Review Summary

   ## Critical Issues (X found)
   - Issue description [file:line] (confidence: N)

   ## Important Issues (X found)
   - Issue description [file:line] (confidence: N)

   ## Strengths
   - What is well done in these changes

   ## Recommended Next Step
   1. Fix critical issues first
   2. Address important issues
   3. Run `/simplify` if cleanup/refactoring is needed, then re-run `/code-reviewer`
   ```

## Usage Examples

- `/code-reviewer` — Review all current uncommitted changes
- `/code-reviewer src/auth/` — Focus review on a specific directory or concern
