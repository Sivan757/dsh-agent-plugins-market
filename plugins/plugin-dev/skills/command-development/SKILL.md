---
name: command-development
description: This skill should be used when the user asks to "create a slash command", "add a command", "write command frontmatter", "use $ARGUMENTS", "declare named arguments", "use !`cmd` dynamic context", or needs guidance on com.deepseek.harness/commands/*.md for DeepSeek Harness plugins.
---

# Command Development for DeepSeek Harness

Slash commands are user-invoked prompt templates. Plugin commands live in `com.deepseek.harness/commands/*.md` (and require `extensions["com.deepseek.harness"].schemaVersion: "1.0.0"` in `plugin.json`). Project and personal commands live in `.agents/commands/*.md` and `~/.agents/commands/*.md`.

Subdirectory commands flatten `/` to `-` (for example, `git/commit.md` registers as `/git-commit`).

## Command Structure

Write instructions **for the agent**, not messages to the user:

```markdown
---
description: Deploy current branch to a target environment
argument-hint: "[environment] [region]"
arguments: environment region
allowed-tools: bash(git:*), read
---

Check branch status: !`git status --short`

Deploy to `$environment` in region `$region` (raw input: `$ARGUMENTS`).
Read `${PLUGIN_ROOT}/templates/deploy-checklist.md` before executing.
```

## Frontmatter Fields

| Field | Required | Behavior |
| --- | --- | --- |
| `description` | Yes | Shown in the slash-command menu |
| `argument-hint` | No | Input placeholder; quote values starting with `[`, `{`, `*`, `!`, `@`, etc. |
| `arguments` | No | Space/comma-separated string (`arguments: env region`) or YAML list declaring named placeholders (`$env`, `$region`) |
| `provider` + `model` | No | Exact pair routes execution; `inherit` or omitted follows the active session |
| `allowed-tools` | No | Passed through to sessions that enforce it; use lowercase DSH tool names (`read`, `write`, `edit`, `apply_patch`, `bash`, `glob`, `grep`) and reinforce limits in the body |
| `disabled` | No | `true` suppresses registration without deleting the file |

## Arguments & Dynamic Context

- **Argument splitting**: Invocation text splits on whitespace, keeping `"quoted phrases"` as one token.
- **Placeholders**:
  - `$ARGUMENTS` expands to the full invocation text.
  - `$1`–`$9` expand to positional words.
  - Declared `arguments:` names (`$env`, `$region`) bind positionally; missing named arguments expand to empty string and trigger a missing-argument notice.
  - If the body contains no placeholders at all, DSH appends `\n\nUser input: <text>` automatically.
- **Dynamic context (`` !`cmd` ``)**: Inline `` !`command` `` or multi-line ` ```! ` blocks execute in the session directory before the prompt reaches the model and splice stdout in place. If a command fails, times out, or cancels, the entire command invocation aborts with the error output.

## Portable Plugin Patterns

- **Plugin resources**: Always prefix bundled files and scripts with `${PLUGIN_ROOT}` and persistent state with `${PLUGIN_DATA}` (never hardcoded `/scripts/...` paths):

```markdown
---
description: Run plugin analyzer and format report
argument-hint: "[target-path]"
allowed-tools: bash(node:*), read
---

Validate input: `echo "$1" | grep -E "^(dev|staging|prod)$" || echo "INVALID"`
Run `node ${PLUGIN_ROOT}/scripts/analyze.js "$1"` and read `${PLUGIN_ROOT}/templates/review.md`.
```

- **Delegating to agents**: Tell the agent to call `subagent_role` for named role cards (or `subagent` for ad-hoc parallel work).
- **Coordinating with hooks & skills**: Load domain skills via `skill` or prepare files that `PreToolUse` / `PostToolUse` hooks validate.

## Additional Resources

- `references/frontmatter-reference.md` — Complete command frontmatter specification.
- `references/plugin-features-reference.md` — `${PLUGIN_ROOT}`, dynamic context, and multi-component command workflows.
- `examples/simple-commands.md` & `examples/plugin-commands.md` — Ready-to-adapt command examples.
