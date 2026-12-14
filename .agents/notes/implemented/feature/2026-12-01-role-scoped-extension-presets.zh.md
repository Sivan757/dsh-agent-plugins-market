# Agent Note：角色级扩展预设绑定

状态：已实现

## 问题

此前通过 `subagent_role` 启动的角色子代理总是无条件继承父会话已提交的 `ExtensionSelection`。会话日志实测暴露出互为镜像的两类成本：重型 MCP 工具声明即使很少调用也会占据主会话静态前缀的大头，但一旦从主会话卸下，专门角色也无法自行挂载；反之，只需要宿主内置工具的轻量子代理也会被迫继承父会话的全部 MCP 与技能目录。

## 决定

直接复用现有的工作区扩展预设（Extension Preset）模型，不引入第三套能力选择格式：

- 角色卡 frontmatter 新增 `extension_preset`（同时接受驼峰别名 `extensionPreset`，两者冲突时拒绝执行）。省略时保持继承父会话。
- 保留值 `none` 解析为冻结的空选区（`{ presetId: null, enabledIds: [], frozen: true }`），不挂载任何受管扩展。
- 其余值在 `ExtensionPresetStore` 中按两层解析链查找：先查调用工作区预设库，再回退到用户级预设库（`extension-presets/user.json`），每层优先精确匹配预设 ID，其次匹配唯一精确预设名称。预设缺失、名称歧义或扩展预设服务不可用时，在启动子代理前失败即关闭，绝不静默降级为继承父会话更宽的能力。
- `ExtensionRuntime` 提供 `resolveRolePreset` 与 `reserveChildSelection`。`executeAgentRole` 在启动子代理前按预留的 `childId` 解析并预留选区；`ExtensionRuntime.initialSelection` 在走 `inheritedSelection` 之前优先消费该预留。由于 `ExtensionSessionState` 会将初始选区持久化为子代理的 revision 1，重启恢复与 fork 会自动保留该角色作用域，且 `applySelection` 会为该子代理按需挂载 MCP/LSP，同时不扩大父会话的可见能力。
- 新增无会话目录接口 `GET /api/agent-plugins/extension-presets/catalog` 汇总用户级与工作区已保存预设，供角色编辑表单（`RoleMetadataFields`）渲染结构化下拉框（含「跟随主会话」「不使用受管扩展 (none)」、已保存预设及未知已保存值兜底回显），详情页（`UserEntryDetail`）同步展示绑定预设与中英双语文案。

## 考虑过的替代方案

- **在角色 frontmatter 中新造一套独立的 `mcpServers` / `skills` / `suites` 清单语法。** 否决：插件已有带管理界面、选区投影与按需挂载生命周期的扩展预设体系，新造格式会割裂用户配置并重复校验逻辑。
- **找不到指定预设时回退到继承父会话。** 否决：属于失败开放（fail-open），会让子代理静默获得超出角色声明的权限。

## 后果

- 主会话可以保持精简（例如零 MCP 服务），把重型 MCP 或套件交给绑定了对应预设的专门角色按需挂载。
- 轻量角色可声明 `extension_preset: none` 彻底剥离全部受管扩展。
- 扩展预设按工作区存储，角色引用的预设须存在于调用方工作区中。

## 验证

- `pnpm run check:refactor`、`pnpm run check:host-alignment`、`docs-site` guide/build/links、`pnpm run build`、`pnpm run check:bundle` 与 `pnpm run test`（全新 `0.2.3-alpha.3` 宿主 12/12 Web UI 用例）。
- 在 `0.2.3-alpha.3` 无头宿主上通过本地 `magpie` 网关（`auto/deepseek-v4.1-flash`）完成端到端实测：主会话处于零 MCP 预设（工具列表 0 个 `mcp__*` 工具），委派绑定 Depot MCP 预设的角色后，子代理按需挂载并直接调用真实 MCP 工具返回结果。
