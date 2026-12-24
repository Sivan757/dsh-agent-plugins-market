# MCP Authentication & Credentials in DeepSeek Harness 0.3

Never store raw API keys, bearer tokens, or passwords in `mcp.json` or `plugin.json`.

## 1. OAuth 2.1 (`streamable-http`)

Remote `streamable-http` servers that respond `401` with an OAuth challenge activate the host OAuth 2.1 flow automatically (unless a static `Authorization` header is configured or `auth.enabled` is `false`).

Declare OAuth defaults in `plugin.json`:

```json
{
  "extensions": {
    "com.deepseek.harness": {
      "schemaVersion": "1.0.0",
      "mcpServers": {
        "remote-api": {
          "auth": {
            "enabled": true,
            "scope": "read:projects write:tasks"
          }
        }
      }
    }
  }
}
```

**Lifecycle:**
1. Server responds `401` -> DSH transitions state to authorization needed.
2. User authorizes in the MCP panel or via **Reauthorize**.
3. DSH stores tokens in host credential storage and refreshes them automatically.

## 2. Host Credential References (`${credential:REF}`)

For API keys, bearer tokens, and `stdio` database secrets:
- Configure `${credential:REF}` in **Host Connectors** (`Plugins / Connectors`) or in the **MCP panel override** (via UI or `agent_plugins_author` `mcp` `save_override`).
- Host credential writes are **write-only** — secret values are never written back into `mcp.json`, plugin state, or override JSON.
- Missing credential references fail startup cleanly with `needs-credentials` rather than passing empty strings.

Example override `headers` / `env` using `${credential:REF}`:

```json
{
  "headers": {
    "Authorization": "Bearer ${credential:API_TOKEN}"
  }
}
```

## 3. Portable `mcp.json` Placeholder Boundary

Per Agent Plugins v1 (§9.2), portable `mcp.json` expands **only** `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`. Any other `${NAME}` in `mcp.json` is kept literal (not resolved as a credential) and routed via `@deepseek-ai/dsh-mcp-client` instead of host `dsh-mcp-manager`. Document required credentials in `README.md` and direct users to enter them in the MCP **Credential configuration** panel.

## 4. Troubleshooting Auth Failures

- **`needs-credentials`**: Open the server's **Credential configuration** fold in the MCP tab and save the missing secret before clicking **Retry**.
- **OAuth loop / `401`**: Click **Reauthorize** in the server detail modal to drop the stale grant and re-run OAuth consent.
- **Diagnostics**: Use **Copy diagnostics** in the MCP detail modal or `agent_plugins_author` (`mcp` action) to inspect status without exposing secret values.
