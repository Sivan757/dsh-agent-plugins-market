# 专家与存储

**Guide:** [安装](install.zh.md) · [来源](sources.zh.md) · [自建资源](resources.zh.md) · [AI 建议](ai-assist.zh.md) · [服务](services.zh.md) · [翻译](translation.zh.md) · [设置](settings.zh.md) · [工作区](workspace.zh.md) · [专家](agent-roles.zh.md) · [布局审计](layout-coverage.zh.md)

技能、快捷指令和专家页签同时展示已安装扩展与用户条目。来源筛选区分二者，同名条目仍有独立身份。托管扩展条目只读——内容修改会被拒绝，文件归扩展所有，上游刷新可随意替换。专家是唯一例外：卡片上的编辑只打开路由表单（供应商、模型、思考强度），服务端只接受这部分 frontmatter 差异；技能与快捷指令卡片仅提供启用开关。外部本地来源文件同样只读展示，需要定制时新建用户条目。

专家详情顶部使用供应商与模型联动下拉，从 DSH 当前 LLM 注册表获取供应商，只读取选中供应商的模型。选择继承时沿用主会话；已保存但暂不可用的值会保留，目录加载失败可重试。当文件中保存的路由声明不会被执行器采用时，表单会给出提示；表单也不再编辑 `tools` / `disallowedTools`——这些键仍留在 frontmatter 中并由原始编辑器保留，但表单不为一个不生效的字段提供控件。未知字段、数组和注释保持不变。例如：

```yaml
---
name: reviewer
description: 审查实现变更
model: my-provider/my-model
reasoning_effort: high
tools: [read_file, search_files]
---
检查正确性并提供具体证据。
```

路由只有"精确"或"继承"两种结果。省略 `model` 或填写 `inherit` 表示子代理沿用父代理路由。同时写出 `provider` **和** `model` 才会选中该精确路由，并在启动子代理前经宿主 LLM 适配器校验。其余任何写法——单独模型 ID、`provider/model` 字符串、`sonnet` 这类 Claude 别名、只写 `provider`——都会被忽略并给出诊断，子代理改为继承父代理路由。`tools` 与 `disallowedTools` 保留在文件中、仍可编辑，但不会生效。

`reasoning_effort` 设置模型思考强度，也接受 `reasoningEffort`，但两者值冲突时拒绝执行。思考强度选择框从 DSH 读取所选模型声明的等级及默认值。选择“自动”移除显式强度；通过控件切换供应商或模型时清除旧强度，暂不可用的已保存值保留显示直到修改。继承或尚未解析的模型仅提供“自动”和已保存值，不猜测可用等级；加载失败可重试。选定等级后写入 `reasoning_effort` 并移除 camelCase 别名，保留其余 frontmatter 和 Markdown。未声明强度时，只有最终供应商/模型路由不变才继承父代理最近一次请求的强度；切换路由则采用新模型默认值。启动子代理前由宿主 LLM 校验最终供应商、模型与强度；当声明的路由或强度不受支持时，整份路由声明被丢弃，子代理继承父代理路由，并给出诊断。

`extension_preset` 将子代理绑定到已保存的扩展预设（先查当前工作区预设库，再回退到用户级预设库 `extension-presets/user.json`；每层优先精确 ID，其次唯一精确名称），而非继承父会话的扩展选区；也接受 `extensionPreset` 别名，冲突时拒绝执行。设为 `extension_preset: none` 可让子代理不挂载任何受管扩展。专家编辑表单通过 `GET /api/agent-plugins/extension-presets/catalog` 加载已保存预设下拉列表，同时保留未列出的已保存值。选择器在启动子代理前校验，缺失或重名时失败即关闭，避免子代理静默继承父会话的更宽能力，从而让主会话卸下重型连接器或扩展，由专门专家按需挂载。

`subagent-catalog` 采用 DSH skills catalog 的机制：每次 `agent/pre-step` 读取当前专家快照，对发布条目计算摘要，与会话日志中最近可见的目录比较。首次非空目录注入一次；变更时发布完整替换目录；全部移除时发布明确的空目录。恢复和 fork 从持久化条目恢复状态，压缩隐藏目录后会补发。读取不完整时不发布部分替换。模型看到的目录是一段提醒，逐行用反引号给出可读专家名称与描述，仅此两项；卡片标题、配置的路由和专家指令正文都不在其中。变更检测覆盖名称、持久化专家身份、描述与配置的路由，因此只改标题不会重新发布。不透明的来源 ID 仅保留在持久化来源中，用于执行，不进入模型看到的正文。

`GET /api/agent-plugins/model-catalog?provider=<id>&model=<id>` 通过 `llm.resolveModelInfo` 只解析指定模型。响应增加 `reasoning: { efforts: [{ id, name, description? }], defaultEffort? }`，未声明思考强度的模型返回空等级列表。省略 `model` 时保持原有供应商/模型列表行为。适配器等待上限为十秒，失败返回 HTTP 503。

## 委派模式

调用 `subagent_role`，提供目录中的准确 `agent` 与独立完整的 `prompt`。省略或传 true 的 `run_in_background` 立即返回 `{ kind: 'continuable', subagentId }`；false 等待 `{ kind: 'foreground', runId, output }`。没有受跟踪作业通道或 action 参数，子代理不继承父对话。

子代理以自身的 `deployment:persona-prefix` 系统提示词段接收角色卡正文。创建时记录一条插件自有的上下文消息；重启后恢复时，从该记录重建这个段，而不是读取后来编辑的卡片。该通道失败即关闭：段无法安装或记录无法持久化时不会产生子代理，错误信息点名该角色。 在旧宿主发布线上创建的子代理已在描述符中携带指令，插件识别这份副本而不再安装第二份，因此宿主升级后子代理继续运行；若当前角色卡与这些已记录指令不再一致，或宿主副本无法让含模板变量的角色卡正文保持字面文本，调用会被拒绝并点名旧宿主发布线。

模型可见的目录标题为 `subagent-catalog`，工具参数明确引用这个标题。只有能看到该工具的 Agent 才会看到目录：受限作用域发布空列表，同名替代注册视为他人的工具。即使角色名称不变，指导文案变化也会在下一步发布一次替代说明，并保留此前历史。

角色与宿主的 Agent Teams 无需插件侧集成即可配合。宿主从子代理树推导 Team 成员关系，因此 Lead 通过 `subagent_role` 创建的子代理在协作开启处就是 Team 成员：可访问共享任务板与标准消息工具。通信、中断、成员浏览与共享任务属于宿主；本插件只负责角色卡、其模型路由与创建入口。

角色指令与已验证路由在首个请求前固定，通过宿主 inbox 保存到插件自有消息来源。冷恢复和插件重载使用创建时快照，不读取后来编辑的角色卡。恢复这份配置需要继续安装本插件。子代理活跃期间路由由其自身 Agent 承载，因此有效路由以本工具结果为准，不要读 `list_agents`。调用产生供应商正常用量。

角色不是技能或斜杠命令。项目发现遵循调用目录及 `scanProjectLayouts`。编辑与启停影响后续 step／新成员，不改变已接受任务或成员快照。外部发现使用扫描缓存 TTL 或手动刷新，没有文件监听。`tools` 与 `disallowedTools` 保留但不执行权限限制。转述前应核对子代理报告。

本 DSH 插件状态位于 `$DSH_HOME/agent-plugins`，默认 `~/.dsh/agent-plugins`：`.sources` 保存 checkout，`state.json` 保存安装状态，`data` 保存扩展可变数据与配置。自建资源位于共用的 Agent 布局根目录 `~/.agents/{skills,commands,agents}/`，与 `~/.agents/lsp.json` 的语言引擎声明、`~/.agents/mcp.json` 的个人 MCP 声明同级。旧 `userRoot`、`dataRoot` 仅作为迁移来源。启动时迁移旧目录、`agent-plugins-data`、`data/user`、`user/<kind>` 条目，以及旧的 `mcp-servers.json` / `lsp-servers.json` 声明；冲突文件保留原位，并报告路径、阻止激活，解决后重启。项目级和显式外部本地来源仍按原有就地读取约定处理。

模型路由参考 [DSH Subagent Model Router](https://github.com/CypherNaught-0x/DSH-Subagent-Model-Router)，frontmatter 遵循 [Claude Code subagent 定义](https://code.claude.com/docs/en/sub-agents)。
