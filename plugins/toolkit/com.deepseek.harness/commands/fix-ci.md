---
description: "Diagnose a failing GitHub Actions CI run with gh, fix locally, verify, and ask before pushing"
argument-hint: "[run-id-or-pr]"
---

# Fix Failing CI

Inspect a failing GitHub Actions workflow run using `gh`, diagnose the root cause, implement and verify the fix locally, and ask before committing or pushing.

**Run ID or PR (optional):** "$ARGUMENTS"

## Workflow

1. **Locate the failing CI run**
   - If `$ARGUMENTS` gives a run ID, inspect it directly; otherwise inspect the current branch/PR checks (`gh pr checks` or `gh run list --branch "$(git branch --show-current)" --limit 5`).
   - Pull only the failed step logs first:
     ```bash
     gh run view <run-id> --log-failed
     ```

2. **Diagnose root cause**
   - Read the failing command, file paths, line numbers, and error output.
   - Inspect the relevant local source files, tests, and `.github/workflows/` config (read-only) to confirm whether the failure is a code/type/test/lint bug, environment/dependency mismatch, or workflow issue.

3. **Fix & verify locally**
   - Apply the minimal fix needed to resolve the root cause.
   - Re-run the exact failing CI command (and any related build/lint/test gate) locally and confirm it passes.

4. **Report & ask before pushing**
   - Summarize the failing run/job, root cause, files changed, and exact local verification output.
   - Ask for confirmation before committing (`git commit`) or pushing (`git push`) to re-trigger CI.
