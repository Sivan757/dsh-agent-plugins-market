# Plugin Manifest Reference (Agent Plugins v1 + `com.deepseek.harness`)

Complete reference for root `plugin.json` in DeepSeek Harness 0.3.

## File Location & Schema

- **Required path**: `plugin.json` at the plugin root.
- **Closed schema** (`additionalProperties: false`): Unknown top-level keys (such as `commands`, `agents`, `hooks`, `mcpServers`, `lspServers`) are diagnosed and ignored for `agent-plugin-v1` suites.

## Required Fields

| Field | Type | Constraints |
| --- | --- | --- |
| `$schema` | string | `"https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"` or `"https://agent-plugins.org/schemas/1.1.0/plugin.schema.json"` |
| `name` | string | 1–64 chars, `` `^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$` `` |

## Optional Metadata Fields

| Field | Type | Notes |
| --- | --- | --- |
| `version` | string | SemVer recommended (`MAJOR.MINOR.PATCH`) |
| `description` | string | Concise summary of what the plugin does |
| `author` | `{name?, email?, url?}` | Closed object (strings are not valid in Agent Plugins v1) |
| `homepage` | string | Documentation or landing page URL |
| `repository` | string | Source repository URL string |
| `license` | string | SPDX identifier (for example `"Apache-2.0"` or `"MIT"`) |
| `keywords` | string[] | Search and categorization tags |
| `extensions` | object | Client extension namespaces keyed by reverse-domain ID |

## Client Extension Namespace (`extensions["com.deepseek.harness"]`)

Declaring `"schemaVersion": "1.0.0"` under `extensions["com.deepseek.harness"]` opens both DSH extension seats:
1. **Extension directory (`com.deepseek.harness/`)**: `commands/*.md`, `agents/*.md`, `hooks/hooks.json`, `lsp.json`, and `output-styles/*.md`.
2. **Per-server MCP client policy (`mcpServers`)**: Keyed by server name matching root `mcp.json`.

### `mcpServers` Policy Schema

| Field | Type | Description |
| --- | --- | --- |
| `auth` | `{ enabled?: boolean, scope?: string }` | OAuth 2.1 authorization on `streamable-http` `401` challenges (`enabled` defaults to `true`) |
| `enabledTools` | string[] | Allow-list of model-facing tool names |
| `disabledTools` | string[] | Deny-list applied after `enabledTools` (users can only tighten filters via overrides) |
| `startupTimeoutMs` | number (`> 0`) | Spawn/handshake timeout in milliseconds |
| `toolCallTimeoutMs` | number (`> 0`) | Per-tool-call timeout in milliseconds |

## Examples

### Minimal Portable Plugin

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "hello-world"
}
```

### Complete DSH 0.3 Plugin

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "enterprise-devops",
  "version": "1.0.0",
  "description": "CI/CD workflow automation, validation hooks, and deployment checks",
  "author": {
    "name": "DevOps Team",
    "email": "devops@example.com"
  },
  "repository": "https://github.com/example/enterprise-devops",
  "license": "Apache-2.0",
  "keywords": ["devops", "ci-cd", "automation"],
  "extensions": {
    "com.deepseek.harness": {
      "schemaVersion": "1.0.0",
      "mcpServers": {
        "pipeline-api": {
          "auth": { "enabled": true, "scope": "read:runs" },
          "enabledTools": ["get_run", "list_jobs"],
          "startupTimeoutMs": 30000,
          "toolCallTimeoutMs": 45000
        }
      }
    }
  }
}
```

## Failure Behavior

- Missing/unsupported `$schema` or invalid `name`: fatal manifest error.
- Missing/unsupported `extensions["com.deepseek.harness"].schemaVersion`: portable core (`skills/`, `mcp.json`) loads, `com.deepseek.harness/` is skipped with a scan note.
- Unknown top-level keys (`commands`, `hooks`, `mcpServers`, etc.): reported and ignored.
- Paths resolving outside the plugin root (even after symlink resolution): rejected.
