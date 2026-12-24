---
name: hook-development
description: This skill should be used when the user asks to "create a hook", "write hooks.json", "add a PreToolUse/PostToolUse/PostToolUseFailure/Stop hook", "validate tool use", "block dangerous bash commands", or needs guidance on DeepSeek Harness command hooks, matchers, and JSON outputs.
---

# Hook Development for DeepSeek Harness Plugins

DSH executes **command hooks** (`type: "command"`) on 10 lifecycle events. Hooks live in `com.deepseek.harness/hooks/hooks.json` inside a plugin (with `extensions["com.deepseek.harness"].schemaVersion: "1.0.0"`), or in `.agents/hooks/hooks.json` / `~/.agents/hooks.json` for project/user hooks.

## Supported Events (10) & Host Limits

| Event | Matcher | Applied Behavior | Host Limits |
| --- | --- | --- | --- |
| `SessionStart` | Optional | Plain stdout & `additionalContext` injected; `continue: false` halts | No `CLAUDE_ENV_FILE`, `initialUserMessage`, or `reloadSkills` |
| `UserPromptSubmit` | Omitted | `block`/`deny` rejects prompt; stdout & `additionalContext` injected (30s default timeout) | User does not see block reason (logged only) |
| `PreToolUse` | Required | `allow`, `deny`, `ask` (approval UI), `additionalContext`, `continue: false`, exit 2 blocks with stderr | `updatedInput` and `defer` have no host seam |
| `PostToolUse` | Required | Runs on tool success; `block` feeds reason back; `additionalContext` queued | `updatedToolOutput` ignored; `tool_response` flattened to text |
| `PostToolUseFailure` | Required | Runs when tool body ran and failed (`isError`); `additionalContext`/`block` fed back | Skipped on `ABORTED`, `UNKNOWN_TOOL`, `INVALID_ARGS` |
| `Stop` | Omitted | `block`/`additionalContext` continues turn (cap: 8 continuations); `continue: false` halts | `last_assistant_message` not in payload |
| `SubagentStart` | Optional | `additionalContext` injected into local child; `continue: false` cancels | Remote children unsupported; `agent_type` is `general-purpose` |
| `SubagentStop` | Optional | Observe-only (outcome logged) | Cannot block or keep child alive |
| `PreCompact` | Optional | Runs before compaction (`trigger`: `manual` or `auto`) | Cannot veto compaction |
| `SessionEnd` | Optional | Cleanup on disposal (1.5s default, 60s max) | Output discarded; `reason` is `other` |

**Rejected by DSH (fail closed with diagnostic):** `Notification`, `PermissionRequest`, `type: "prompt"`, `async: true`, `asyncRewake: true`.

## Configuration Shape & Lowercase Tool Matchers

DSH accepts both `{ "hooks": { ... } }` (standard for `com.deepseek.harness/hooks/hooks.json`) and a bare event map. Use **lowercase DSH tool names** in matchers (`bash`, `write`, `edit`, `apply_patch`, `read`, `glob`, `grep`, or `mcp__<server>__<tool>`):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "write|edit|apply_patch",
        "hooks": [
          {
            "type": "command",
            "command": "bash ${PLUGIN_ROOT}/hooks/validate-write.sh",
            "timeout": 15
          }
        ]
      }
    ],
    "PostToolUseFailure": [
      {
        "matcher": "bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ${PLUGIN_ROOT}/hooks/diagnose-failure.sh"
          }
        ]
      }
    ]
  }
}
```

## Stdin, Stdout, Exit Codes & Environment

- **Stdin JSON**: Includes `session_id`, `cwd`, `hook_event_name`, plus event fields (`tool_name`, `tool_input`, `tool_use_id`, and `tool_response` on `PostToolUse` or `error` on `PostToolUseFailure`).
- **Exit codes & streams**:
  - `exit 0` with JSON on stdout: `{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny|ask|allow", "permissionDecisionReason": "..." } }` or `{ "decision": "block", "reason": "..." }` (for `Stop`/`PostToolUse`) or `{ "continue": false, "stopReason": "..." }`. Keep diagnostics on stderr (`>&2`) so stdout remains pure JSON.
  - `exit 2`: Blocks/feeds back using **stderr** as the reason.
  - Other non-zero exit codes: Logged as non-blocking hook error.
- **Environment variables**: `hooks.json` expands `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`. Spawned hook processes receive **`CLAUDE_PLUGIN_ROOT`**, **`CLAUDE_PLUGIN_DATA`**, and **`CLAUDE_PROJECT_DIR`**.

## Validation & Testing

```bash
bash ${PLUGIN_ROOT}/skills/hook-development/scripts/validate-hook-schema.sh com.deepseek.harness/hooks/hooks.json
bash ${PLUGIN_ROOT}/skills/hook-development/scripts/hook-linter.sh path/to/hook.sh
bash ${PLUGIN_ROOT}/skills/hook-development/scripts/test-hook.sh --create-sample PreToolUse > /tmp/sample.json
bash ${PLUGIN_ROOT}/skills/hook-development/scripts/test-hook.sh -v path/to/hook.sh /tmp/sample.json
```

See `references/patterns.md`, `references/advanced.md`, and `examples/` (`validate-bash.sh`, `validate-write.sh`, `load-context.sh`).
