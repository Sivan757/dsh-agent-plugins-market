---
description: "Inspect branch diff against base branch, draft a structured PR, and create/update via gh after confirmation"
argument-hint: "[base-branch]"
---

# Create or Update Pull Request

Inspect all commits and diffs on the current branch relative to the base branch, draft a structured PR title/summary/verification checklist, and run `gh pr create` / `gh pr edit` only after explicit user confirmation.

**Target base branch (optional):** "$ARGUMENTS"

## Workflow

1. **Inspect branch state**
   - Run `git status --short` and `git branch --show-current`. Warn if there are uncommitted changes or if currently on `main`/`master`.
   - Determine base branch (use `$ARGUMENTS` if provided, otherwise default repo branch via `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` or `main`).
   - Inspect the full branch range:
     ```bash
     git log --oneline <base>..HEAD
     git diff <base>...HEAD --stat
     ```
   - Check whether a PR already exists for this branch (`gh pr view --json number,title,url` — handle absence cleanly).

2. **Draft PR title & body**
   - Title: crisp Conventional-style or concise summary (< 72 chars).
   - Body:
     - **Summary**: 2-4 bullets grounded strictly in observed commits/diffs.
     - **Verification**: checklist citing only checks/tests actually run and observed passing (mark unrun checks explicitly).
     - **Notes / Risks**: breaking changes, migrations, or follow-ups if any.

3. **Confirm before pushing or calling `gh`**
   - Show the drafted title, body, target base branch, and whether a `git push -u origin <branch>` is needed.
   - Ask for explicit confirmation before pushing or creating/updating the PR via `gh pr create` / `gh pr edit`.
