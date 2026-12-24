---
name: lsp-setup
description: Install language server binaries for lsp-essentials, inspect live LSP status with agent_plugins_author, and configure or add custom language servers.
---

# LSP Setup (`lsp-essentials`)

`lsp-essentials` registers stdio Language Server Protocol (LSP) definitions in `com.deepseek.harness/lsp.json` for TypeScript/JavaScript, Python, Go, and Rust.

## 1. Install Language Server Binaries

Each configured server expects its binary on `PATH`:

| Key | Extensions | Binary | Install Command |
| --- | --- | --- | --- |
| `typescript` | `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts` | `typescript-language-server` | `npm install -g typescript-language-server typescript` |
| `python` | `.py`, `.pyi` | `pyright-langserver` | `npm install -g pyright` |
| `go` | `.go` | `gopls` | `go install golang.org/x/tools/gopls@latest` |
| `rust` | `.rs` | `rust-analyzer` | `rustup component add rust-analyzer` |

Verify binaries are reachable before enabling or restarting servers:

```bash
which typescript-language-server pyright-langserver gopls rust-analyzer
```

## 2. Inspect LSP Status

Use `agent_plugins_author` to inspect registered servers, health, and active overrides:

- **List all LSP servers** (suite-bundled and direct):
  `agent_plugins_author(action: "list", kind: "lsp")`
- **Filter to installed suites only**:
  `agent_plugins_author(action: "list", kind: "lsp", installedOnly: true)`
- **Inspect one server's full configuration**:
  `agent_plugins_author(action: "get", kind: "lsp", idOrName: "plugin:<sourceId>/lsp-essentials/typescript")`

## 3. Add or Customize Language Servers

All mutating `agent_plugins_author` calls preview changes first (`dryRun: true`) and require explicit confirmation (`confirm: true`).

- **Add a direct custom LSP server** (e.g. `clangd` or `lua-language-server`):
  ```text
  agent_plugins_author(
    action: "lsp",
    subAction: "add_direct",
    name: "clangd",
    config: {
      command: "clangd",
      args: ["--background-index"],
      extensionToLanguage: { ".c": "c", ".cpp": "cpp", ".h": "c" }
    }
  )
  ```
- **Override a bundled server** (e.g. custom `args`, `env`, or `initializationOptions`):
  `agent_plugins_author(action: "lsp", subAction: "save_config", id: "plugin:<sourceId>/lsp-essentials/python", config: { ... })`
- **Enable, disable, or restart a server**:
  - `agent_plugins_author(action: "lsp", subAction: "set_enabled", id: "<id>", enabled: true)`
  - `agent_plugins_author(action: "lsp", subAction: "restart", id: "<id>")`

If a custom server requires credentials in `env`, always use `${credential:REF}` placeholders rather than raw secrets.
