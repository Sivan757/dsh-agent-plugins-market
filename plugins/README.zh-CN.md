# dsh-agent-plugins

[dsh-agent-plugins-market](https://github.com/Sivan757/dsh-agent-plugins-market) 的第一方扩展集合。本仓库（`Sivan757/dsh-agent-plugins-market`）同时是市场插件与第一方扩展集合的统一主场，市场插件预置了一条指向本仓库的来源记录——全新安装即可在市场里看到这 6 个扩展，无需手动粘贴 URL。

`plugins/` 下每个目录都符合 [Agent Plugins v1 规范](https://agent-plugins.org/specification)：根 `plugin.json`、`skills/` 技能、可选 `mcp.json` MCP 连接器，以及放在 `com.deepseek.harness/` 扩展命名空间下的 DeepSeek Harness 专属能力（快捷指令、专家角色、输出风格、钩子与 LSP 声明）。

## 扩展列表

### `toolkit` (`0.7.0`) — 日常会话工具集

DeepSeek Harness 会话的常用工程技能、快捷指令、审查/精简专家角色与输出风格。**10 个技能、5 条快捷指令、2 个专家角色、2 种输出风格。**

| 能力面 | 资产 |
| --- | --- |
| 技能 | `init`、`remember`（带预览确认的偏好与踩坑主动记录）、`plan-task`、`explore`、`verify`、`simplify`、`insight`（带纯 Node 回退与能力健康度分析的离线会话洞察看板）、`agents-md-audit`、`automation-recommender`、`dsh-market-guide` |
| 快捷指令 | `/code-reviewer`、`/commit`、`/fix-ci`、`/pr`、`/revise-agents-md` |
| 专家角色 | `code-reviewer`、`code-simplifier` |
| 输出风格 | `concise`、`explanatory` |

每个技能本身就是以其名称命名的斜杠入口（`/init`、`/remember`、`/plan-task`、`/explore`、`/verify`、`/simplify`、`/insight`、`/agents-md-audit`、`/automation-recommender`、`/dsh-market-guide`）。独立快捷指令用于多步骤编排工作流（`/code-reviewer`、`/commit`、`/pr`、`/fix-ci`、`/revise-agents-md`）。

### `plugin-dev` (`0.2.0`) — 扩展开发工具集

对齐 DeepSeek Harness 0.3 与 `com.deepseek.harness` 命名空间的开发指南、模板、校验脚本与技能评测工具。**8 个技能、1 条快捷指令、3 个专家角色。**

| 能力面 | 资产 |
| --- | --- |
| 开发技能 | `plugin-structure`、`agent-development`、`command-development`、`hook-development`、`mcp-integration`、`plugin-settings` |
| 创建 + 评测 | `skill-creator`（创建、改进、基准测试与触发词优化）、`plugin-evals`（原生 `subagent_role` + `extension_preset: none` 评测） |
| 快捷指令 | `/create-plugin` |
| 专家角色 | `agent-creator`、`plugin-validator`、`skill-reviewer` |

### `engineering` (`0.2.0`) — 工程与设计工作流

引导式特性开发、安全审查、前端视觉设计指引与交互式 HTML 演示页。**2 个技能、1 条快捷指令、4 个专家角色。**

| 能力面 | 资产 |
| --- | --- |
| 技能 | `playground`（自包含交互式 HTML 探索页）、`frontend-design`（视觉设计指引） |
| 快捷指令 | `/feature-dev`（编排 `code-explorer`、`code-architect` 与 `feature-reviewer`） |
| 专家角色 | `code-architect`、`code-explorer`、`feature-reviewer`、`security-reviewer` |

### `legacy-modernization` (`0.1.0`) — 遗留系统现代化改造套件

端到端遗留系统评估、依赖拓扑测绘、业务规则提取、安全加固、同栈版本升级、绞杀者模式重构与绿地重建。**0 个技能、10 条快捷指令、8 个专家角色、6 个工作流脚本。**

| 能力面 | 资产 |
| --- | --- |
| 快捷指令 | `/modernize-preflight`、`/modernize-assess`、`/modernize-map`、`/modernize-extract-rules`、`/modernize-brief`、`/modernize-reimagine`、`/modernize-transform`、`/modernize-uplift`、`/modernize-harden`、`/modernize-status` |
| 专家角色 | `architecture-critic`、`business-rules-extractor`、`legacy-analyst`、`scaffolder`、`security-auditor`、`test-engineer`、`uplift-migrator`、`version-delta-analyst` |
| 工作流 | `workflows/*.js` + `assets/topology-viewer.html` |

### `safety-guard` (`0.1.0`) — 钩子防护示例

第一方 DeepSeek Harness 钩子示例扩展，通过 `PreToolUse` 命令钩子在工具执行前拦截高危 shell 命令（`guard-bash.mjs`）与硬编码密钥（`guard-secrets.mjs`）。**1 个技能、2 个钩子。**

| 能力面 | 资产 |
| --- | --- |
| 技能 | `security-hygiene` |
| 钩子 | `com.deepseek.harness/hooks/hooks.json`（匹配器 `"bash"` 与 `"write\|edit\|apply_patch"` 的 `PreToolUse` 钩子） |

### `lsp-essentials` (`0.1.0`) — LSP 语言引擎示例

第一方 DeepSeek Harness LSP 示例扩展，预置 TypeScript/JavaScript、Python、Go 与 Rust 的语言服务器声明。**1 个技能、4 个 LSP 服务器。**

| 能力面 | 资产 |
| --- | --- |
| 技能 | `lsp-setup` |
| LSP 服务器 | `com.deepseek.harness/lsp.json`（`typescript`、`python`、`go`、`rust`） |

## 安装方式

安装 [dsh-agent-plugins-market](https://github.com/Sivan757/dsh-agent-plugins-market) 后，市场已预置指向 `https://github.com/Sivan757/dsh-agent-plugins-market.git` 的来源记录；在市场页面（或通过 `agent_plugins_manage`）刷新该来源即可拉取并按需安装这 6 个扩展。如果来源记录曾被删除，或正在本地开发扩展，也可以手动添加本仓库作为来源。

## 仓库规范

- `plugins/<name>/` 就是一个独立扩展：目录本身即为市场安装单元，由人工维护。
- `plugin.json` 遵循 Agent Plugins v1 schema（`$schema` 指明版本）；仅当 `extensions["com.deepseek.harness"]` 声明 `"schemaVersion": "1.0.0"` 时才会读取扩展命名空间目录——详见[命名空间指南](../docs/reference/harness-namespace-authoring.md)。
- 技能位于 `skills/<name>/SKILL.md`——一层深度，与规范固定的发现规则一致。
- 命名空间扩展面：`com.deepseek.harness/commands/*.md`、`com.deepseek.harness/agents/*.md`、`com.deepseek.harness/output-styles/*.md`、`com.deepseek.harness/hooks/hooks.json` 与 `com.deepseek.harness/lsp.json`。
- 凭证绝不以明文写入：独立 MCP 连接器由宿主设置（**插件 -> 连接器 / Plugins -> Connectors**）托管，密钥值使用 `${credential:REF}` 引用（或 `com.deepseek.harness` 策略/覆盖中的 `${NAME}`）。

## 许可

[MIT](../LICENSE)。`plugins/plugin-dev`、`plugins/engineering` 与 `plugins/legacy-modernization` 包含基于 Apache-2.0 许可移植的内容，各自保留许可文件（[plugin-dev](plugin-dev/LICENSE)、[engineering](engineering/LICENSE)、[legacy-modernization](legacy-modernization/LICENSE)）；附带上游声明的内置技能保留各自许可副本（[skill-creator](plugin-dev/skills/skill-creator/LICENSE.txt)、[frontend-design](engineering/skills/frontend-design/LICENSE.txt)、[insight](toolkit/skills/insight/LICENSE)）。
