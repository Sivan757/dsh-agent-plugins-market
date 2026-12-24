---
name: plan-task
description: Create a structured, verified execution plan before making changes. Use when the user asks to "plan this task", "design the approach", "write an implementation plan", or before non-trivial multi-file edits.
---

# Plan Task

Produce a concise, actionable execution plan before modifying any code. **Do not edit project files during planning.**

## Step 1: Clarify Ambiguities

Review the request for missing scope, constraints, acceptance criteria, or mutually exclusive tradeoffs.
- If anything material is ambiguous, call `ask_user_question` with concrete choices before diving deep.
- If the request is already clear, skip straight to Step 2.

## Step 2: Inspect Read-Only

Survey the relevant files, entry points, reusable helpers, and tests without editing anything:
- Use `glob`, `grep`, and bounded `read` calls for focused areas.
- For broad multi-module discovery, delegate read-only inspection via `subagent` so the main context stays clean.
- Verify exact symbol names, existing utilities, and verification commands (`package.json`, `Makefile`, CI workflows, `AGENTS.md`).

## Step 3: Write the Execution Plan

Output a numbered plan covering:

1. **Goal & Scope**: One-sentence summary of what will change and what is explicitly out of scope.
2. **Ordered Steps**: Numbered steps naming exact **target files** and **concrete changes** (reusing existing project seams rather than duplicating logic).
3. **Verification Commands**: Exact build, typecheck, lint, test, or runtime checks to run after implementation.
4. **Risks & Rollback**: Key edge cases, dependencies, or assumptions to watch.

## Step 4: Confirm Before Editing

Ask the user to confirm the plan (or adjust any step) before starting implementation.
