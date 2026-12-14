<img src="https://raw.githubusercontent.com/Sivan757/dsh-agent-plugins-market/main/assets/dsh-agent-plugins.png" alt="Agent Plugins" width="64" height="64" />

# Agent Plugins

`dsh-agent-plugins-market`

**Agent Plugins for DeepSeek Harness — install Claude Code, Codex, Cursor, Kimi, and agent-plugins repositories in place.**

Paste a repository URL and install its plugins in place. The DSH plugin reads each layout as it is, so you convert no manifest and copy no file. In the same workspace you manage your own skills, commands, agents, MCP servers, LSP servers, the system prompt and output styles, and presets choose which plugins each session carries.

If this plugin is useful to you, a ⭐ on [GitHub](https://github.com/Sivan757/dsh-agent-plugins-market) is appreciated.

English | [简体中文](README.zh.md) | [Online Marketplace](https://agent-plugins-market.app.toolbay.kapukapu.cn/) | [User Guide](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/install.md) | [npm](https://www.npmjs.com/package/dsh-agent-plugins-market)

[![npm version](https://img.shields.io/npm/v/dsh-agent-plugins-market)](https://www.npmjs.com/package/dsh-agent-plugins-market) [![License](https://img.shields.io/github/license/Sivan757/dsh-agent-plugins-market)](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/LICENSE)

[Demo](#demo) · [Quick start](#quick-start) · [Popular repositories](#popular-repositories) · [Highlights](#highlights) · [Everyday use](#everyday-use) · [Compatibility](#compatibility) · [FAQ](#faq)

## Demo

<a href="https://raw.githubusercontent.com/Sivan757/dsh-agent-plugins-market/main/docs/screenshots/demo.en.mp4">
  <img src="https://raw.githubusercontent.com/Sivan757/dsh-agent-plugins-market/main/docs/screenshots/demo.en.gif" alt="Demo: add a source, install plugins, save a preset, then switch presets in a session" width="100%" />
</a>

1. **Add a source.** Paste a repository URL and the Marketplace lists its plugins.
2. **Install plugins.** The DSH plugin reads each plugin in place. It converts no manifest and copies no file.
3. **Save a preset.** Open the preset manager beside the composer, save a copy, and keep only the plugins this task needs.
4. **Switch presets.** The session carries only the selected plugins, and the `/` menu gets shorter.
5. **Get to work.** One set of plugins serves every session, each with its own selection.

The demo uses the first-party source and [claude-plugins-official](https://github.com/anthropics/claude-plugins-official). Select the animation to open the full-resolution video.

## Quick start

1. In the DSH Web GUI, open **Plugins** in the sidebar.
2. Press **Add plugin**, type `dsh-agent-plugins-market`, then install it. The same dialog accepts a repository URL or a local directory.
3. Restart DSH, then open **Settings → Agent Plugins**.
4. The Marketplace already lists one first-party source. Press **Refresh** to fetch its plugins. To bring in more, add a source such as `https://github.com/anthropics/claude-plugins-official`.
5. Open a plugin, review its contents, then install it and keep it enabled. Skills appear in the **Skills** tab and in the `/` menu. Answer any credential notice on the **MCP** tab before you use that plugin's tools.

Terminal alternative: `dsh plugin --profile <name> add dsh-agent-plugins-market`. Requirements, profile configuration and other install options live in the [install guide](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/install.md#installation-options).

## Popular repositories

A well-known skill repository needs no DSH port. Add the original repository as a source, then install it as it is:

| Repository | The market finds | Source URL |
| --- | --- | --- |
| [obra/superpowers](https://github.com/obra/superpowers) | 15 skills and 1 hook | `https://github.com/obra/superpowers` |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 39 skills | `https://github.com/mattpocock/skills` |
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 22 skills, 1 command, 3 agents and 4 hooks | `https://github.com/JuliusBrussee/caveman` |
| [anthropics/skills](https://github.com/anthropics/skills) | 19 skills | `https://github.com/anthropics/skills` |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) | 318 plugins, 57 of them in the repository itself | `https://github.com/anthropics/claude-plugins-official` |

The counts are from 2026-11-18 and change as each repository does. The Marketplace lists what a plugin holds before you install it. A skill file the Marketplace cannot read is listed as disabled instead of being dropped.

## Highlights

### Core

- **Any skill repository works.** Add a Git URL whose repository holds `skills/<name>/SKILL.md` and the Marketplace discovers it as a plugin. No manifest, no conversion, no file copying.
- **Ten plugin layouts.** Claude Code, Codex, Cursor, Kimi Code, ZCode, Qoder CLI, GitHub Copilot CLI, Universal `.plugin/`, [agent-plugins](https://agent-plugins.org) and manifest-less skill collections.
- **Sources and downloads.** Add a Git repository, a local directory or an archive, adopt a checkout you cloned yourself, and refresh on demand. Pick a global or China mainland mirror, and refresh every source on a 6-hour timer if you want.
- **Runtime injection.** Enabled plugins add skills to the catalog and slash menu, commands as `/name`, agents to the subagent catalog, MCP tools as `mcp__*`, hooks to lifecycle events, and LSP servers to the `lsp` tool. Installing the DSH plugin is the whole LSP setup.
- **One workspace.** Nine tabs cover the Marketplace, the system prompt injected into a session, the output style that shapes each answer, the resources you author, and the services that run. Every tab has search, filters and a grid or list view.
- **Presets, chosen per session.** Save a set of plugins, skills, agents, commands, and MCP/LSP servers as a preset, and switch it beside the composer. The session carries only what the preset selects, and the global switches stay as they are. See [Session extension presets](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/settings.md#session-extension-presets).

### Advanced

- **MCP OAuth with nothing to declare.** A remote MCP server that answers `401` starts RFC 9728 discovery, dynamic client registration and PKCE authorization in your browser, and the granted token persists. OAuth is on by default, so a plugin needs no declaration for it.
- **Per-server MCP control.** Override a declaration without editing its source, switch one tool off, and set the tool-call and startup timeouts.
- **MCP health that reaches the conversation.** A server that drops its connection reports the retry, its plugin and the last error in the chat, and while it is unavailable the model's prompt names the missing tools, so an answer says what is gone instead of silently working around it.
- **Project and personal resources.** Turn on **Scan project Agent layouts** to read skills, commands, roles, MCP servers and hooks from the project's own directories. Author your own under `~/.agents/` as Markdown, and disable a resource without deleting its file.
- **Per-workspace control.** Each workspace switches the six mounted surfaces off or on, keeps its own resource filters, saves a resource-window setup as a favorite that works across projects, and stows tabs it does not need into the menu at the end of the tab row.
- **Hooks that decide, not just observe.** Ten events apply what the hook returns: tool deny, ask and allow, added context, corrective feedback, a forced continuation, and a real halt for `continue: false`. A hook row opens a declaration card with its event, matcher and timeout, plus a dry run in your home directory. [Hook event coverage](docs/reference/hooks-event-coverage.md) lists every event and the three reference fields the host cannot apply yet.
- **Bilingual by default.** The interface and the injected prompts follow the host language. Descriptions and documents show the original, a translation or both, and stay cached until you clear them.

## Everyday use

<a href="https://raw.githubusercontent.com/Sivan757/dsh-agent-plugins-market/main/docs/screenshots/workspace.en.mp4">
  <img src="https://raw.githubusercontent.com/Sivan757/dsh-agent-plugins-market/main/docs/screenshots/workspace.en.gif" alt="Demo: write a skill, edit the system prompt, switch off the MCP tools you do not need, then select an output style" width="100%" />
</a>

Installing plugins is the start. In the same workspace you write and edit your own:

1. **Write a skill.** One Markdown file with a `name` and a `description` takes effect as soon as you create it.
2. **Edit the system prompt.** See the AGENTS.md files injected into the system prompt, and create or edit them in place.
3. **Switch off the tools you do not need.** Select MCP tools one by one on the MCP tab. A cleared tool is no longer offered to the model.
4. **Select an output style.** One block of text decides how the model answers, with no plugin to write.

The workspace has nine tabs:

| Tab           | Use it to                                                                           |
| ------------- | ----------------------------------------------------------------------------------- |
| Marketplace   | Add sources, preview plugins, install or remove them, and switch them on or off.    |
| Skills        | Browse skills and create or edit your own reusable instructions.                    |
| Agents        | Save agent instructions and model settings, then delegate to them.                  |
| Commands      | Manage prompt templates invoked as `/name`.                                         |
| MCP           | Add an MCP server or configure an installed one, its credentials and authorization. |
| LSP           | Add and configure LSP servers, and read their runtime status.                       |
| System Prompt | See the AGENTS.md files injected into it, and create, edit or delete them.          |
| Output Styles | Choose the instruction block that shapes how the model answers.                     |
| Hooks         | Read each configured hook with its event, matcher and timeout.                      |

A **source** is where content comes from. A **plugin** is an installable unit discovered there. Adding a source discovers its plugins. Enabling a plugin turns its runtime capabilities on.

Session startup and resource panels read sources with installed plugins. Managed sources reuse discovery indexes across restarts. Local and adopted sources recheck installed plugin directories on demand. Opening Marketplace discovers other configured sources as needed. See [discovery and refresh](docs/user/sources.md#discovery-and-refresh) for when edits become visible.

Your own content lives under `~/.agents/`: skills, commands and agents as Markdown, hooks in `hooks.json`, and the MCP and LSP servers you add in `mcp.json` and `lsp.json`. The [system prompt guide](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/instructions.md) explains the AGENTS.md chain the host injects and the page that edits it, and the [output styles guide](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/output-styles.md) explains the block that shapes each answer. Project-native resources stay in the project. See [storage and discovery](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/resources.md#storage-and-discovery).

## Compatibility

The DSH plugin reads ten layout dialects and maps six runtime surfaces. Per-layout support and the manifest priority order are in [layout coverage](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/layout-coverage.md) and the [compatibility report](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/reference/compat-report.md).

Reading a layout does not guarantee every behavior of its original platform. Invalid declarations are diagnosed and skipped, never half-mounted.

## FAQ

**Why is an installed skill or tool missing?**

Check that the plugin and the relevant capability are enabled. The **MCP** and **LSP** tabs report failures and missing credentials. Project resources also need the project-scan switch.

**Where do I configure MCP tokens?**

Open the server on the **MCP** tab. Missing environment references show `needs-credentials`. Host-managed credentials are write-only.

**Do sources refresh automatically?**

Only with **Background source updates** on. It refreshes every configured source every 6 hours, starting one interval after you enable it. The refresh button always works.

**Does removing a source delete its files?**

Only when you tick **also delete the managed market directory** in the confirmation. A local-directory source outside `.sources/` is never deleted.

More questions: [GitHub Discussions](https://github.com/Sivan757/dsh-agent-plugins-market/discussions).

## Documentation

- [Online Marketplace](https://agent-plugins-market.app.toolbay.kapukapu.cn/): browse curated plugins and import into DSH in one click.
- [Install guide](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/install.md): prerequisites and the first plugin, step by step.
- [User guide](https://github.com/Sivan757/dsh-agent-plugins-market/tree/main/docs/user): one page per task, from installation to the workspace.
- [Layout coverage](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/layout-coverage.md): supported layouts, precedence and verified samples.
- [Plugin specifications](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/packages/market-catalog/schemas/README.md): per-dialect reference schemas and the [`com.deepseek.harness`](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/packages/market-catalog/schemas/com.deepseek.harness/spec.md) namespace.
- [Contributing](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/.github/CONTRIBUTING.md) · [Security](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/.github/SECURITY.md) · [Changelog](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/CHANGELOG.md) · [License](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/LICENSE).
- [Agents & storage](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/user/agent-roles.md) · [Release process](https://github.com/Sivan757/dsh-agent-plugins-market/blob/main/docs/developer/release/release-process.md).

## Feedback

[Request a plugin](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?title=%5BPlugin%20Request%5D%20) · [Report a friction point](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?title=%5BFeedback%5D%20) · [GitHub Issues](https://github.com/Sivan757/dsh-agent-plugins-market/issues) · [GitHub Discussions](https://github.com/Sivan757/dsh-agent-plugins-market/discussions)
