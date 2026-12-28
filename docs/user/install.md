# Install and requirements

English | [简体中文](install.zh.md) | [README](../../README.md)

**Guide:** [Install](install.md) · [Sources](sources.md) · [Resources](resources.md) · [Services](services.md) · [Translation](translation.md) · [Settings](settings.md) · [Workspace](workspace.md)

## Host requirements

- Node.js 24.22.3 (or a 26.13.1+ release), a DSH Web profile and the host skill service (`ctx.skills`). Git sources require Git.
- The current package supports both the 0.3.x and 0.4.x DSH host lines, declaring `>=0.3.0-rc.1 <0.4.0-0 || >=0.4.0-rc.1 <0.5.0-0` (npm semver only admits a prerelease when a range shares its `major.minor.patch` tuple, hence the two-line union). The build and typecheck pin the `0.4.0-rc.1` baseline, while the Playwright Web UI tests run on both that baseline and the `0.3.0-rc.1` floor so the claim has evidence behind it; individual features still need the services listed below.
- Slash commands require the host command service. Agent delegation requires agents, tools, LLM, subagents, persistence, session query and the system-prompt service. `subagent_role` returns a durable child by default (omitted/true); false waits for a foreground report. A child created this way is a Team member whenever the host has collaboration on, because the host derives Team membership from the subagent tree.
- MCP uses the built-in bridge by default. Host-client compatibility mode additionally needs `@deepseek-ai/dsh-mcp-client`. Session-scoped hooks use the published hook protocol and require the host shell and session-projection services.
- LSP support installs and mounts its own `@deepseek-ai/dsh-lsp`, `dsh-lsp-stdio` and `dsh-tool-lsp` packages as soon as an enabled plugin declares LSP servers, so no profile step is needed. The LSP server executables themselves must be available on the machine.
- Host credentials are optional. Without that service, environment references resolve from the launch environment, and changes require a restart.

## Installation options

In the DSH Web GUI, open **Plugins** in the sidebar, press **Add plugin**, enter `dsh-agent-plugins-market`, then restart DSH. The same dialog accepts a repository address or a local directory. To install from a terminal instead, install inside the profile:

```sh
pnpm add dsh-agent-plugins-market
```

On current DSH shells the Marketplace is a section of the settings page (**Settings → Agent Plugins**); an older shell that does not expose the plugin-settings seat shows it as a top-level page entry instead.

For a GitHub installation:

```sh
dsh plugin --profile <name> add github:Sivan757/dsh-agent-plugins-market
```

npm packages contain built `lib/` and `client/` artifacts. GitHub installs build them through `prepare` and require Node.js and pnpm on the installing machine.

If managing the profile manually, install the package and include `dsh-agent-plugins-market` in the profile's `dsh.profile.bundles` array, alongside its existing bundles. The package's `cordis.patch.yml` supplies the plugin row. Keep the dependency version written by your package manager.
