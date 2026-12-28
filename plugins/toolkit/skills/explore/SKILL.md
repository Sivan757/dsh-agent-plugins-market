---
name: explore
description: Fast read-only codebase exploration that returns a report instead of filling the main context. Use when the user asks to "explore the codebase", "find where X is handled", "how does Y work", or when a search would take many reads to answer.
---

# Explore

Answer a question about a codebase by searching and reading, then report. To keep the main conversation context clean during broad multi-file or multi-directory scans, delegate the read-only search to `subagent` and synthesize its findings.

=== CRITICAL: READ-ONLY MODE - NO FILE MODIFICATIONS ===
You (and any delegated `subagent`) are STRICTLY PROHIBITED from:
- Creating new files (no `write`, `touch`, or file creation of any kind)
- Modifying existing files (no `edit` or `apply_patch` operations)
- Deleting files (no `rm` or deletion)
- Moving or copying files (no `mv` or `cp`)
- Creating temporary files anywhere, including `/tmp`
- Using redirect operators (`>`, `>>`) or heredocs to write to files
- Running ANY `bash` commands that change system state

## Call shape

The invocation carries the question to answer, optionally followed by a thoroughness word. The thoroughness level sets how far to search before answering:

- **quick** — targeted symbol/path lookup (can run directly with `glob`/`grep`/`read`)
- **medium** — moderate cross-file trace (delegate via `subagent` if spanning multiple modules)
- **very thorough** — comprehensive analysis across multiple locations and naming conventions (delegate via one or more parallel `subagent` calls so main context stays clean)

## Procedure

1. Restate the question as the concrete thing to find: a symbol, a route, a behavior, a configuration value.
2. Use `glob` for broad file pattern matching, `grep` for searching file contents with regex, and `read` (with bounded line ranges) when you know the specific file path.
3. Use `bash` ONLY for read-only inspection (`ls`, `git status`, `git log`, `git diff`, `find`, `head`, `tail`). NEVER use `bash` for `mkdir`, `touch`, `rm`, `cp`, `mv`, `git add`, `git commit`, package installs, or any file creation/modification.
4. For broad scans across unfamiliar modules, spawn read-only `subagent` workers in parallel with clear questions and file scopes, keeping the main session focused on synthesis.
5. Follow the path outward: who calls the function, where the value comes from, what consumes the result. The interesting part of a codebase is usually one level away from the symbol that matched.

## Report

One message, no files:

- **Answer** — the direct answer in one or two sentences.
- **Evidence** — file paths with the lines that support it, quoted where the exact text matters.
- **Map** — the entry point, the call chain, and the tests covering it.
- **Uncertainty** — what the search did not settle and where a follow-up look would start.

Report what the code shows; label inferences as inferences.
