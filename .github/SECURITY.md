# Security Policy / 安全政策

## Supported versions / 支持版本

Security fixes are prioritized for the `main` branch and the latest published release.

安全修复优先覆盖 `main` 分支和最新发布版本。

| Version or branch / 版本或分支 | Security support / 安全支持                                   |
| ------------------------------ | ------------------------------------------------------------- |
| `main`                         | Supported / 支持                                              |
| Latest published release       | Supported / 支持                                              |
| Older releases                 | Best effort only; please upgrade first / 仅尽力支持，请先升级 |

## Reporting a vulnerability / 报告漏洞

**Please do not open a public issue for a security vulnerability.** Use GitHub's private reporting flow:

**请不要在公开 issue 中报告安全漏洞。** 请使用 GitHub 私密报告流程：

[Report a vulnerability privately / 私密报告漏洞](https://github.com/Sivan757/dsh-agent-plugins-market/security/advisories/new)

If private vulnerability reporting is unavailable, send a private message to [@Sivan757](https://github.com/Sivan757) on GitHub and state that the message is a security report. Do not include secrets in the first message unless they are essential and have been redacted where possible.

如果私密漏洞报告功能不可用，请在 GitHub 私下联系 [@Sivan757](https://github.com/Sivan757)，并注明这是安全报告。除非确有必要，不要在首条消息中包含秘密信息；如必须提供，请尽可能先脱敏。

Please include as much of the following as you can safely share:

请尽可能安全地提供以下信息：

- A short description and the affected component or route / 简短描述，以及受影响的组件或路由
- Impact and an assessment of exploitability / 影响范围与可利用性评估
- A minimal reproduction or proof of concept / 最小复现步骤或概念验证
- Affected version, commit, or configuration / 受影响的版本、提交或配置
- Runtime and operating-system information / 运行时与操作系统信息
- Suggested mitigation or patch, if available / 如有可行方案，请提供缓解措施或补丁建议

Before sending logs, remove tokens, cookies, private URLs, local paths, session content, and any other confidential data.

发送日志前，请删除 token、cookie、私有 URL、本地路径、会话内容和其他机密数据。

## Response process / 处理流程

- We aim to acknowledge a report within seven calendar days when practical.
- Maintainers will validate the report, assess severity, coordinate a fix, and communicate next steps through the private channel.
- Disclosure timing is coordinated with the reporter. Please do not publish details until a fix or mitigation is available.
- The reporter will be credited in release notes only with explicit permission.

- 在条件允许时，我们会争取在七个自然日内确认收到报告。
- 维护者会验证报告、评估严重性、协调修复，并通过私密渠道沟通后续步骤。
- 披露时间会与报告者协调；在修复或缓解措施可用前，请不要公开细节。
- 只有在获得明确许可后，才会在发布说明中致谢报告者。

## Accepted dependency risk / 已接受的依赖风险

There are currently no open accepted dependency advisories.

当前没有未解决的已接受依赖风险。

The previous `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`) exception was closed when the `0.2.3-alpha.4` host family upgraded its pinned `zod` dependency to `4.6.6`.

此前的 `zod < 4.6.6`（`GHSA-mrhx-c7xc-m3w5`）例外已在 `0.2.3-alpha.4` 宿主系列把锁定的 `zod` 升级至 `4.6.6` 后关闭。

`pnpm audit --audit-level high` runs in `.github/workflows/npm-publish.yml` before the release step. Adding an advisory to any ignore list requires documenting it here first.

`pnpm audit --audit-level high` 在发布步骤前由 `.github/workflows/npm-publish.yml` 运行。如需忽略任何告警，必须先在此节记录原因与关闭条件。

`pnpm-workspace.yaml` overrides `zod` to `4.6.6` on purpose so a plugin schema crossing into the host's `ProjectionDefinition` sees one physical copy of `ZodType`.

`pnpm-workspace.yaml` 有意把 `zod` override 为 `4.6.6`，以确保进入宿主 `ProjectionDefinition` 的插件 schema 与宿主共享同一份物理 `ZodType`。

## What the overrides do not change / override 不改动什么

The `@modelcontextprotocol/client`, `minimatch`, and `cross-spawn` overrides raise dependencies in this repository's development tree only. They ship to nobody (consumer installs resolve `@modelcontextprotocol/sdk`'s `^7.0.5` range directly to `cross-spawn` `7.1.2`+, while this override updates the repository lockfile).

`@modelcontextprotocol/client`、`minimatch` 与 `cross-spawn` 三条 override 只提升本仓库开发树里的依赖，它们不会交付给任何使用者（使用者安装时会直接把 `@modelcontextprotocol/sdk` 的 `^7.0.5` 解析到 `cross-spawn` `7.1.2`+，此处 override 仅用于更新本仓库 lockfile）。

pnpm applies `overrides` from `pnpm-workspace.yaml`, and that file is not in the `package.json` `files` list. `npm pack` leaves it out of the tarball, so the published artifact carries no overrides. A consumer profile resolves `@deepseek-ai/dsh-mcp-client` from npm, and that package still declares `@modelcontextprotocol/client` `2.2.0` exactly on the `0.2.3-alpha.4` line.

pnpm 从 `pnpm-workspace.yaml` 读取 `overrides`，而该文件不在 `package.json` 的 `files` 列表中。`npm pack` 不会把它打进 tarball，因此发布产物不携带任何 override。使用方 profile 从 npm 解析 `@deepseek-ai/dsh-mcp-client`，该包在 `0.2.3-alpha.4` 线上仍精确声明 `@modelcontextprotocol/client` `2.2.0`。

Read the alerts these overrides close as repository hygiene and supply-chain posture. Do not read them as a statement that users now run the fixed versions. A user runs whatever the host family ships, and raising that is a host change.

这些 override 关闭的告警属于仓库卫生与供应链姿态。不要据此认为使用者已在运行修复后的版本。使用者运行的是宿主系列交付的版本，提升它属于宿主改动。

## Security scope / 安全范围

Reports are especially valuable for issues involving source checkout isolation, path traversal, manifest parsing, HTTP route authorization, hook or MCP mounting, dependency supply chain risks, credential exposure, or generated release artifacts. Third-party marketplace content may be untrusted; review it before enabling a suite.

涉及源 checkout 隔离、路径穿越、清单解析、HTTP 路由授权、hook 或 MCP 挂载、依赖供应链风险、凭据泄露或发布构建产物的问题尤其值得报告。第三方市场内容可能不受信任；启用套件前请先审阅。

For non-sensitive bugs and hardening suggestions, use the normal [bug report form](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?template=bug_report.yml) after removing sensitive details.

对于非敏感 bug 和加固建议，请在删除敏感细节后使用普通的[问题报告表单](https://github.com/Sivan757/dsh-agent-plugins-market/issues/new?template=bug_report.yml)。
