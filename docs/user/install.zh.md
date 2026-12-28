# 安装与环境要求

[English](install.md) | 简体中文 | [README](../../README.zh.md)

**Guide:** [安装](install.zh.md) · [来源](sources.zh.md) · [自建资源](resources.zh.md) · [服务](services.zh.md) · [翻译](translation.zh.md) · [设置](settings.zh.md) · [工作区](workspace.zh.md)

## 宿主要求

- Node.js 24.22.3（或 26.13.1 及以后版本）、DSH Web profile 和宿主技能服务（`ctx.skills`）。Git 来源需要 Git。
- 当前包同时支持 DSH 宿主 0.3.x 与 0.4.x 两条线，声明范围为 `>=0.3.0-rc.1 <0.4.0-0 || >=0.4.0-rc.1 <0.5.0-0`（npm semver 只允许与范围中某个比较符 `major.minor.patch` 相同的 prerelease，故采用两段并集）。构建与类型检查锁定 `0.4.0-rc.1` 基线，Web UI 测试同时运行该基线与 `0.3.0-rc.1` 下限，声明背后有验证；个别功能仍需要下面列出的服务。
- 快捷指令需要宿主命令服务。专家委派需要 agents、tools、LLM、subagents、持久化、会话查询与系统提示词服务。`subagent_role` 默认返回可继续子代理（省略或 true），false 等待前台报告。宿主开启协作时，这样创建的专家子代理就是 Team 成员，因为宿主从子代理树推导 Team 成员关系。
- 连接器基于 MCP 协议，默认使用内置桥接。宿主客户端兼容模式还需要 `@deepseek-ai/dsh-mcp-client`。会话级钩子使用已发布的 hook 协议，需要宿主 shell 与会话投影服务。
- 语言引擎基于 LSP 协议，支持随本 DSH 插件安装 `@deepseek-ai/dsh-lsp`、`dsh-lsp-stdio`、`dsh-tool-lsp`，并在启用的扩展声明 LSP 时自动挂载，无需额外 profile 配置。只有 LSP 可执行程序需要本机可用。
- 宿主凭据服务是可选的。缺失时环境变量引用从启动环境解析，变更后需要重启。

## 其他安装方式

在 DSH 图形界面中打开侧边栏的**插件**页，点**添加插件**，填入 `dsh-agent-plugins-market`，然后重启 DSH。同一个对话框也接受仓库地址或本地目录。如果想用终端安装，可以在 profile 中安装：

```sh
pnpm add dsh-agent-plugins-market
```

当前 DSH 外壳中，扩展市场是设置页的一个区块（**设置 → Agent 扩展**）；未提供插件设置席位的旧版外壳会把它显示为顶层页面入口。

从 GitHub 安装：

```sh
dsh plugin --profile <name> add github:Sivan757/dsh-agent-plugins-market
```

npm 包包含构建后的 `lib/` 和 `client/`。GitHub 安装通过 `prepare` 构建，安装机器需要 Node.js 和 pnpm。

手动管理 profile 时，安装包后，将 `dsh-agent-plugins-market` 加入 profile 的 `dsh.profile.bundles` 数组，保留已有 bundles。包中的 `cordis.patch.yml` 提供插件配置行。依赖版本沿用包管理器写入的值。
