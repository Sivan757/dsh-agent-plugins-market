# Using MCP Tools in DeepSeek Harness 0.3

## Tool Naming Convention

- **Plugin MCP tools**: `mcp__plugin_<plugin-name>_<server-name>__<tool-name>`
- **Host Connector / `~/.agents/mcp.json` tools**: `mcp__<server-name>__<tool-name>`

Inspect live server state, discovered tools, and diagnostics in the **MCP** tab (or via `agent_plugins_author` with `action: "mcp"`).

## On-Demand Tool Loading (`load_tools`)

Global plugin MCP servers register in DSH with `toolLoading: 'on-demand'` by default:
- At session start, only the lightweight `load_tools` discovery entry enters model context.
- When a task needs the server, the model loads its tool schemas via `load_tools` and calls `mcp__plugin_<plugin>_<server>__<tool>`.
- Users who prefer upfront schema registration can switch a server to `eager` in the MCP panel.

## Filtering Tools (`enabledTools` / `disabledTools`)

Set per-server allow/deny lists in `plugin.json` -> `extensions["com.deepseek.harness"].mcpServers`:

```json
{
  "extensions": {
    "com.deepseek.harness": {
      "schemaVersion": "1.0.0",
      "mcpServers": {
        "database": {
          "enabledTools": ["query", "list_tables"],
          "disabledTools": ["drop_table"],
          "startupTimeoutMs": 30000,
          "toolCallTimeoutMs": 45000
        }
      }
    }
  }
}
```

- Users may tighten `disabledTools` via MCP panel overrides, never widen past the plugin's `enabledTools` allow-list.
- Note that session-scoped overrides mounted through `@deepseek-ai/dsh-mcp-client` enforce tool filters via `ctx.tools.guard`.

## Using MCP Tools in Commands & Agents

Guide the agent explicitly when a command or agent role depends on an MCP server:

```markdown
---
description: Query project metrics from the analytics MCP server
argument-hint: "[service-name]"
---

1. If the `analytics` MCP tools are not yet loaded, call `load_tools` for `analytics`.
2. Call `mcp__plugin_devops_analytics__query_metrics` for `$1`.
3. Summarize error rate, p95 latency, and recent anomalies.
```

- Avoid wildcards in `allowed-tools` unless the workflow genuinely requires all server tools.
- Never hardcode secrets or raw tokens in command/agent instructions; rely on host OAuth or `${credential:REF}` credentials configured in the MCP panel.
