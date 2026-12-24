# MCP Server Types in DeepSeek Harness 0.3

DSH 0.3 supports two MCP transports in portable `mcp.json`: **`stdio`** and **`streamable-http`**.

## Transport Support Matrix

| Transport | Status in DSH 0.3 | Notes |
| --- | --- | --- |
| `stdio` | Supported | Local subprocess over stdin/stdout; bare commands (`npx`, `node`) resolve through login shell `PATH` on macOS |
| `streamable-http` | Supported | Remote MCP over Streamable HTTP with optional OAuth 2.1 or `${credential:REF}` headers |
| `sse` | **Rejected (fails closed)** | Fails with `unsupported-transport` diagnostic; migrate to `streamable-http` |
| `ws` | **Rejected (schema error)** | Not part of Agent Plugins v1 `mcp.schema.json` |

## 1. `stdio` (Local Subprocess)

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
    }
  }
}
```

**Rules:**
- `command`: executable token (flags belong in `args`).
- `cwd`: must be `./...`, `${PLUGIN_ROOT}...`, or `${PLUGIN_DATA}...` inside the plugin root or data directory.
- `env`: never overwrite `PLUGIN_ROOT` or `PLUGIN_DATA`; spawned processes also receive `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA`.
- Keep stdout strictly for JSON-RPC messages; write server logs to stderr.

## 2. `streamable-http` (Remote Endpoint)

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "remote-api": {
      "type": "streamable-http",
      "url": "https://api.example.com/mcp",
      "headers": {
        "X-API-Version": "2024-01-01"
      }
    }
  }
}
```

**Rules:**
- Always use `https://` in distributable plugins.
- Portable `mcp.json` keeps `${VAR}` literal (only `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` expand). Put secret references (`${credential:REF}`) in MCP panel overrides, Host Connectors, or `com.deepseek.harness` configuration.
- Per-server `auth`, `enabledTools`, `disabledTools`, `startupTimeoutMs`, and `toolCallTimeoutMs` belong in `plugin.json` -> `extensions["com.deepseek.harness"].mcpServers`.

## Standalone User MCP Servers

Personal servers that do not belong to a plugin belong in **Host Settings (`Plugins / Connectors`)** (or local `~/.agents/mcp.json`), where they mount as `mcp__<server>__<tool>` without a plugin prefix.
