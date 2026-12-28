# Agent Role (Subagent) Recommendations (DSH 0.3)

Agent role cards live under a plugin's `com.deepseek.harness/agents/*.md`, user `~/.agents/agents/*.md` (authored with `agent_plugins_author`), or project `.agents/agents/*.md` (when `scanProjectLayouts` is enabled). Invoke them via `subagent_role(agent: "<name>", prompt: "...", run_in_background: ...)`, or run ad-hoc parallel tasks with `subagent`.

> **Important (`tools` / `disallowedTools` note):** In DSH, `tools` and `disallowedTools` frontmatter keys are preserved in the file for cross-tool portability, **but they are NOT enforced at runtime**. Enforce read-only behavior through explicit role instructions, host approval presets, and `extension_preset` scoping rather than relying on `tools:` filtering.

## Recommended Agent Roles

| Codebase Signal | Role Name | Purpose | Suggested `extension_preset` |
|---|---|---|---|
| Active code changes | `code-reviewer` *(in `toolkit`)* | Read-only diff review against `AGENTS.md` | Inherit or minimal |
| Auth, payments, PII, secrets | `security-reviewer` *(in `engineering`)* | OWASP, auth boundary, and secret-exposure audit | `none` or read-only |
| Low test coverage | `test-writer` | Generate unit/integration tests matching repo conventions | Default workspace preset |
| REST / GraphQL APIs | `api-documenter` | Generate OpenAPI specs and endpoint docs | `none` |
| DB-heavy / hot paths | `performance-analyzer` | Detect N+1 queries, allocations, and lock contention | `none` |
| React/Vue/Angular UI | `ui-reviewer` | Accessibility, layout, and responsive UX review | Playwright preset |

## Frontmatter & Routing Reference

```yaml
---
name: security-reviewer
description: Audit changes for auth, injection, and secret-handling issues.
model: inherit
reasoning_effort: high
extension_preset: none
---
You are a read-only security reviewer. Report concrete file:line evidence; never modify files.
```

- **Model routing**: Omit `model` or set `model: inherit` to follow the parent session. To pin a specific route, set **both** `provider` and `model` to valid DSH IDs (bare strings or Claude aliases like `sonnet` are ignored with a diagnostic).
- **`reasoning_effort`**: `low` (fast checks), `medium` (balanced default), or `high` (deep architecture/security reviews).
- **`extension_preset`**: Binds the child to a specific workspace/user preset ID or unique name (or `none` for zero managed plugins) instead of inheriting heavy MCP servers from the main session. Fails closed if the named preset is missing or ambiguous.
