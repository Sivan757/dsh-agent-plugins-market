---
layout: home

hero:
  name: dsh-agent-plugins-market
  text: Agent Plugins for DeepSeek Harness
  tagline: Install Claude Code, Codex, Cursor, Kimi, and agent-plugins repositories in place — zero conversion, zero file copying.
  actions:
    - theme: brand
      text: 3-Minute Quick Start
      link: /install
    - theme: alt
      text: User Guide
      link: /docs/install
    - theme: alt
      text: Request a Plugin
      link: https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?title=%5BPlugin%20Request%5D%20
    - theme: alt
      text: GitHub
      link: https://github.com/Sivan757/dsh-agent-plugins-market

features:
  - icon: 🧩
    title: Install ready-made plugins in place
    details: Add any Claude Code, Codex, Cursor, Kimi, or agent-plugins repository as a Source and install Plugins directly without conversion.
  - icon: 🔌
    title: Connect MCP servers with zero boilerplate
    details: Built-in OAuth 2.1 (RFC 9728 + PKCE), per-tool switches, credential vault integration, and live reconnect notices in chat.
  - icon: 📝
    title: Author Skills, Commands, and Agents
    details: Write portable Markdown under ~/.agents/ or enable project layouts to inject Skills, Commands, Agents, Hooks, System Prompt, and Output Styles.
  - icon: 🎯
    title: Slim sessions with Presets
    details: Save session-scoped Presets beside the composer so each task mounts only the Plugins and MCP tools it needs.
  - icon: 🔍
    title: LSP & Hooks ready out of the box
    details: Self-provisioned LSP runtime support and 10 lifecycle Hook events with dry-run diagnostics and failure explanations.
  - icon: 🌐
    title: Bilingual UI & auto-translation
    details: Clean EN/ZH interface with cross-term search aliases and on-demand original/translated/bilingual document views.
---

<div class="home-shot">
  <img src="/assets/screenshot-workspace.png" alt="The Agent Plugins workspace inside the DeepSeek Harness Web GUI" />
</div>

<style>
.home-shot { max-width: 1152px; margin: 0 auto; padding: 0 24px 1rem; }
.home-shot img { width: 100%; border: 1px solid var(--vp-c-divider); border-radius: 12px; }
</style>

> 面向 DSH 的 Agent 扩展市场 —— 原生兼容 Claude Code、Codex、Cursor、Kimi 与 agent-plugins 插件生态

## Four 3-minute tasks {#four-tasks}

Pick the task you want to start with — each takes around three minutes inside **Settings → Agent Plugins** (`设置 → Agent 扩展`):

| # | Task | 中文任务 | Start here |
| --- | --- | --- | --- |
| 1 | **Install a ready-made Plugin** — Refresh the preset Source or paste a Git URL in **Marketplace**, review capabilities, and click **Install**. | **装现成扩展** — 在**扩展市场**刷新默认来源或粘贴仓库地址，预览能力后一键安装。 | [Install guide](/install) · [Sources](/docs/sources) |
| 2 | **Connect an MCP server** — Open **MCP**, add a stdio/HTTP server (or configure credentials for an installed plugin's MCP), and toggle individual tools. | **接一个连接器** — 在**连接器**页签添加服务或填写凭据，内置 OAuth 自动完成授权并支持按工具勾选。 | [MCP, Hooks & LSP](/docs/services) |
| 3 | **Author a personal Skill** — Open **Skills → Add**, write a short `name` and `description` in Markdown, and invoke it immediately via `/`. | **写一条技能** — 在**技能**页签点击新增，用 Markdown 写下用途描述后立即在会话 `/` 菜单生效。 | [Your own resources](/docs/resources) |
| 4 | **Slim a session with Presets** — Open the **Preset** menu beside the composer, keep only the Plugins and MCP tools for the current task, and switch per session. | **用预设给会话瘦身** — 在会话输入框旁打开**扩展预设**，只保留当前任务需要的扩展与连接器，互不干扰。 | [Presets & settings](/docs/settings#session-extension-presets) |

## Supported plugin layouts

| Layout                                     | Manifest                                                         |
| ------------------------------------------ | ---------------------------------------------------------------- |
| [agent-plugins](https://agent-plugins.org) | `plugin.json`                                                    |
| Claude Code marketplace                    | `.claude-plugin/marketplace.json` + `.claude-plugin/plugin.json` |
| Universal                                  | `.plugin/plugin.json`                                            |
| Cursor                                     | `.cursor-plugin/plugin.json`                                     |
| Kimi                                       | `.kimi-plugin/plugin.json`                                       |
| Codex                                      | `.codex-plugin/plugin.json`                                      |
| Skill collection                           | none (flat `SKILL.md` directories)                               |

## Quick install

In the DSH Web GUI, open **Plugins** in the sidebar, press **Add plugin**, and enter `dsh-agent-plugins-market`. Then restart DSH and open **Settings → Agent Plugins**.

From a terminal instead:

```sh
dsh plugin --profile <name> add dsh-agent-plugins-market
```

Requires Node.js 24.22.3+ (or 26.13.1+) and a DSH Web profile with the skill service. See the [install guide](/install) for details.

## Feedback & plugin requests {#feedback}

Missing a plugin repository or hit a rough edge? Help us improve in one click:

- [Request a plugin (求收录扩展)](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?title=%5BPlugin%20Request%5D%20)
- [Report a friction point (提交使用反馈)](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?title=%5BFeedback%5D%20)
- [Browse GitHub Issues](https://github.com/Sivan757/dsh-agent-plugins-market/issues) · [Join Discussions](https://github.com/Sivan757/dsh-agent-plugins-market/discussions)

## Learn more

- [User guide](/docs/install): installation, sources, storage, MCP, LSP, hooks, translation and settings.
- [Step-by-step install guide](/install)
- [Known compatible plugin marketplaces](/compatible-plugins)
- [FAQ](/faq)
