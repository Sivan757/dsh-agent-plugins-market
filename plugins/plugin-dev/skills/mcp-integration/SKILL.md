---
name: mcp-integration
description: This skill should be used when the user asks to "add an MCP server", "write mcp.json", "configure streamable-http or stdio MCP", "set up on-demand load_tools", "configure ${credential:REF}", "add MCP policy in com.deepseek.harness", or needs guidance on MCP integration for DeepSeek Harness plugins.
---

# MCP Integration for DeepSeek Harness Plugins

Bundle external tool servers in a plugin's root `mcp.json`, while keeping DSH-specific client policy (OAuth, tool allow/deny lists, timeouts) in `plugin.json` -> `extensions["com.deepseek.harness"].mcpServers`.

For personal standalone MCP servers unrelated to a distributable plugin, use `~/.agents/mcp.json`, maintained from the Agent Plugins MCP panel (or `agent_plugins_author` `mcp` `add_direct`).

## Portable `mcp.json` Contract

Agent Plugins v1 enforces a closed schema on `mcp.json`:
- Required top-level keys: `$schema` (matching `plugin.json`'s `1.0.0` or `1.1.0` release) and `mcpServers`.
- Every server requires `"type"`. DSH 0.3 supports **`stdio`** and **`streamable-http`** only.
- **Fail-closed transports**: Legacy `sse` fails closed with `unsupported-transport`, and `ws` is rejected by schema validation. Always use `streamable-http` for remote MCP servers.
- Invalid per-server entries are skipped with a diagnostic while valid servers keep loading; an invalid `$schema` disables `mcp.json` for the plugin.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "local-db": {
      "type": "stdio",
      "command": "node",
      "args": ["${PLUGIN_ROOT}/servers/db-server.js"],
      "cwd": "${PLUGIN_DATA}",
      "env": {
        "LOG_LEVEL": "info"
      }
    },
    "remote-api": {
      "type": "streamable-http",
      "url": "https://api.example.com/mcp"
    }
  }
}
```

## Per-Server Policy (`extensions["com.deepseek.harness"].mcpServers`)

Portable `mcp.json` rejects client policy fields and keeps `${VAR}` placeholders literal (only `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` expand there). Put OAuth, tool filters, and timeouts in `plugin.json`:

```json
{
  "extensions": {
    "com.deepseek.harness": {
      "schemaVersion": "1.0.0",
      "mcpServers": {
        "remote-api": {
          "auth": { "enabled": true, "scope": "read:data" },
          "enabledTools": ["search", "fetch"],
          "disabledTools": ["delete_item"],
          "startupTimeoutMs": 30000,
          "toolCallTimeoutMs": 45000
        }
      }
    }
  }
}
```

## Credentials, Secrets & OAuth

- **Never hardcode secrets** in `mcp.json`, `env`, or `headers`.
- Use **`${credential:REF}`** placeholders in MCP panel overrides or namespace-owned settings so DSH resolves write-only host credentials at mount time (missing credentials fail startup with `needs-credentials`).
- Remote `streamable-http` servers without a static `Authorization` header trigger the host OAuth 2.1 flow automatically on first `401` when `auth.enabled` is true (default).
- For `stdio` servers on desktop macOS apps where `PATH` may be minimal, DSH resolves bare commands (such as `npx`) through the user's login shell `PATH`.

## Tool Loading (`on-demand` vs `eager`) & Naming

- **On-demand `load_tools` (default)**: Global plugin MCP servers register with `toolLoading: 'on-demand'`, exposing only the `load_tools` discovery entry until needed to keep session context lean. Users can switch a server to `eager` in the MCP panel.
- **Tool naming**:
  - Plugin MCP tools: `mcp__plugin_<plugin-name>_<server-name>__<tool-name>`
  - Host Connector / `~/.agents/mcp.json` tools: `mcp__<server-name>__<tool-name>`
- **Troubleshooting & management**: Use `agent_plugins_author` (`mcp` action) to inspect status, probe connections, or manage overrides; use the detail dialog's **Retry**, **Reauthorize**, or **Copy diagnostics**.

## Additional Resources

- `references/server-types.md` — Detailed `stdio` and `streamable-http` configuration and failure modes.
- `references/authentication.md` — OAuth 2.1, `${credential:REF}`, and header auth patterns.
- `references/tool-usage.md` — `on-demand` `load_tools`, `enabledTools`/`disabledTools`, and command integration.
- `examples/stdio-server.json`, `examples/http-server.json` — Valid DSH 0.3 configuration examples.
