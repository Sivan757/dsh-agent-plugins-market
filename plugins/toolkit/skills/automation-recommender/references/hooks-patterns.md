# Hooks Recommendations (DSH 0.3)

Hooks run deterministic shell commands on DeepSeek Harness lifecycle events.

## Supported DSH Hook Events & Lowercase Matchers

DSH supports **10 hook events** (note: Claude's `Notification` event does not exist; use `Stop` or `PreToolUse` instead):

| Event | Matcher | Fires When |
|-------|---------|------------|
| `SessionStart` | — | Session starts |
| `UserPromptSubmit` | — | Before a user prompt is submitted (can refuse prompt) |
| `PreToolUse` | Tool-name regex (`bash`, `write\|edit\|apply_patch`, `.*`) | Before a tool runs (can deny or ask) |
| `PostToolUse` | Tool-name regex (`write\|edit\|apply_patch`, `bash`) | After a tool succeeds |
| `PostToolUseFailure` | Tool-name regex | After a tool fails |
| `Stop` | — | Agent finishes a turn and waits for input |
| `SubagentStart` | Agent/subagent pattern | Before a subagent starts |
| `SubagentStop` | Agent/subagent pattern | When a subagent stops |
| `PreCompact` | — | Before context compaction runs |
| `SessionEnd` | — | Session ends |

Always use **lowercase DSH tool names** in matchers: `write|edit|apply_patch`, `bash`, `read`, `glob`, `grep`.

## Auto-Formatting & Type-Checking Hooks

| Detection Signal | Event & Matcher | Recommended Action |
|------------------|-----------------|--------------------|
| `.prettierrc*`, `prettier.config.*` | `PostToolUse` (`write\|edit\|apply_patch`) | Format changed JS/TS/CSS/JSON file |
| `eslint.config.*`, `.eslintrc*` | `PostToolUse` (`write\|edit\|apply_patch`) | Auto-fix lint issues on changed file |
| `ruff.toml`, `pyproject.toml` (`[tool.ruff]` / `black`) | `PostToolUse` (`write\|edit\|apply_patch`) | Run `ruff check --fix` / `ruff format` |
| `go.mod` | `PostToolUse` (`write\|edit\|apply_patch`) | Run `gofmt -w` on `.go` files |
| `Cargo.toml` | `PostToolUse` (`write\|edit\|apply_patch`) | Run `rustfmt` on `.rs` files |
| `tsconfig.json` | `PostToolUse` (`write\|edit\|apply_patch`) | Run targeted `tsc --noEmit` check |

## Protection & Safety Hooks

- **First-party option**: Recommend installing the **`safety-guard`** suite (`agent_plugins_manage`) for built-in `PreToolUse` guards against destructive `bash` commands and hardcoded secrets in `write|edit|apply_patch`.
- **Custom project guards**:
  - `.env*`, `credentials.json`, `secrets.yaml` → `PreToolUse` (`write|edit|apply_patch`) blocking edits to secret files.
  - Lock files (`pnpm-lock.yaml`, `package-lock.json`, `Cargo.lock`, `poetry.lock`) → `PreToolUse` (`write|edit|apply_patch`) reminding to use the package manager instead of hand-editing.

## Test Runner & Turn-Completion Hooks

- **Targeted tests** (`jest`, `vitest`, `pytest`): `PostToolUse` (`write|edit\|apply_patch`) running only fast unit tests matching the modified file.
- **Idle / completion alerts**: `Stop` hook playing a sound or sending a desktop notification when a long turn finishes.

## Example Configuration (`hooks.json`)

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "write|edit|apply_patch",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR}/.agents/hooks/scripts/format-on-edit.mjs\"",
            "timeout": 10
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "osascript -e 'display notification \"Turn complete\" with title \"DeepSeek Harness\"'"
          }
        ]
      }
    ]
  }
}
```

## Placement & Authoring

- **User-global hooks**: `~/.agents/hooks/hooks.json` (or `hooks.json`). Create and dry-run safely with `agent_plugins_author(action: "hook", subAction: "append" | "dry_run", ...)`.
- **Project hooks**: `.agents/hooks/hooks.json` (loaded only when `scanProjectLayouts` is enabled in Agent Plugins settings).
- **Plugin hooks**: `com.deepseek.harness/hooks/hooks.json` inside a plugin suite (uses `${PLUGIN_ROOT}` / `${PLUGIN_DATA}`).
