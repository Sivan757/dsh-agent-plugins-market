;(function () {
  'use strict'

  var catalogEl = document.getElementById('catalog-data')
  var catalog = JSON.parse(catalogEl ? catalogEl.textContent || '{}' : '{}')
  var entries = Array.isArray(catalog.entries) ? catalog.entries : []
  var stacks = Array.isArray(catalog.stacks) ? catalog.stacks : []

  var urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
  var isEmbedDsh = urlParams.get('embed') === 'dsh' && typeof window !== 'undefined' && window.parent !== window
  var forcedLang = urlParams.get('lang')

  var I18N = {
    zh: {
      pageTitle: 'Agent 扩展市场 · DeepSeek Harness',
      brandTitle: 'Agent 扩展市场',
      recommenderNav: '技术栈向导',
      policyNav: '团队策略',
      recommendBtn: '推荐收录',
      creatorBtn: '创作者中心',
      themeAria: '切换明暗主题',
      langAria: '切换界面语言',
      searchPlaceholder: '搜索扩展、技能、MCP 或工具（如：测试、数据库、Figma）…',
      clearSearch: '清空搜索',
      stacksHeading: '场景方案包',
      stacksSub: '按研发场景一键筛选组合，预估上下文 Token 开销',
      stackWizardBtn: '30 秒选型向导',
      stackToPolicyBtn: '以此方案生成团队策略',
      stackClearBtn: '清除方案筛选',
      stackMetaFmt: '{count} 个扩展 · ~{tokens} tok',
      filterPromptOnly: '仅纯技能（无 Hook）',
      filterArchiveOnly: '免 Git 压缩包',
      sortFeatured: '精选优先',
      sortRecent: '最近更新',
      sortCapabilities: '能力最多',
      sortLightest: '上下文最省',
      countLabel: '{shown} 个扩展',
      officialAria: '第一方官方认证',
      riskPromptOnly: '纯提示词',
      riskRemoteMcp: '远程 MCP',
      riskLocalCode: '含本地脚本/Hook',
      zipBadge: 'Zip 压缩包',
      gitBadge: 'Git 仓库',
      tokBadge: '~{tokens} tok',
      riskExplainPromptOnly: '仅包含 Markdown 技能/提示词规范，不在本地执行 Hook 或语言服务进程，适合团队默认放行。',
      riskExplainRemoteMcp: '包含外部或远程 MCP 连接器配置，安装后可访问对应服务接口，建议按团队白名单治理。',
      riskExplainLocalCode: '包含本地 Hook 脚本、命令行工具或 LSP 语言引擎，会在本机触发代码执行，建议先经审核或锁定版本。',
      embedInstallBtn: '一键安装到 DSH',
      embedSentToast: '已发送至 DSH，请在确认弹窗完成安装',
      addToPolicyBtn: '加入团队策略',
      addedToPolicyToast: '已加入团队策略：{name}',
      copyPromptShort: '复制口令',
      copyPromptBtn: '复制给 DSH 的安装口令',
      copyPromptHint: '复制后粘贴到 DSH 对话框发送即可预览并确认安装。',
      repoLink: '查看仓库源码',
      downloadArchive: '下载压缩包',
      whatsIncluded: '包含能力',
      highlightsTitle: '适用场景',
      viewComponents: '查看具体能力清单',
      moreInstallTitle: '更多安装方式与技术信息',
      copyImportLink: '复制导入链接',
      openDshWeb: '在本地 DSH Web 打开',
      copySourceUrl: '复制来源地址',
      copyCli: '复制 CLI 步骤',
      versionLabel: '当前版本',
      shaLabel: 'SHA-256 校验',
      dialectLabel: '格式',
      updatedLabel: '更新于',
      copiedToast: '已复制到剪贴板',
      copyFailedToast: '复制失败，请手动复制',
      emptyTitle: '没有找到匹配的扩展',
      emptyBody: '换个关键词或放宽过滤条件试试，也可以向我们推荐你想要的扩展。',
      resetBtn: '查看全部扩展',
      recommenderTitle: '技术栈选型向导',
      recommenderSub: '选择团队角色与安全偏好，即时生成低冗余技能组合与 Token 预算清单。',
      recRolesTitle: '1. 选择研发角色与场景（可多选）',
      recConstraintsTitle: '2. 安全边界与上下文预算',
      recConstraintPromptOnly: '仅限纯技能（禁用本地 Hook/脚本）',
      recConstraintNoGit: '免本地 Git（优先 Zip 压缩包/低依赖）',
      recBudgetAll: '预算不限',
      recBudget2500: '轻量 ≤ 2,500 tok',
      recBudget5000: '标准 ≤ 5,000 tok',
      recSummaryFmt: '已选 {count} 个扩展 · 预计上下文 ~{tokens} tok',
      recEmpty: '当前约束下暂无匹配扩展，请放宽安全条件或提高 Token 上限。',
      recCopyPromptsBtn: '复制组合安装口令',
      recBatchEmbedBtn: '依次发送到 DSH',
      recToPolicyBtn: '以此方案生成团队策略',
      policyTitle: '可视化团队策略生成器（EnterprisePolicyDocument v1.0.0）',
      policySub: '面向团队与 IT 管理员：统一配置内网 Git / 免 Git 压缩包托管源、强制基线扩展与安全护栏。',
      policyTabSources: '组织与托管源',
      policyTabExtensions: '扩展规则与预设',
      policyTabGovernance: '安全治理',
      policyTabExport: '导出与下发',
      policyOrgIdLabel: '组织标识（orgId）*',
      policyOrgNameLabel: '组织名称（orgName）*',
      policyRevisionLabel: '策略版本号（revision）*',
      policyChannelLabel: '发布通道（channel）',
      policySyncLabel: '同步周期（分钟 5–1440）',
      policySourcesTitle: '托管插件源（Managed Sources）',
      policyAddGitBtn: '+ 添加内网 Git 源',
      policyAddArchiveBtn: '+ 添加免 Git 压缩包源 (.zip)',
      policyBlobPickLabel: '从 ToolBay 已托管压缩包快速引入',
      policyBlobPickBtn: '引入托管包',
      policyBlobEmptyHint: '提示：登录创作者中心上传 .zip 后，可在此一键填入托管压缩包 URL 与 SHA-256。',
      policySourceId: '源 ID',
      policySourceLabel: '显示名称',
      policySourceKind: '类型',
      policySourceUrl: '仓库 / 压缩包地址',
      policySourceBranch: '分支',
      policySourceCommit: '锁定 Commit SHA（选填）',
      policySourceSha: 'SHA-256（64 位十六进制，选填）',
      policySourceLocked: '锁定来源（禁止用户删除）',
      policyRemoveBtn: '移除',
      policyRequiredTitle: '强制必装扩展（Required）',
      policyRecommendedTitle: '团队推荐扩展（Recommended）',
      policyBlockedTitle: '全局黑名单规则（Blocked）',
      policyPresetsTitle: '团队预设组合（Managed Presets）',
      policyEnforcedLabel: '强制启用（不可关闭）',
      policySurfacesLabel: '锁定能力面：',
      policyAddFromCatalog: '从目录添加扩展',
      policyAddRequiredBtn: '+ 设为必装',
      policyAddRecommendedBtn: '+ 设为推荐',
      policyBlockPatternPh: '匹配模式，如 untrusted/*',
      policyBlockReasonPh: '拦截原因说明',
      policyAddBlockBtn: '+ 添加拦截规则',
      policyPresetNamePh: '预设名称，如 前端团队基线',
      policyAddPresetBtn: '+ 从当前必装/推荐生成预设',
      policyPostureTitle: '治理基线模式',
      policyPostureOpenTitle: '保底不封顶（推荐默认）',
      policyPostureOpenDesc: '保障必装基线生效，同时允许员工自行添加合规扩展源；默认拦截非托管 Hook 与外部 stdio MCP。',
      policyPostureStrictTitle: '纯白名单封闭',
      policyPostureStrictDesc: '禁止员工自行新增任何外部插件源，仅运行管理员审批下发的托管来源与扩展。',
      policyAllowUserSources: '允许用户自行添加扩展源（allowUserSources）',
      policyAllowExtHooks: '允许非托管扩展执行本地 Hook（allowExternalHooks）',
      policyAllowExtStdio: '允许非托管扩展启动本地 stdio MCP（allowExternalStdioMcp）',
      policyAllowHttpArchives: '允许明文 http:// 压缩包内网镜像（allowHttpArchives）',
      policyAllowedPrefixesLabel: '允许的用户来源 URL 前缀白名单（每行一个，留空表示不限制前缀）',
      policyAllowedPrefixesPh: 'https://git.internal.example.com/\nhttps://github.com/my-org/',
      policyValidationOk: '校验通过：符合 DSH EnterprisePolicyDocument v1.0.0 规范',
      policyValidationFail: '校验未通过：{errors}',
      policyDownloadBtn: '下载 managed-policy.json',
      policyCopyJsonBtn: '复制策略 JSON',
      policyEmbedApplyBtn: '一键应用到当前 DSH',
      policyEmbedSentToast: '团队策略已发送至 DSH，请在客户端确认绑定',
      policyDeepLinkTitle: '托管策略订阅链接（dsh:// Deep Link）',
      policyHostedUrlLabel: '托管策略 JSON 访问地址（HTTPS）',
      policyHostedUrlPh: 'https://intranet.example.com/dsh/managed-policy.json',
      policyPubkeyLabel: 'Ed25519 公钥（可选，base64-spki）',
      policyPubkeyPh: '选填：用于校验远程策略文件签名',
      policyCopyDeepLinkBtn: '复制 dsh:// 策略链接',
      policyMdmTitle: 'IT / MDM 系统级强制下发路径速查',
      policyMdmNotes: '将下载的 managed-policy.json 部署到以下路径（Layer 0 最高优先级），或通过环境变量 DSH_PLUGINS_POLICY_PATH / DSH_PLUGINS_POLICY_URL 下发。',
      recommendTitle: '推荐扩展收录',
      recommendSub: '看到好用的技能或 MCP 仓库？贴上链接就行，其余参数由审核脚本自动提取。',
      recUrlLabel: 'GitHub 仓库或压缩包 HTTPS 链接 *',
      recUrlPh: 'https://github.com/owner/repo',
      recReasonLabel: '一句话推荐理由 *',
      recReasonPh: '它帮你解决了什么问题？为什么推荐给 DSH 用户？',
      recContactLabel: '联系方式（选填）',
      recContactPh: 'GitHub ID 或邮箱',
      recSubmitBtn: '提交推荐',
      recInvalidUrl: '请输入有效的 https:// 仓库或压缩包链接',
      recMissingReason: '请填写一句话推荐理由',
      recDupToast: '该扩展已在目录中：{name}',
      recSuccess: '感谢推荐！审核通过后会自动上架商店。',
      recOffline: '当前为离线预览，已复制推荐内容到剪贴板。',
      creatorTitle: '创作者中心（压缩包托管）',
      creatorSub: '外部 GitHub 收录只读展示；作者托管维护 .zip 扩展与发版需要登录账号。',
      creatorRuleBanner: '安全边界：仅登录后才允许上传托管压缩包，且只有原作者账号有权发布新版本或下架。',
      creatorLoginNeedTitle: '请先登录 ToolBay 账号',
      creatorLoginNeedDesc: '登录后即可直接上传 .zip / .tar.gz 压缩包、发布新版本与管理自己名下的托管扩展。',
      creatorLoginBtn: '登录 ToolBay 账号',
      creatorLogoutBtn: '退出登录',
      creatorLoggedAs: '已登录创作者：{name}',
      creatorMyPackages: '我发布的托管扩展',
      creatorNoPackages: '你还没有发布过托管压缩包扩展，可在下方选包并发布首个版本。',
      creatorNewVerBtn: '发新版本',
      creatorDeleteConfirm: '确认下架 {pkg} v{ver}？（已发布的不可变压缩包将被删除，无法恢复）',
      creatorDeletedToast: '已下架 v{ver}',
      creatorDescLabel: '一句话功能说明（可选）',
      creatorDescPh: '简述该扩展解决什么问题',
      creatorInvalidPkg: 'packageId 仅支持小写字母开头，含小写字母、数字、.、_、-（1–64 字符）',
      creatorNeedFile: '请先选择一个本地 .zip / .tar.gz 压缩包',
      creatorUnsafeFile: '压缩包存在不安全路径，请清理后重试',
      creatorUploading: '正在上传并发布…',
      creatorErrorToast: '操作失败：{err}',
      ghPreviewLabel: 'GitHub 仓库：★ {stars} · {desc}',
      inspectorLabel: '本地压缩包体检器（支持 .zip / .tar.gz，浏览器离线计算不上传）',
      inspectorIdle: '拖入或选择压缩包，可自动检查安全路径、识别技能/MCP 并生成 SHA-256。',
      inspectorOk: '体检通过：{files} 个文件 · 识别 {dialect} · 技能 {skills} / 连接器 {mcp} / 指令 {commands} / 专家 {agents} · SHA-256: {sha}',
      inspectorShaMissing: '已扫描 {files} 个文件（WebCrypto 需 HTTPS/localhost 环境才可自动计算 SHA-256）',
      inspectorFail: '解析失败：{err}',
      inspectorUnsafe: '包含不安全路径（../ 或绝对路径）：{path}',
      creatorPkgIdLabel: '扩展包标识（packageId）*',
      creatorVersionLabel: '版本号 *',
      creatorChangelogLabel: '更新说明（Changelog）',
      creatorPublishBtn: '登录后上传并发布版本',
      creatorPublishSuccess: '已发布 v{version}！',
      creatorFeedbackLink: '或给扩展市场提产品建议 ↗',
      feedbackTitle: '产品建议与问题反馈',
      feedbackPh: '告诉我们你希望商店增加什么能力或遇到什么问题…',
      feedbackBtn: '发送反馈',
      feedbackEmpty: '请先填写反馈内容',
      feedbackSuccess: '感谢反馈，我们已收到！',
      close: '关闭',
      footerNote: '共收录 {count} 个扩展 · 精选自开源社区与第一方内置能力',
      capUnit: {
        skills: '技能',
        commands: '快捷指令',
        agents: '专家',
        mcp: '连接器',
        lsp: '语言引擎',
        hooks: '钩子'
      },
      cats: {
        all: '精选',
        coding: '工程研发',
        workflow: '工作流',
        mcp: '连接器',
        design: '前端设计',
        testing: '测试验证',
        security: '安全审计',
        docs: '文档知识',
        devops: '运维部署',
        science: '科研计算'
      }
    },
    en: {
      pageTitle: 'Agent Plugins Market · DeepSeek Harness',
      brandTitle: 'Agent Plugins',
      recommenderNav: 'Stack Wizard',
      policyNav: 'Team Policy',
      recommendBtn: 'Suggest',
      creatorBtn: 'Creator Hub',
      themeAria: 'Toggle color theme',
      langAria: 'Switch language',
      searchPlaceholder: 'Search plugins, workflows, or MCP connectors (e.g. testing, Figma, DB)…',
      clearSearch: 'Clear search',
      stacksHeading: 'Curated Stacks',
      stacksSub: 'Filter by role-ready combinations with estimated context token budget',
      stackWizardBtn: '30s Stack Wizard',
      stackToPolicyBtn: 'Create Team Policy from Stack',
      stackClearBtn: 'Clear stack',
      stackMetaFmt: '{count} plugins · ~{tokens} tok',
      filterPromptOnly: 'Prompt-only (No Hooks)',
      filterArchiveOnly: 'Zero-Git Zip Archive',
      sortFeatured: 'Featured',
      sortRecent: 'Recently updated',
      sortCapabilities: 'Most capabilities',
      sortLightest: 'Lightest context',
      countLabel: '{shown} plugins',
      officialAria: 'Official first-party plugin',
      riskPromptOnly: 'Prompt-only',
      riskRemoteMcp: 'Remote MCP',
      riskLocalCode: 'Local Code / Hook',
      zipBadge: 'Zip Archive',
      gitBadge: 'Git Repo',
      tokBadge: '~{tokens} tok',
      riskExplainPromptOnly: 'Markdown skills and prompts only — executes no local hooks or language servers. Safe default for teams.',
      riskExplainRemoteMcp: 'Includes remote or external MCP connector definitions. Govern target endpoints via team allowlists.',
      riskExplainLocalCode: 'Contains local hook scripts, CLI helpers, or LSP binaries that execute locally. Review or pin commits.',
      embedInstallBtn: 'Install to DSH',
      embedSentToast: 'Sent to DSH — confirm installation in the dialog',
      addToPolicyBtn: 'Add to Team Policy',
      addedToPolicyToast: 'Added to Team Policy: {name}',
      copyPromptShort: 'Copy prompt',
      copyPromptBtn: 'Copy install prompt for DSH',
      copyPromptHint: 'Paste into any DSH conversation to preview and confirm installation.',
      repoLink: 'View Source Repo',
      downloadArchive: 'Download Archive',
      whatsIncluded: "What's Included",
      highlightsTitle: 'Use Cases',
      viewComponents: 'Show included components',
      moreInstallTitle: 'More install options & technical details',
      copyImportLink: 'Copy import link',
      openDshWeb: 'Open in local DSH Web',
      copySourceUrl: 'Copy source URL',
      copyCli: 'Copy CLI steps',
      versionLabel: 'Version',
      shaLabel: 'SHA-256',
      dialectLabel: 'Format',
      updatedLabel: 'Updated',
      copiedToast: 'Copied to clipboard',
      copyFailedToast: 'Copy failed — please copy manually',
      emptyTitle: 'No matching plugins found',
      emptyBody: 'Try another keyword, clear active filters, or suggest a repository.',
      resetBtn: 'Show all plugins',
      recommenderTitle: 'Stack Recommendation Wizard',
      recommenderSub: 'Pick your team roles and safety posture to assemble a lean plugin stack with token budget.',
      recRolesTitle: '1. Select engineering roles & workflows',
      recConstraintsTitle: '2. Safety posture & context budget',
      recConstraintPromptOnly: 'Prompt-only skills only (no local hooks/scripts)',
      recConstraintNoGit: 'Zero-Git preferred (zip archive / low dependency)',
      recBudgetAll: 'No cap',
      recBudget2500: 'Lean ≤ 2,500 tok',
      recBudget5000: 'Standard ≤ 5,000 tok',
      recSummaryFmt: '{count} selected · ~{tokens} tok estimated',
      recEmpty: 'No plugins match the current constraints. Relax safety filters or increase token cap.',
      recCopyPromptsBtn: 'Copy Stack Install Prompts',
      recBatchEmbedBtn: 'Send Stack to DSH',
      recToPolicyBtn: 'Create Team Policy from Stack',
      policyTitle: 'Visual Team Policy Generator (EnterprisePolicyDocument v1.0.0)',
      policySub: 'Configure intranet Git & zero-Git Zip archive sources, enforced baselines, and safety guardrails.',
      policyTabSources: 'Org & Sources',
      policyTabExtensions: 'Extensions & Presets',
      policyTabGovernance: 'Governance',
      policyTabExport: 'Export & Deploy',
      policyOrgIdLabel: 'Organization ID (orgId) *',
      policyOrgNameLabel: 'Organization Name (orgName) *',
      policyRevisionLabel: 'Policy Revision *',
      policyChannelLabel: 'Channel',
      policySyncLabel: 'Sync Interval (5–1440 min)',
      policySourcesTitle: 'Managed Plugin Sources',
      policyAddGitBtn: '+ Add Intranet Git Source',
      policyAddArchiveBtn: '+ Add Zero-Git Zip Archive',
      policyBlobPickLabel: 'Pick from ToolBay Hosted Archives',
      policyBlobPickBtn: 'Add Hosted Blob',
      policyBlobEmptyHint: 'Tip: Sign in to Creator Hub and upload a .zip package to pick its URL and SHA-256 directly here.',
      policySourceId: 'Source ID',
      policySourceLabel: 'Label',
      policySourceKind: 'Kind',
      policySourceUrl: 'Repository / Archive URL',
      policySourceBranch: 'Branch',
      policySourceCommit: 'Pin Commit SHA (optional)',
      policySourceSha: 'SHA-256 (64-hex, optional)',
      policySourceLocked: 'Locked (prevent user removal)',
      policyRemoveBtn: 'Remove',
      policyRequiredTitle: 'Required Extensions',
      policyRecommendedTitle: 'Recommended Extensions',
      policyBlockedTitle: 'Blocked Patterns',
      policyPresetsTitle: 'Managed Presets',
      policyEnforcedLabel: 'Enforced (cannot disable)',
      policySurfacesLabel: 'Locked surfaces:',
      policyAddFromCatalog: 'Add plugin from catalog',
      policyAddRequiredBtn: '+ Required',
      policyAddRecommendedBtn: '+ Recommended',
      policyBlockPatternPh: 'Pattern, e.g. untrusted/*',
      policyBlockReasonPh: 'Block reason',
      policyAddBlockBtn: '+ Add Block Rule',
      policyPresetNamePh: 'Preset name, e.g. Frontend Baseline',
      policyAddPresetBtn: '+ Save Current as Preset',
      policyPostureTitle: 'Governance Posture',
      policyPostureOpenTitle: 'Baseline Without Ceiling (Recommended)',
      policyPostureOpenDesc: 'Enforces team baseline while allowing users to add custom sources; blocks unmanaged hooks and stdio MCP by default.',
      policyPostureStrictTitle: 'Strict Allowlist Lockdown',
      policyPostureStrictDesc: 'Disables user-added sources completely; only admin-approved managed sources and plugins can load.',
      policyAllowUserSources: 'Allow user-added sources (allowUserSources)',
      policyAllowExtHooks: 'Allow hooks from unmanaged plugins (allowExternalHooks)',
      policyAllowExtStdio: 'Allow stdio MCP from unmanaged plugins (allowExternalStdioMcp)',
      policyAllowHttpArchives: 'Allow plain http:// archive mirrors (allowHttpArchives)',
      policyAllowedPrefixesLabel: 'Allowed user source URL prefixes (one per line; empty = unrestricted)',
      policyAllowedPrefixesPh: 'https://git.internal.example.com/\nhttps://github.com/my-org/',
      policyValidationOk: 'Valid EnterprisePolicyDocument v1.0.0 schema',
      policyValidationFail: 'Validation errors: {errors}',
      policyDownloadBtn: 'Download managed-policy.json',
      policyCopyJsonBtn: 'Copy Policy JSON',
      policyEmbedApplyBtn: 'Apply to Current DSH',
      policyEmbedSentToast: 'Team policy sent to DSH — confirm binding in client',
      policyDeepLinkTitle: 'Policy Subscription Deep Link (dsh://)',
      policyHostedUrlLabel: 'Hosted Policy JSON HTTPS URL',
      policyHostedUrlPh: 'https://intranet.example.com/dsh/managed-policy.json',
      policyPubkeyLabel: 'Ed25519 Public Key (optional, base64-spki)',
      policyPubkeyPh: 'Optional signature verification key',
      policyCopyDeepLinkBtn: 'Copy dsh:// Policy Link',
      policyMdmTitle: 'IT / MDM OS-Managed Deployment Paths',
      policyMdmNotes: 'Deploy managed-policy.json to the OS-managed path below (Layer 0 precedence), or configure DSH_PLUGINS_POLICY_PATH / DSH_PLUGINS_POLICY_URL.',
      recommendTitle: 'Suggest a Plugin',
      recommendSub: 'Found a helpful skill pack or MCP repo? Just share the URL and why it helps.',
      recUrlLabel: 'GitHub repo or archive HTTPS URL *',
      recUrlPh: 'https://github.com/owner/repo',
      recReasonLabel: 'Why recommend it *',
      recReasonPh: 'What task does it solve for DSH users?',
      recContactLabel: 'Contact (optional)',
      recContactPh: 'GitHub handle or email',
      recSubmitBtn: 'Send Suggestion',
      recInvalidUrl: 'Please enter a valid https:// repository or archive URL.',
      recMissingReason: 'Please add a short recommendation note.',
      recDupToast: 'Already listed: {name}',
      recSuccess: 'Thanks! We will review and add it soon.',
      recOffline: 'Offline preview — copied suggestion JSON to clipboard.',
      creatorTitle: 'Creator Hub (Archive Hosting)',
      creatorSub: 'Curated GitHub repos are read-only; uploading and updating hosted .zip archives requires signing in.',
      creatorRuleBanner: 'Ownership rule: Archive uploads require an authenticated account so only the original author can publish new versions.',
      creatorLoginNeedTitle: 'Sign in with ToolBay to publish',
      creatorLoginNeedDesc: 'Sign in to upload .zip / .tar.gz plugin packages, ship new versions, and manage releases under your account.',
      creatorLoginBtn: 'Sign in with ToolBay',
      creatorLogoutBtn: 'Sign out',
      creatorLoggedAs: 'Signed in as: {name}',
      creatorMyPackages: 'Your Hosted Packages',
      creatorNoPackages: 'You have not published any archive packages yet.',
      creatorNewVerBtn: 'New Version',
      creatorDeleteConfirm: 'Remove {pkg} v{ver}? This cannot be undone.',
      creatorDeletedToast: 'Removed v{ver}',
      creatorDescLabel: 'Short description (optional)',
      creatorDescPh: 'What does this plugin help with?',
      creatorInvalidPkg: 'Package ID must start with a-z/0-9 and use only a-z, 0-9, ., _, -.',
      creatorNeedFile: 'Please choose a local .zip / .tar.gz file first.',
      creatorUnsafeFile: 'Archive contains unsafe path traversal; cannot upload.',
      creatorUploading: 'Uploading & publishing…',
      creatorErrorToast: 'Action failed: {err}',
      ghPreviewLabel: 'GitHub: ★ {stars} · {desc}',
      inspectorLabel: 'Local Archive Inspector (.zip / .tar.gz — checked privately in browser)',
      inspectorIdle: 'Pick a local archive to verify safe paths, count skills/MCPs, and compute SHA-256.',
      inspectorOk: 'Verified: {files} files · {dialect} · {skills} skills / {mcp} MCP / {commands} commands / {agents} agents · SHA-256: {sha}',
      inspectorShaMissing: 'Scanned {files} files (WebCrypto SHA-256 requires HTTPS/localhost)',
      inspectorFail: 'Inspection failed: {err}',
      inspectorUnsafe: 'Unsafe archive path detected (../ or absolute): {path}',
      creatorPkgIdLabel: 'Package ID *',
      creatorVersionLabel: 'Version *',
      creatorChangelogLabel: 'Release notes',
      creatorPublishBtn: 'Upload & Publish Version',
      creatorPublishSuccess: 'Published v{version}!',
      creatorFeedbackLink: 'Send store feedback ↗',
      feedbackTitle: 'Store Feedback',
      feedbackPh: 'Share ideas, missing integrations, or UX feedback…',
      feedbackBtn: 'Submit Feedback',
      feedbackEmpty: 'Please enter feedback first.',
      feedbackSuccess: 'Thank you for your feedback!',
      close: 'Close',
      footerNote: '{count} curated plugins · Built for DeepSeek Harness',
      capUnit: {
        skills: 'skills',
        commands: 'commands',
        agents: 'agents',
        mcp: 'MCP',
        lsp: 'LSP',
        hooks: 'hooks'
      },
      cats: {
        all: 'Featured',
        coding: 'Coding',
        workflow: 'Workflow',
        mcp: 'MCP',
        design: 'Design',
        testing: 'Testing',
        security: 'Security',
        docs: 'Docs',
        devops: 'DevOps',
        science: 'Science'
      }
    }
  }

  var ALIAS_GROUPS = [
    ['mcp', 'server', 'connector', 'connectors', '\u8fde\u63a5\u5668'],
    ['lsp', 'language server', 'language engine', '\u8bed\u8a00\u5f15\u64ce'],
    ['hooks', 'hook', '\u94a9\u5b50'],
    ['command', 'commands', 'slash', '\u547d\u4ee4', '\u5feb\u6377\u6307\u4ee4'],
    ['agent', 'agents', 'subagent', '\u89d2\u8272', '\u4e13\u5bb6'],
    ['plugin', 'plugins', '\u6269\u5c55', 'extension', 'extensions'],
    ['skill', 'skills', '\u6280\u80fd'],
    ['preset', 'presets', '\u9884\u8bbe'],
    ['source', 'sources', '\u6765\u6e90']
  ]

  var CAP_KEYS = ['skills', 'mcp', 'commands', 'agents', 'lsp', 'hooks']
  var SURFACE_KEYS = ['skills', 'commands', 'agents', 'hooks', 'mcp', 'lsp']
  var CAT_KEYS = ['all', 'coding', 'workflow', 'mcp', 'design', 'testing', 'security', 'docs', 'devops', 'science']

  var RECOMMENDER_ROLES = [
    {
      id: 'coding',
      title: { zh: '全栈与工程研发', en: 'Full-Stack Engineering' },
      desc: { zh: '项目初始化、代码精简、TDD 流程', en: 'Init, simplify, TDD & feature workflows' },
      pluginIds: ['toolkit', 'engineering', 'mattpocock-skills', 'obra-superpowers']
    },
    {
      id: 'frontend',
      title: { zh: '前端与 UI 设计', en: 'Frontend & UI Craft' },
      desc: { zh: 'React/Next.js 规范、UI 组件与视觉指南', en: 'React/Next.js patterns & UI systems' },
      pluginIds: ['engineering', 'vercel-labs-agent-skills', 'saadeghi-daisyui']
    },
    {
      id: 'testing',
      title: { zh: '自动化测试与验证', en: 'Testing & Browser E2E' },
      desc: { zh: 'Playwright 浏览器验证与扩展评测', en: 'Playwright E2E & skill evaluation' },
      pluginIds: ['microsoft-playwright-mcp', 'obra-superpowers', 'plugin-dev']
    },
    {
      id: 'security',
      title: { zh: '安全审计与代码审查', en: 'Security & Code Review' },
      desc: { zh: '漏洞排查、静态分析与仓库打包', en: 'Security auditing & codebase analysis' },
      pluginIds: ['trailofbits-skills', 'danielmiessler-marketplace', 'yamadashy-repomix']
    },
    {
      id: 'docs',
      title: { zh: '文档与上下文工程', en: 'Docs & Context Engineering' },
      desc: { zh: '实时库文档查询、办公文档与知识库', en: 'Live library docs, Office files & Notion' },
      pluginIds: ['upstash-context7', 'anthropics-skills', 'muratcankoylan-context-engineering', 'makenotion-notion-mcp']
    },
    {
      id: 'devops',
      title: { zh: '云原生运维与科研', en: 'DevOps & Scientific' },
      desc: { zh: 'Cloudflare/Supabase/Grafana 与科研计算', en: 'Cloudflare, Supabase, Grafana & Science' },
      pluginIds: ['cloudflare-mcp-server', 'supabase-mcp', 'grafana-mcp-grafana', 'k-dense-scientific-skills']
    }
  ]

  var ICONS = {
    search:
      '<svg class="icon search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    close:
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    sun: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>',
    copy: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    download:
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    external:
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    verified:
      '<svg class="icon verified-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 14.9 4.2l3.6-.3.9 3.5L22 9.9l-1.5 3.3 1.5 3.3-2.6 2.5-.9 3.5-3.6-.3L12 24l-2.9-2.2-3.6.3-.9-3.5L2 16.5l1.5-3.3L2 9.9l2.6-2.5.9-3.5 3.6.3L12 2Zm-1.1 13.7 5.3-5.3-1.4-1.4-3.9 3.9-1.7-1.7-1.4 1.4 3.1 3.1Z"/></svg>',
    sparkles:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8L12 3Z"/><path d="M5 18l.8 2L8 21l-2.2.8L5 24l-.8-2.2L2 21l2.2-.8L5 18Z"/></svg>',
    code: '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>',
    workflow:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="3" width="6" height="6" rx="1.5"/><rect x="9" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9M12 13v2"/></svg>',
    plug: '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8Z"/></svg>',
    palette:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a9.8 9.8 0 0 1-9.8-10A9.9 9.9 0 0 1 12.2 2c5.4 0 9.6 3.7 9.6 8.3 0 2.7-1.7 4.7-4.2 4.7h-1.8a1.8 1.8 0 0 0-1.8 1.8c0 .9.4 1.4.4 2.1 0 1.7-1.2 3.1-2.4 3.1Z"/></svg>',
    shield:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 4 5.5v6c0 5.3 3.4 9.9 8 11 4.6-1.1 8-5.7 8-11v-6L12 2Z"/></svg>',
    check:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 12 2 2 4-4"/></svg>',
    book: '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></svg>',
    server:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/><circle cx="7" cy="6.5" r="1"/><circle cx="7" cy="17.5" r="1"/></svg>',
    flask:
      '<svg class="icon icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v5.4L4.8 17.6A2 2 0 0 0 6.6 20.5h10.8a2 2 0 0 0 1.8-2.9L14 8.4V3"/></svg>',
    chevronDown:
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  }

  function categoryVisual(entry) {
    var cats = Array.isArray(entry.categories) ? entry.categories : []
    var primary = cats[0] || 'coding'
    if (primary === 'mcp') return { icon: ICONS.plug, tone: 'tone-emerald' }
    if (primary === 'workflow') return { icon: ICONS.workflow, tone: 'tone-amber' }
    if (primary === 'design') return { icon: ICONS.palette, tone: 'tone-rose' }
    if (primary === 'security') return { icon: ICONS.shield, tone: 'tone-amber' }
    if (primary === 'testing') return { icon: ICONS.check, tone: 'tone-emerald' }
    if (primary === 'docs') return { icon: ICONS.book, tone: 'tone-violet' }
    if (primary === 'devops') return { icon: ICONS.server, tone: '' }
    if (primary === 'science') return { icon: ICONS.flask, tone: 'tone-violet' }
    if (entry.firstParty) return { icon: ICONS.sparkles, tone: '' }
    return { icon: ICONS.code, tone: '' }
  }

  function readStorage(key, fallback) {
    try {
      return window.localStorage.getItem(key) || fallback
    } catch (_err) {
      return fallback
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch (_err) {
      // ignore sandbox storage restrictions
    }
  }

  function detectLocale() {
    if (forcedLang === 'zh') return 'zh'
    if (forcedLang === 'en' || forcedLang === 'ja') return 'en'
    var saved = readStorage('dsh_market_locale', '')
    if (saved === 'zh') return 'zh'
    if (saved === 'en' || saved === 'ja') return 'en'
    var nav = (navigator.language || 'zh').toLowerCase()
    return nav.indexOf('zh') === 0 ? 'zh' : 'en'
  }

  function canonicalUrl(raw) {
    return String(raw || '')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '')
      .toLowerCase()
  }

  function validateHttpsUrl(raw) {
    var trimmed = String(raw || '').trim()
    if (!/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) return null
    try {
      var u = new URL(trimmed)
      if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return null
      return trimmed
    } catch (_err) {
      return null
    }
  }

  function validateSha256Hex(raw) {
    var s = String(raw || '')
      .trim()
      .toLowerCase()
    if (!s) return ''
    return /^[0-9a-f]{64}$/.test(s) ? s : null
  }

  function validateVersionStr(raw) {
    var s = String(raw || '').trim()
    if (!s || s.length > 64 || s.indexOf('..') !== -1) return null
    return /^[A-Za-z0-9._+-]+$/.test(s) ? s : null
  }

  function shortSha(sha) {
    return sha && typeof sha === 'string' ? sha.slice(0, 12) : ''
  }

  function pickText(map, locale, fallback) {
    if (!map || typeof map !== 'object') return fallback || ''
    return map[locale] || map.en || map.zh || fallback || ''
  }

  function pickList(map, locale) {
    if (!map || typeof map !== 'object') return []
    return map[locale] || map.en || map.zh || []
  }

  function totalCapCount(entry) {
    var caps = entry.capabilities || {}
    return CAP_KEYS.reduce(function (sum, k) {
      return sum + (Number(caps[k]) || 0)
    }, 0)
  }

  function entryRiskTier(entry) {
    if (entry.riskTier === 'prompt-only' || entry.riskTier === 'remote-mcp' || entry.riskTier === 'local-code') {
      return entry.riskTier
    }
    var caps = entry.capabilities || {}
    if ((Number(caps.hooks) || 0) > 0 || (Number(caps.lsp) || 0) > 0) return 'local-code'
    if ((Number(caps.mcp) || 0) > 0) return 'remote-mcp'
    return 'prompt-only'
  }

  function entryDistribution(entry) {
    if (entry.distribution === 'archive' || entry.distribution === 'git') return entry.distribution
    if (entry.sourceKind === 'archive' || entry.archiveUrl) return 'archive'
    if (
      Array.isArray(entry.versions) &&
      entry.versions.some(function (v) {
        return v && v.archiveUrl
      })
    ) {
      return 'archive'
    }
    return 'git'
  }

  function entryContextTokens(entry) {
    if (typeof entry.contextTokens === 'number' && entry.contextTokens > 0) return entry.contextTokens
    return Math.max(120, Math.round(totalCapCount(entry) * 90))
  }

  function classifyArchivePaths(rawPaths) {
    var cleaned = rawPaths
      .map(function (p) {
        return String(p || '').replace(/\\/g, '/')
      })
      .filter(function (p) {
        return p && !/\/$/.test(p)
      })
    var topDirs = {}
    cleaned.forEach(function (p) {
      var idx = p.indexOf('/')
      if (idx > 0) topDirs[p.slice(0, idx)] = true
    })
    var topKeys = Object.keys(topDirs)
    var unwrapped = cleaned
    if (
      topKeys.length === 1 &&
      cleaned.every(function (p) {
        return p.indexOf(topKeys[0] + '/') === 0
      })
    ) {
      unwrapped = cleaned.map(function (p) {
        return p.slice(topKeys[0].length + 1)
      })
    }

    var hasExact = function (name) {
      return unwrapped.indexOf(name) !== -1
    }
    var starts = function (prefix) {
      return unwrapped.some(function (p) {
        return p.indexOf(prefix) === 0
      })
    }
    var dialect = 'skill-collection'
    if (hasExact('plugin.json') || hasExact('com.deepseek.harness/lsp.json')) dialect = 'agent-plugins'
    else if (hasExact('.claude-plugin/plugin.json') || hasExact('.claude-plugin/marketplace.json')) dialect = 'claude-code'
    else if (hasExact('.codex-plugin/plugin.json')) dialect = 'codex'
    else if (hasExact('.cursor-plugin/plugin.json')) dialect = 'cursor'
    else if (hasExact('.kimi-plugin/plugin.json')) dialect = 'kimi'
    else if (hasExact('.plugin/plugin.json')) dialect = 'universal'
    else if (hasExact('.mcp.json') || hasExact('mcp.json')) dialect = 'mcp'

    var skillSet = {}
    var cmdSet = {}
    var agentSet = {}
    unwrapped.forEach(function (p) {
      var sm = /^(?:.*\/)?skills\/([^/]+)\/SKILL\.md$/i.exec(p)
      if (sm) skillSet[sm[1]] = true
      var cm = /^(?:.*\/)?commands\/([^/]+)\.md$/i.exec(p)
      if (cm) cmdSet[cm[1]] = true
      var am = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
      if (am) agentSet[am[1]] = true
    })

    return {
      dialect: dialect,
      fileCount: unwrapped.length,
      capabilities: {
        skills: Object.keys(skillSet).length,
        commands: Object.keys(cmdSet).length,
        agents: Object.keys(agentSet).length,
        mcp:
          hasExact('.mcp.json') ||
          hasExact('mcp.json') ||
          unwrapped.some(function (p) {
            return /\/mcp\.json$/i.test(p)
          })
            ? 1
            : 0,
        lsp: hasExact('com.deepseek.harness/lsp.json') || hasExact('.lsp.json') || hasExact('lsp.json') ? 1 : 0,
        hooks: starts('hooks/') || hasExact('com.deepseek.harness/hooks/hooks.json') ? 1 : 0
      }
    }
  }

  function sha256HexFromBuffer(buf) {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
      return window.crypto.subtle.digest('SHA-256', buf).then(function (digest) {
        var bytes = new Uint8Array(digest)
        var hex = ''
        for (var i = 0; i < bytes.length; i += 1) {
          hex += ('00' + bytes[i].toString(16)).slice(-2)
        }
        return hex
      })
    }
    return Promise.resolve('')
  }

  function inspectArchiveFile(file) {
    if (!file) return Promise.reject(new Error('No file selected'))
    if (file.size > 256 * 1024 * 1024) return Promise.reject(new Error('File exceeds 256 MiB limit'))
    return file.arrayBuffer().then(function (buf) {
      return sha256HexFromBuffer(buf).then(function (sha256) {
        var bytes = new Uint8Array(buf)
        if (bytes.length < 10) throw new Error('File too small')
        if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
          return { format: 'targz', sha256: sha256, fileCount: 0, dialect: 'auto', capabilities: { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 }, unsafePath: '' }
        }
        var view = new DataView(buf)
        var minOff = Math.max(0, bytes.length - 65557)
        var eocdOff = -1
        for (var pos = bytes.length - 22; pos >= minOff; pos -= 1) {
          if (view.getUint32(pos, true) === 0x06054b50) {
            eocdOff = pos
            break
          }
        }
        if (eocdOff === -1) throw new Error('Not a valid .zip or .tar.gz archive')
        var totalEntries = view.getUint16(eocdOff + 10, true)
        var cdOffset = view.getUint32(eocdOff + 16, true)
        var cursor = cdOffset
        var cap = Math.min(totalEntries, 5000)
        var decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null
        var paths = []
        var unsafePath = ''
        for (var i = 0; i < cap && cursor + 46 <= bytes.length; i += 1) {
          if (view.getUint32(cursor, true) !== 0x02014b50) break
          var nameLen = view.getUint16(cursor + 28, true)
          var extraLen = view.getUint16(cursor + 30, true)
          var commentLen = view.getUint16(cursor + 32, true)
          if (cursor + 46 + nameLen > bytes.length) break
          var nameSlice = bytes.subarray(cursor + 46, cursor + 46 + nameLen)
          var entryName = decoder ? decoder.decode(nameSlice) : String.fromCharCode.apply(null, nameSlice)
          if (!unsafePath && (entryName.indexOf('..') !== -1 || entryName.charAt(0) === '/' || entryName.indexOf('\\') !== -1)) {
            unsafePath = entryName
          }
          paths.push(entryName)
          cursor += 46 + nameLen + extraLen + commentLen
        }
        if (unsafePath) {
          return {
            format: 'zip',
            sha256: sha256,
            unsafePath: unsafePath,
            fileCount: paths.length,
            dialect: 'auto',
            capabilities: { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 }
          }
        }
        var classified = classifyArchivePaths(paths)
        return {
          format: 'zip',
          sha256: sha256,
          unsafePath: '',
          fileCount: classified.fileCount,
          dialect: classified.dialect,
          capabilities: classified.capabilities
        }
      })
    })
  }

  function todayRevision() {
    var d = new Date()
    var y = d.getFullYear()
    var m = ('0' + (d.getMonth() + 1)).slice(-2)
    var day = ('0' + d.getDate()).slice(-2)
    return y + '.' + m + '.' + day + '-01'
  }

  function sanitizeSafeId(raw, fallback) {
    var cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[^a-z0-9]+|-+$/g, '')
      .slice(0, 64)
    return cleaned || fallback || 'source'
  }

  function createDefaultPolicyDraft() {
    return {
      orgId: 'acme-eng',
      orgName: 'Acme Engineering',
      revision: todayRevision(),
      channel: 'stable',
      syncIntervalMinutes: 60,
      managedSources: [
        {
          id: 'dsh-official',
          label: 'DSH Official Plugins',
          kind: 'git',
          url: 'https://github.com/Sivan757/dsh-agent-plugins-market.git',
          branch: 'main',
          pinCommit: '',
          sha256: '',
          locked: true
        }
      ],
      required: [
        {
          sourceId: 'dsh-official',
          pluginId: 'toolkit',
          enforced: true,
          enforcedSurfaces: ['skills', 'hooks']
        }
      ],
      recommended: [
        {
          sourceId: 'dsh-official',
          pluginId: 'engineering',
          note: 'Core engineering workflows and frontend design craft'
        }
      ],
      blocked: [
        {
          pattern: 'untrusted/*',
          reason: 'Block unverified external sources'
        }
      ],
      posture: 'open-baseline',
      governance: {
        allowUserSources: true,
        allowedSourceUrlPrefixesText: '',
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: false
      },
      managedPresets: [
        {
          id: 'team-baseline',
          name: 'Team Baseline',
          plugins: ['dsh-official/toolkit', 'dsh-official/engineering']
        }
      ]
    }
  }

  var curatedEntries = entries.slice()
  var hostedEntries = []

  var state = {
    locale: detectLocale(),
    theme: readStorage('dsh_market_theme', 'auto'),
    dshWebUrl: readStorage('dsh_market_web_url', 'http://localhost:3721'),
    query: '',
    category: 'all',
    sort: 'featured',
    activeStackId: '',
    filterPromptOnly: false,
    filterArchiveOnly: false,
    selectedId: null,
    selectedVersion: '',
    modalOpen: false,
    modalTab: 'recommend',
    recommender: {
      roles: ['coding'],
      promptOnly: false,
      noGit: false,
      maxTokens: 0,
      excludedIds: {}
    },
    policyTab: 'sources',
    policyDraft: createDefaultPolicyDraft(),
    policyLinkUrl: '',
    policyPubkey: '',
    policyNewBlockPattern: '',
    policyNewBlockReason: '',
    policyNewPresetName: '',
    creatorUser: null,
    creatorAuthChecked: false,
    creatorUploading: false,
    hostedPackages: [],
    recPreview: '',
    creatorDraft: { file: null, inspection: null, inspectError: '', packageId: '', version: '1.0.0', description: '', changelog: '' }
  }

  var loggedMisses = {}
  var searchTimer = null
  var missTimer = null
  var toastTimer = null

  function t(key, vars) {
    var dict = I18N[state.locale] || I18N.en || I18N.zh
    var str = dict[key] || I18N.en[key] || key
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]))
      })
    }
    return str
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function safeTrack(eventName, props) {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.track === 'function') {
        window.ToolBay.track(eventName, Object.assign({ lang: state.locale }, props || {}))
      }
    } catch (_err) {
      // ignore offline telemetry
    }
  }

  function recordSearchMiss(query) {
    var trimmed = query.trim()
    if (!trimmed) return
    var dedupKey = state.locale + '::' + trimmed.toLowerCase()
    if (loggedMisses[dedupKey]) return
    loggedMisses[dedupKey] = true
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function') {
        window.ToolBay.table('search_misses').add({
          query: trimmed,
          locale: state.locale,
          ts: new Date().toISOString()
        })
      }
    } catch (_err) {
      // ignore offline
    }
  }

  function showToast(msg) {
    var el = document.getElementById('toast')
    if (!el) return
    el.textContent = msg
    el.classList.add('show')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(function () {
      el.classList.remove('show')
    }, 2400)
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true
        },
        function () {
          return fallbackCopy(text)
        }
      )
    }
    return Promise.resolve(fallbackCopy(text))
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      var ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return !!ok
    } catch (_err) {
      return false
    }
  }

  function applyTheme() {
    var root = document.documentElement
    if (isEmbedDsh) root.setAttribute('data-embed', 'dsh')
    else root.removeAttribute('data-embed')

    if (state.theme === 'dark' || state.theme === 'light') {
      root.setAttribute('data-theme', state.theme)
    } else {
      root.removeAttribute('data-theme')
    }
  }

  function buildSearchHaystack(entry) {
    var parts = [
      entry.name,
      entry.author,
      entry.dialect,
      entryRiskTier(entry),
      entryDistribution(entry),
      (entry.dialects || []).join(' '),
      (entry.categories || []).join(' '),
      (entry.tags || []).join(' '),
      entry.summary && entry.summary.zh,
      entry.summary && entry.summary.en,
      entry.description && entry.description.zh,
      entry.description && entry.description.en
    ]
    if (entry.components) {
      CAP_KEYS.forEach(function (cap) {
        if (Array.isArray(entry.components[cap])) parts.push(entry.components[cap].join(' '))
      })
    }
    CAP_KEYS.forEach(function (cap) {
      if (entry.capabilities && entry.capabilities[cap] > 0) {
        parts.push(cap, I18N.zh.capUnit[cap], I18N.en.capUnit[cap])
      }
    })
    return parts.filter(Boolean).join(' ').toLowerCase()
  }

  var searchIndex = []
  function rebuildSearchIndex() {
    searchIndex = entries.map(function (entry) {
      return { entry: entry, haystack: buildSearchHaystack(entry) }
    })
  }
  function syncMergedEntries() {
    var byId = {}
    var merged = []
    curatedEntries.forEach(function (e) {
      byId[e.id] = true
      merged.push(e)
    })
    hostedEntries.forEach(function (e) {
      if (!byId[e.id]) {
        byId[e.id] = true
        merged.push(e)
      }
    })
    entries = merged
    rebuildSearchIndex()
    renderApp()
    if (state.selectedId) renderDetailModal()
  }
  rebuildSearchIndex()

  function loadLiveCatalogFromKv() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.kv && typeof window.ToolBay.kv.get === 'function') {
        Promise.resolve(window.ToolBay.kv.get('catalog'))
          .then(function (remote) {
            if (!remote || !Array.isArray(remote.entries) || remote.entries.length === 0) return
            curatedEntries = remote.entries
            if (Array.isArray(remote.stacks) && remote.stacks.length > 0) stacks = remote.stacks
            syncMergedEntries()
          })
          .catch(function () {
            // keep bundled fallback
          })
      }
    } catch (_err) {
      // ignore offline
    }
  }

  function mapHostedPackageToEntry(pkg) {
    if (!pkg || !pkg.package_id || !Array.isArray(pkg.versions) || pkg.versions.length === 0) return null
    var latestRel =
      pkg.versions.find(function (v) {
        return v.version === pkg.latest
      }) || pkg.versions[0]
    if (!latestRel || !latestRel.url) return null
    var desc = String(pkg.description || latestRel.changelog || pkg.package_id).trim()
    return {
      id: pkg.package_id,
      name: pkg.package_id,
      author: pkg.owner_name || 'community',
      sourceKind: 'archive',
      distribution: 'archive',
      riskTier: 'prompt-only',
      contextTokens: 210,
      version: pkg.latest || latestRel.version,
      repoUrl: latestRel.url,
      sourceUrl: latestRel.url,
      sha256: latestRel.sha256 || '',
      dialect: 'archive',
      dialects: ['archive'],
      pluginSelector: pkg.package_id,
      categories: ['coding'],
      tags: ['hosted', 'archive'],
      capabilities: { skills: 1, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 },
      updatedAt: String(pkg.updated || latestRel.released_at || '').slice(0, 10),
      featured: false,
      firstParty: false,
      versions: pkg.versions.map(function (v) {
        return {
          version: v.version,
          archiveUrl: v.url,
          sha256: v.sha256 || '',
          releasedAt: String(v.released_at || '').slice(0, 10),
          changelog: v.changelog || ''
        }
      }),
      summary: { zh: desc, en: desc },
      description: { zh: desc, en: desc },
      highlights: { zh: [], en: [] }
    }
  }

  function loadHostedBlobs() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.list === 'function') {
        Promise.resolve(window.ToolBay.blobs.list())
          .then(function (list) {
            if (!Array.isArray(list)) return
            state.hostedPackages = list
            hostedEntries = list.map(mapHostedPackageToEntry).filter(Boolean)
            syncMergedEntries()
            if (state.modalOpen && (state.modalTab === 'creator' || state.modalTab === 'policy')) renderActionModal()
          })
          .catch(function () {
            // ignore offline / unsupported
          })
      }
    } catch (_err) {
      // ignore offline
    }
  }

  function expandTokenAliases(token) {
    var forms = [token]
    ALIAS_GROUPS.forEach(function (group) {
      if (group.indexOf(token) !== -1) {
        group.forEach(function (alias) {
          if (forms.indexOf(alias) === -1) forms.push(alias)
        })
      }
    })
    return forms
  }

  function matchesQuery(item, rawQuery) {
    var trimmed = rawQuery.trim().toLowerCase()
    if (!trimmed) return true
    var tokens = trimmed.split(/\s+/).filter(Boolean)
    return tokens.every(function (tok) {
      return expandTokenAliases(tok).some(function (form) {
        return item.haystack.indexOf(form) !== -1
      })
    })
  }

  function activeStackObj() {
    if (!state.activeStackId) return null
    return (
      stacks.find(function (s) {
        return s.id === state.activeStackId
      }) || null
    )
  }

  function getFilteredEntries() {
    var stack = activeStackObj()
    var stackMap = null
    if (stack && Array.isArray(stack.pluginIds)) {
      stackMap = {}
      stack.pluginIds.forEach(function (id) {
        stackMap[id] = true
      })
    }

    var list = searchIndex
      .filter(function (item) {
        var e = item.entry
        if (stackMap && !stackMap[e.id]) return false
        if (state.category !== 'all' && !(e.categories || []).includes(state.category)) return false
        if (state.filterPromptOnly && entryRiskTier(e) !== 'prompt-only') return false
        if (state.filterArchiveOnly && entryDistribution(e) !== 'archive') return false
        return matchesQuery(item, state.query)
      })
      .map(function (item) {
        return item.entry
      })

    list.sort(function (a, b) {
      if (state.sort === 'recent') return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      if (state.sort === 'lightest') {
        var tokDiff = entryContextTokens(a) - entryContextTokens(b)
        if (tokDiff !== 0) return tokDiff
      }
      if (state.sort === 'capabilities') {
        var diff = totalCapCount(b) - totalCapCount(a)
        if (diff !== 0) return diff
      }
      if (!!a.firstParty !== !!b.firstParty) return a.firstParty ? -1 : 1
      if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1
      return totalCapCount(b) - totalCapCount(a)
    })
    return list
  }

  function buildImportDeepLink(url, pluginSelector, branch, kind, prefix, sha256, version) {
    var params = new URLSearchParams()
    params.set('url', url)
    if (pluginSelector) params.set('plugin', pluginSelector)
    if (branch) params.set('branch', branch)
    if (kind && kind !== 'git') params.set('kind', kind)
    if (version) params.set('version', version)
    if (sha256) params.set('sha256', String(sha256).toLowerCase())
    return (prefix || 'dsh://agent-plugins/import') + '?' + params.toString()
  }

  function buildPolicyDeepLink(policyUrl, pubkey, orgName) {
    var params = new URLSearchParams()
    params.set('url', policyUrl)
    if (pubkey) params.set('pubkey', pubkey)
    if (orgName) params.set('org', orgName)
    return 'dsh://agent-plugins/policy?' + params.toString()
  }

  function buildDshWebImportUrl(baseUrl, hashPart) {
    var cleanBase = String(baseUrl || 'http://localhost:3721')
      .trim()
      .replace(/\/+$/, '')
    if (!/^https?:\/\//i.test(cleanBase)) cleanBase = 'http://localhost:3721'
    return cleanBase + '/' + hashPart
  }

  function versionsForEntry(entry) {
    if (!Array.isArray(entry.versions)) return []
    return entry.versions.filter(function (v) {
      return v && v.version && v.archiveUrl
    })
  }

  function setupCommandsFor(entry, activeRelease) {
    var isArchive = Boolean(activeRelease) || entry.sourceKind === 'archive' || entryDistribution(entry) === 'archive'
    var url = (activeRelease && activeRelease.archiveUrl) || entry.sourceUrl || entry.repoUrl
    var target = entry.pluginSelector || entry.name
    var sha = (activeRelease && activeRelease.sha256) || entry.sha256 || ''
    var ver = (activeRelease && activeRelease.version) || entry.version || ''
    var kind = isArchive ? 'archive' : 'git'
    var branch = isArchive ? '' : entry.branch || ''
    var dshLink = buildImportDeepLink(url, entry.pluginSelector || '', branch, isArchive ? 'archive' : '', 'dsh://agent-plugins/import', sha, ver)
    var hashPart = buildImportDeepLink(url, entry.pluginSelector || '', branch, isArchive ? 'archive' : '', '#/agent-plugins/import', sha, ver)
    var cliSteps = [
      '# 1. Install dsh-agent-plugins-market (if not installed)',
      'dsh plugin --profile default add dsh-agent-plugins-market',
      '# 2. In DSH Settings -> Agent Plugins -> Add Source, paste:',
      url,
      isArchive && sha ? '# SHA-256: ' + sha : '',
      '# 3. Install plugin: ' + target
    ]
      .filter(Boolean)
      .join('\n')

    var chatPrompt =
      state.locale === 'zh' ? '\u8bf7\u5e2e\u6211\u6dfb\u52a0\u6765\u6e90 ' + url + ' \u5e76\u5b89\u88c5 ' + target : 'Please add source ' + url + ' and install ' + target

    return {
      url: url,
      kind: kind,
      branch: branch,
      sha256: sha,
      version: ver,
      dshLink: dshLink,
      hashPart: hashPart,
      cli: cliSteps,
      chat: chatPrompt
    }
  }

  function triggerEmbedImport(entry, cmds) {
    if (!isEmbedDsh) return false
    window.parent.postMessage(
      {
        type: 'dsh-market:import',
        url: cmds.url,
        kind: cmds.kind,
        plugin: entry.pluginSelector || entry.name,
        branch: cmds.branch || undefined,
        sha256: cmds.sha256 || undefined,
        version: cmds.version || undefined
      },
      '*'
    )
    safeTrack('one_click_import', { plugin: entry.id, mode: 'embed', kind: cmds.kind })
    showToast(t('embedSentToast'))
    return true
  }

  function riskBadgeHtml(entry) {
    var tier = entryRiskTier(entry)
    var label = tier === 'local-code' ? t('riskLocalCode') : tier === 'remote-mcp' ? t('riskRemoteMcp') : t('riskPromptOnly')
    return '<span class="signal-chip risk-' + esc(tier) + '">' + esc(label) + '</span>'
  }

  function cardSignalsHtml(entry) {
    var tok = entryContextTokens(entry)
    var dist = entryDistribution(entry)
    var html = '<span class="signal-chip tok-chip">' + esc(t('tokBadge', { tokens: tok })) + '</span>' + riskBadgeHtml(entry)
    if (dist === 'archive') {
      html += '<span class="signal-chip zip-chip">' + esc(t('zipBadge')) + '</span>'
    }
    return html
  }

  function cardMetaSummary(entry) {
    var dict = I18N[state.locale] || I18N.en
    var caps = entry.capabilities || {}
    var chunks = []
    if ((Number(caps.skills) || 0) > 0) chunks.push(Number(caps.skills) + ' ' + dict.capUnit.skills)
    if ((Number(caps.mcp) || 0) > 0) chunks.push(Number(caps.mcp) + ' ' + dict.capUnit.mcp)
    if (chunks.length < 2 && (Number(caps.commands) || 0) > 0) chunks.push(Number(caps.commands) + ' ' + dict.capUnit.commands)
    if (chunks.length < 2 && (Number(caps.agents) || 0) > 0) chunks.push(Number(caps.agents) + ' ' + dict.capUnit.agents)
    return chunks.join(' · ') || entry.dialect
  }

  function resolvePluginSourceRef(entry) {
    var isOfficial = Boolean(entry.firstParty) || canonicalUrl(entry.sourceUrl || entry.repoUrl).indexOf('sivan757/dsh-agent-plugins-market') !== -1
    var pluginId = entry.pluginSelector || entry.name
    if (isOfficial) {
      return {
        sourceId: 'dsh-official',
        pluginId: pluginId,
        source: {
          id: 'dsh-official',
          label: 'DSH Official Plugins',
          kind: 'git',
          url: 'https://github.com/Sivan757/dsh-agent-plugins-market.git',
          branch: 'main',
          pinCommit: '',
          sha256: '',
          locked: true
        }
      }
    }
    var srcId = sanitizeSafeId(entry.id, 'community-src')
    var dist = entryDistribution(entry)
    var latestRel = versionsForEntry(entry)[0] || null
    var rawUrl = (latestRel && latestRel.archiveUrl) || entry.sourceUrl || entry.repoUrl
    var sha = (latestRel && latestRel.sha256) || entry.sha256 || ''
    return {
      sourceId: srcId,
      pluginId: pluginId,
      source:
        dist === 'archive'
          ? {
              id: srcId,
              label: entry.name,
              kind: 'archive',
              url: rawUrl,
              branch: '',
              pinCommit: '',
              sha256: sha,
              locked: true
            }
          : {
              id: srcId,
              label: entry.name,
              kind: 'git',
              url: /\.git$/i.test(rawUrl) ? rawUrl : rawUrl.replace(/\/+$/, '') + '.git',
              branch: entry.branch || 'main',
              pinCommit: '',
              sha256: '',
              locked: true
            }
    }
  }

  function addEntryToPolicyDraft(entry) {
    var ref = resolvePluginSourceRef(entry)
    var draft = state.policyDraft
    var hasSource = draft.managedSources.some(function (s) {
      return s.id === ref.sourceId
    })
    if (!hasSource) draft.managedSources.push(ref.source)
    var existsExt =
      draft.required.some(function (r) {
        return r.sourceId === ref.sourceId && r.pluginId === ref.pluginId
      }) ||
      draft.recommended.some(function (r) {
        return r.sourceId === ref.sourceId && r.pluginId === ref.pluginId
      })
    if (!existsExt) {
      draft.recommended.push({
        sourceId: ref.sourceId,
        pluginId: ref.pluginId,
        note: pickText(entry.summary, state.locale, entry.name)
      })
    }
  }

  function seedPolicyFromPlugins(pluginIds, presetName, presetId) {
    var draft = state.policyDraft
    var sourceMap = {}
    draft.managedSources.forEach(function (s) {
      sourceMap[s.id] = s
    })

    var newRequired = []
    var newRecommended = []
    var qualified = []

    pluginIds.forEach(function (id) {
      var entry = entries.find(function (e) {
        return e.id === id
      })
      if (!entry) return
      var ref = resolvePluginSourceRef(entry)
      if (!sourceMap[ref.sourceId]) {
        sourceMap[ref.sourceId] = ref.source
        draft.managedSources.push(ref.source)
      }
      var refStr = ref.sourceId + '/' + ref.pluginId
      if (qualified.indexOf(refStr) === -1) qualified.push(refStr)
      if (entry.firstParty) {
        newRequired.push({
          sourceId: ref.sourceId,
          pluginId: ref.pluginId,
          enforced: true,
          enforcedSurfaces: ['skills']
        })
      } else {
        newRecommended.push({
          sourceId: ref.sourceId,
          pluginId: ref.pluginId,
          note: pickText(entry.summary, state.locale, entry.name).slice(0, 120)
        })
      }
    })

    if (newRequired.length > 0) draft.required = newRequired
    if (newRecommended.length > 0) draft.recommended = newRecommended

    var pid = sanitizeSafeId(presetId || presetName, 'team-stack')
    var pname = String(presetName || 'Team Stack').slice(0, 80)
    var existingIdx = -1
    draft.managedPresets.forEach(function (p, idx) {
      if (p.id === pid) existingIdx = idx
    })
    var presetObj = { id: pid, name: pname, plugins: qualified }
    if (existingIdx >= 0) draft.managedPresets[existingIdx] = presetObj
    else draft.managedPresets.unshift(presetObj)

    state.policyTab = 'export'
    openModal('policy')
  }

  function buildEnterprisePolicyDocument(draft) {
    var prefixes = String((draft.governance && draft.governance.allowedSourceUrlPrefixesText) || '')
      .split(/\r?\n|,/)
      .map(function (x) {
        return x.trim()
      })
      .filter(Boolean)

    var interval = Number(draft.syncIntervalMinutes)
    if (!Number.isFinite(interval)) interval = 60
    interval = Math.min(1440, Math.max(5, Math.round(interval)))

    var sources = (draft.managedSources || []).map(function (s) {
      var obj = {
        id: String(s.id || '').trim(),
        kind: s.kind === 'archive' ? 'archive' : 'git',
        url: String(s.url || '').trim(),
        locked: s.locked !== false
      }
      var lbl = String(s.label || '').trim()
      if (lbl) obj.label = lbl
      if (obj.kind === 'git') {
        var br = String(s.branch || '').trim()
        var pin = String(s.pinCommit || '')
          .trim()
          .toLowerCase()
        if (br) obj.branch = br
        if (pin) obj.pinCommit = pin
      } else {
        var sha = String(s.sha256 || '')
          .trim()
          .toLowerCase()
        if (sha) obj.sha256 = sha
      }
      return obj
    })

    var required = (draft.required || []).map(function (r) {
      var item = {
        sourceId: String(r.sourceId || '').trim(),
        pluginId: String(r.pluginId || '').trim(),
        enforced: r.enforced !== false
      }
      if (Array.isArray(r.enforcedSurfaces) && r.enforcedSurfaces.length > 0) {
        item.enforcedSurfaces = r.enforcedSurfaces.slice()
      }
      return item
    })

    var recommended = (draft.recommended || []).map(function (r) {
      var item = {
        sourceId: String(r.sourceId || '').trim(),
        pluginId: String(r.pluginId || '').trim()
      }
      var note = String(r.note || '').trim()
      if (note) item.note = note
      return item
    })

    var blocked = (draft.blocked || []).map(function (b) {
      var item = { pattern: String(b.pattern || '').trim() }
      var reason = String(b.reason || '').trim()
      if (reason) item.reason = reason
      return item
    })

    var presets = (draft.managedPresets || []).map(function (p) {
      return {
        id: String(p.id || '').trim(),
        name: String(p.name || '').trim(),
        plugins: Array.isArray(p.plugins) ? p.plugins.slice() : []
      }
    })

    return {
      schemaVersion: '1.0.0',
      orgId: String(draft.orgId || '').trim(),
      orgName: String(draft.orgName || '').trim(),
      revision: String(draft.revision || '').trim(),
      channel: draft.channel === 'canary' ? 'canary' : 'stable',
      syncIntervalMinutes: interval,
      managedSources: sources,
      extensions: {
        required: required,
        recommended: recommended,
        blocked: blocked
      },
      governance: {
        allowUserSources: !!(draft.governance && draft.governance.allowUserSources),
        allowedSourceUrlPrefixes: prefixes,
        allowExternalHooks: !!(draft.governance && draft.governance.allowExternalHooks),
        allowExternalStdioMcp: !!(draft.governance && draft.governance.allowExternalStdioMcp),
        allowHttpArchives: !!(draft.governance && draft.governance.allowHttpArchives)
      },
      managedPresets: presets
    }
  }

  function validatePolicyDocument(doc) {
    var errs = []
    var SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
    var SAFE_PLUGIN_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/
    if (!SAFE_ID_RE.test(doc.orgId) || doc.orgId.indexOf('..') !== -1) errs.push('orgId')
    if (!doc.orgName) errs.push('orgName')
    if (!doc.revision) errs.push('revision')

    var seenSrc = {}
    doc.managedSources.forEach(function (s, idx) {
      if (!SAFE_ID_RE.test(s.id) || s.id.indexOf('..') !== -1) errs.push('source[' + idx + '].id')
      if (seenSrc[s.id]) errs.push('duplicate source: ' + s.id)
      seenSrc[s.id] = true
      if (!s.url || s.url.indexOf('..') !== -1) {
        errs.push('source[' + idx + '].url')
      } else if (s.kind === 'archive') {
        var allowHttp = doc.governance.allowHttpArchives
        var protoOk = /^https:\/\//i.test(s.url) || (allowHttp && /^http:\/\//i.test(s.url))
        var extOk = /\.(zip|tar\.gz|tgz|tar)(\?.*)?$/i.test(s.url)
        if (!protoOk || !extOk) errs.push('source[' + idx + '] archive URL')
        if (s.sha256 && !/^[0-9a-f]{64}$/i.test(s.sha256)) errs.push('source[' + idx + '].sha256')
      } else {
        var gitOk = /^https:\/\//i.test(s.url) || /^ssh:\/\//i.test(s.url) || /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/.test(s.url)
        if (!gitOk) errs.push('source[' + idx + '] git URL')
        if (s.pinCommit && !/^[0-9a-f]{7,64}$/i.test(s.pinCommit)) errs.push('source[' + idx + '].pinCommit')
      }
    })

    doc.extensions.required.concat(doc.extensions.recommended).forEach(function (ext, idx) {
      if (!SAFE_ID_RE.test(ext.sourceId) || !SAFE_PLUGIN_RE.test(ext.pluginId)) {
        errs.push('extension[' + idx + ']')
      }
    })
    doc.extensions.blocked.forEach(function (b, idx) {
      if (!b.pattern) errs.push('blocked[' + idx + ']')
    })
    doc.managedPresets.forEach(function (p, idx) {
      if (!SAFE_ID_RE.test(p.id) || !p.name) errs.push('preset[' + idx + ']')
    })

    return { ok: errs.length === 0, errors: errs }
  }

  function renderResults(filtered) {
    var container = document.getElementById('results-region')
    if (!container) return
    var countEl = document.getElementById('count-label')
    if (countEl) countEl.textContent = t('countLabel', { shown: filtered.length })

    if (filtered.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
        '<h2>' +
        esc(t('emptyTitle')) +
        '</h2>' +
        '<p>' +
        esc(t('emptyBody')) +
        '</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-primary" id="empty-reset-btn">' +
        esc(t('resetBtn')) +
        '</button>' +
        '<button type="button" class="btn" id="empty-recommend-btn">' +
        esc(t('recommendBtn')) +
        '</button>' +
        '</div></div>'
      var resetBtn = document.getElementById('empty-reset-btn')
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          state.query = ''
          state.category = 'all'
          state.activeStackId = ''
          state.filterPromptOnly = false
          state.filterArchiveOnly = false
          safeTrack('filter', { by: 'reset' })
          renderApp()
        })
      }
      var recBtn = document.getElementById('empty-recommend-btn')
      if (recBtn) {
        recBtn.addEventListener('click', function () {
          openModal('recommend')
        })
      }
      return
    }

    var html = '<div class="grid">'
    filtered.forEach(function (entry) {
      var vis = categoryVisual(entry)
      var summary = pickText(entry.summary, state.locale, '')
      var verified = entry.firstParty ? '<span title="' + esc(t('officialAria')) + '">' + ICONS.verified + '</span>' : ''
      var quickIcon = isEmbedDsh ? ICONS.download : ICONS.copy
      var quickLabel = isEmbedDsh ? t('embedInstallBtn') : t('copyPromptShort')
      html +=
        '<article class="card" data-plugin-id="' +
        esc(entry.id) +
        '" tabindex="0">' +
        '<div class="card-head">' +
        '<div class="card-icon ' +
        esc(vis.tone) +
        '">' +
        vis.icon +
        '</div>' +
        '<div class="card-title-wrap">' +
        '<div class="card-title-row"><h2 class="card-title">' +
        esc(entry.name) +
        '</h2>' +
        verified +
        '</div>' +
        '<div class="card-author">' +
        esc(entry.author) +
        '</div></div></div>' +
        '<div class="card-signals">' +
        cardSignalsHtml(entry) +
        '</div>' +
        '<p class="card-summary">' +
        esc(summary) +
        '</p>' +
        '<div class="card-foot">' +
        '<span class="card-meta">' +
        esc(cardMetaSummary(entry)) +
        '</span>' +
        '<button type="button" class="quick-btn" data-quick-id="' +
        esc(entry.id) +
        '">' +
        quickIcon +
        '<span>' +
        esc(quickLabel) +
        '</span></button>' +
        '</div></article>'
    })
    html += '</div>'
    container.innerHTML = html

    container.querySelectorAll('.card').forEach(function (card) {
      card.addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest('button')) return
        openDetail(card.getAttribute('data-plugin-id'))
      })
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          openDetail(card.getAttribute('data-plugin-id'))
        }
      })
    })

    container.querySelectorAll('.quick-btn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation()
        var id = btn.getAttribute('data-quick-id')
        var found = entries.find(function (x) {
          return x.id === id
        })
        if (!found) return
        var cmds = setupCommandsFor(found, versionsForEntry(found)[0] || null)
        if (isEmbedDsh) {
          triggerEmbedImport(found, cmds)
          return
        }
        safeTrack('one_click_import', { plugin: found.id, mode: 'chat_quick', kind: cmds.kind })
        copyText(cmds.chat).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function updateResults() {
    var filtered = getFilteredEntries()
    renderResults(filtered)
    if (missTimer) clearTimeout(missTimer)
    if (state.query.trim() !== '' && filtered.length === 0) {
      var q = state.query
      missTimer = setTimeout(function () {
        recordSearchMiss(q)
      }, 900)
    }
  }

  function renderStacksSection() {
    if (!stacks || stacks.length === 0) return ''
    var activeStack = activeStackObj()
    var actionsHtml = ''
    if (activeStack) {
      actionsHtml += '<button type="button" class="btn btn-sm" id="clear-stack-btn">' + esc(t('stackClearBtn')) + '</button>'
      actionsHtml += '<button type="button" class="btn btn-sm btn-primary" id="stack-to-policy-btn">' + esc(t('stackToPolicyBtn')) + '</button>'
    } else {
      actionsHtml += '<button type="button" class="btn btn-sm" id="stacks-wizard-btn">' + esc(t('stackWizardBtn')) + '</button>'
      actionsHtml += '<button type="button" class="btn btn-sm" id="stacks-policy-btn">' + esc(t('policyNav')) + '</button>'
    }

    var cardsHtml = stacks
      .map(function (st) {
        var isActive = state.activeStackId === st.id
        var count = Array.isArray(st.pluginIds) ? st.pluginIds.length : 0
        var tok = Number(st.totalTokens) || 0
        return (
          '<button type="button" class="stack-card' +
          (isActive ? ' active' : '') +
          '" data-stack-id="' +
          esc(st.id) +
          '">' +
          '<div class="stack-top">' +
          '<span class="stack-name">' +
          esc(pickText(st.name, state.locale, st.id)) +
          '</span>' +
          '<span class="stack-badge">' +
          esc(pickText(st.badge, state.locale, '')) +
          '</span>' +
          '</div>' +
          '<div class="stack-tagline">' +
          esc(pickText(st.tagline, state.locale, '')) +
          '</div>' +
          '<div class="stack-meta">' +
          esc(t('stackMetaFmt', { count: count, tokens: tok })) +
          '</div></button>'
        )
      })
      .join('')

    return (
      '<section class="stacks-section" aria-label="' +
      esc(t('stacksHeading')) +
      '">' +
      '<div class="stacks-head">' +
      '<div class="stacks-title-group"><h2 class="stacks-heading">' +
      esc(t('stacksHeading')) +
      '</h2><span class="stacks-sub">' +
      esc(t('stacksSub')) +
      '</span></div>' +
      '<div class="stacks-actions">' +
      actionsHtml +
      '</div></div>' +
      '<div class="stacks-grid">' +
      cardsHtml +
      '</div></section>'
    )
  }

  function renderApp() {
    document.title = t('pageTitle')
    document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en'
    applyTheme()

    var dict = I18N[state.locale] || I18N.en
    var themeIcon = state.theme === 'dark' ? ICONS.sun : ICONS.moon

    var tabsHtml = CAT_KEYS.map(function (k) {
      return '<button type="button" class="cat-tab' + (state.category === k ? ' active' : '') + '" data-cat="' + esc(k) + '">' + esc(dict.cats[k]) + '</button>'
    }).join('')

    var langBtnHtml =
      '<button type="button" id="lang-toggle" class="lang-toggle" aria-label="' +
      esc(t('langAria')) +
      '">' +
      '<span class="' +
      (state.locale === 'zh' ? 'lang-active' : '') +
      '">中文</span>' +
      '<span>/</span>' +
      '<span class="' +
      (state.locale === 'en' ? 'lang-active' : '') +
      '">EN</span>' +
      '</button>'

    var filterBarHtml =
      '<div class="filter-bar">' +
      '<div class="filter-pills">' +
      '<button type="button" id="pill-prompt-only" class="filter-pill' +
      (state.filterPromptOnly ? ' active' : '') +
      '" aria-pressed="' +
      (state.filterPromptOnly ? 'true' : 'false') +
      '">' +
      esc(t('filterPromptOnly')) +
      '</button>' +
      '<button type="button" id="pill-archive-only" class="filter-pill' +
      (state.filterArchiveOnly ? ' active' : '') +
      '" aria-pressed="' +
      (state.filterArchiveOnly ? 'true' : 'false') +
      '">' +
      esc(t('filterArchiveOnly')) +
      '</button>' +
      '</div></div>'

    var appEl = document.getElementById('app')
    appEl.innerHTML =
      '<header class="topbar"><div class="topbar-inner">' +
      '<div class="brand"><span class="brand-icon" aria-hidden="true">DSH</span><h1>' +
      esc(t('brandTitle')) +
      '</h1></div>' +
      '<div class="search-wrap">' +
      ICONS.search +
      '<input id="search-input" class="search-input" type="search" value="' +
      esc(state.query) +
      '" placeholder="' +
      esc(t('searchPlaceholder')) +
      '" />' +
      (state.query ? '<button type="button" class="search-clear" id="search-clear-btn" aria-label="' + esc(t('clearSearch')) + '">' + ICONS.close + '</button>' : '') +
      '</div>' +
      '<nav class="topbar-nav">' +
      '<button type="button" class="nav-link" id="open-recommender-btn">' +
      esc(t('recommenderNav')) +
      '</button>' +
      '<button type="button" class="nav-link nav-accent" id="open-policy-btn">' +
      esc(t('policyNav')) +
      '</button>' +
      '<button type="button" class="nav-link nav-secondary" id="open-recommend-btn">' +
      esc(t('recommendBtn')) +
      '</button>' +
      '<button type="button" class="nav-link nav-secondary" id="open-creator-btn">' +
      esc(t('creatorBtn')) +
      '</button>' +
      '</nav>' +
      '<div class="topbar-utils">' +
      '<button type="button" class="icon-btn" id="theme-btn" aria-label="' +
      esc(t('themeAria')) +
      '" title="' +
      esc(t('themeAria')) +
      '">' +
      themeIcon +
      '</button>' +
      langBtnHtml +
      '</div></div></header>' +
      '<div class="main-container">' +
      renderStacksSection() +
      filterBarHtml +
      '<div class="toolbar">' +
      '<div class="cat-tabs" role="tablist">' +
      tabsHtml +
      '</div>' +
      '<div class="toolbar-right">' +
      '<span id="count-label" class="count-label"></span>' +
      '<select id="sort-select" class="sort-select">' +
      '<option value="featured"' +
      (state.sort === 'featured' ? ' selected' : '') +
      '>' +
      esc(t('sortFeatured')) +
      '</option>' +
      '<option value="recent"' +
      (state.sort === 'recent' ? ' selected' : '') +
      '>' +
      esc(t('sortRecent')) +
      '</option>' +
      '<option value="capabilities"' +
      (state.sort === 'capabilities' ? ' selected' : '') +
      '>' +
      esc(t('sortCapabilities')) +
      '</option>' +
      '<option value="lightest"' +
      (state.sort === 'lightest' ? ' selected' : '') +
      '>' +
      esc(t('sortLightest')) +
      '</option></select></div></div>' +
      '<main id="results-region"></main></div>' +
      '<footer class="footer">' +
      '<span>' +
      esc(t('footerNote', { count: entries.length })) +
      '</span>' +
      '<div class="footer-links">' +
      '<button type="button" class="footer-link-btn" id="footer-recommender-btn">' +
      esc(t('recommenderNav')) +
      '</button>' +
      '<button type="button" class="footer-link-btn" id="footer-policy-btn">' +
      esc(t('policyNav')) +
      '</button>' +
      '<button type="button" class="footer-link-btn" id="footer-recommend-btn">' +
      esc(t('recommendBtn')) +
      '</button>' +
      '<button type="button" class="footer-link-btn" id="footer-feedback-btn">' +
      esc(t('feedbackTitle')) +
      '</button></div></footer>'

    bindControls()
    updateResults()
  }

  function bindControls() {
    var langToggle = document.getElementById('lang-toggle')
    if (langToggle) {
      langToggle.addEventListener('click', function () {
        state.locale = state.locale === 'zh' ? 'en' : 'zh'
        writeStorage('dsh_market_locale', state.locale)
        renderApp()
        if (state.selectedId) renderDetailModal()
        if (state.modalOpen) renderActionModal()
      })
    }

    var themeBtn = document.getElementById('theme-btn')
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var isDark = state.theme === 'dark' || (state.theme === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
        state.theme = isDark ? 'light' : 'dark'
        writeStorage('dsh_market_theme', state.theme)
        renderApp()
      })
    }

    var openRecommender = function () {
      openModal('recommender')
    }
    var openPolicy = function () {
      openModal('policy')
    }

    var recWizBtn = document.getElementById('open-recommender-btn')
    if (recWizBtn) recWizBtn.addEventListener('click', openRecommender)
    var stacksWizBtn = document.getElementById('stacks-wizard-btn')
    if (stacksWizBtn) stacksWizBtn.addEventListener('click', openRecommender)
    var footerWizBtn = document.getElementById('footer-recommender-btn')
    if (footerWizBtn) footerWizBtn.addEventListener('click', openRecommender)

    var policyBtn = document.getElementById('open-policy-btn')
    if (policyBtn) policyBtn.addEventListener('click', openPolicy)
    var stacksPolBtn = document.getElementById('stacks-policy-btn')
    if (stacksPolBtn) stacksPolBtn.addEventListener('click', openPolicy)
    var footerPolBtn = document.getElementById('footer-policy-btn')
    if (footerPolBtn) footerPolBtn.addEventListener('click', openPolicy)

    var clearStackBtn = document.getElementById('clear-stack-btn')
    if (clearStackBtn) {
      clearStackBtn.addEventListener('click', function () {
        state.activeStackId = ''
        renderApp()
      })
    }

    var stackToPolicyBtn = document.getElementById('stack-to-policy-btn')
    if (stackToPolicyBtn) {
      stackToPolicyBtn.addEventListener('click', function () {
        var st = activeStackObj()
        if (!st) return
        safeTrack('stack_to_policy', { stack: st.id })
        seedPolicyFromPlugins(st.pluginIds || [], pickText(st.name, state.locale, st.id), st.id)
      })
    }

    document.querySelectorAll('.stack-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var sid = card.getAttribute('data-stack-id') || ''
        state.activeStackId = state.activeStackId === sid ? '' : sid
        if (state.activeStackId) state.category = 'all'
        safeTrack('filter', { by: 'stack', value: state.activeStackId || 'clear' })
        renderApp()
      })
    })

    var pillPrompt = document.getElementById('pill-prompt-only')
    if (pillPrompt) {
      pillPrompt.addEventListener('click', function () {
        state.filterPromptOnly = !state.filterPromptOnly
        safeTrack('filter', { by: 'prompt_only', value: String(state.filterPromptOnly) })
        renderApp()
      })
    }

    var pillArchive = document.getElementById('pill-archive-only')
    if (pillArchive) {
      pillArchive.addEventListener('click', function () {
        state.filterArchiveOnly = !state.filterArchiveOnly
        safeTrack('filter', { by: 'archive_only', value: String(state.filterArchiveOnly) })
        renderApp()
      })
    }

    var recBtn = document.getElementById('open-recommend-btn')
    if (recBtn)
      recBtn.addEventListener('click', function () {
        openModal('recommend')
      })
    var footerRec = document.getElementById('footer-recommend-btn')
    if (footerRec)
      footerRec.addEventListener('click', function () {
        openModal('recommend')
      })
    var creatorBtn = document.getElementById('open-creator-btn')
    if (creatorBtn)
      creatorBtn.addEventListener('click', function () {
        openModal('creator')
      })
    var footerFb = document.getElementById('footer-feedback-btn')
    if (footerFb)
      footerFb.addEventListener('click', function () {
        openModal('feedback')
      })

    var searchInput = document.getElementById('search-input')
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.query = searchInput.value
        if (searchTimer) clearTimeout(searchTimer)
        searchTimer = setTimeout(function () {
          if (state.query.trim()) safeTrack('search', { len: String(state.query.trim().length) })
        }, 450)
        updateResults()
      })
    }

    var clearBtn = document.getElementById('search-clear-btn')
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        state.query = ''
        renderApp()
      })
    }

    var sortSelect = document.getElementById('sort-select')
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        state.sort = sortSelect.value
        safeTrack('filter', { by: 'sort', value: state.sort })
        updateResults()
      })
    }

    document.querySelectorAll('.cat-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.category = tab.getAttribute('data-cat')
        document.querySelectorAll('.cat-tab').forEach(function (c) {
          c.classList.toggle('active', c.getAttribute('data-cat') === state.category)
        })
        safeTrack('filter', { by: 'category', value: String(state.category || '') })
        updateResults()
      })
    })
  }

  function openDetail(id) {
    state.selectedId = id
    state.selectedVersion = ''
    safeTrack('open_detail', { plugin: id })
    renderDetailModal()
  }

  function closeDetail() {
    state.selectedId = null
    var modal = document.getElementById('detail-modal')
    if (modal) {
      modal.classList.remove('open')
      modal.innerHTML = ''
    }
  }

  function renderDetailModal() {
    var modal = document.getElementById('detail-modal')
    if (!modal || !state.selectedId) return
    var entry = entries.find(function (x) {
      return x.id === state.selectedId
    })
    if (!entry) return

    var dict = I18N[state.locale] || I18N.en
    var vis = categoryVisual(entry)
    var desc = pickText(entry.description, state.locale, pickText(entry.summary, state.locale, ''))
    var highlights = pickList(entry.highlights, state.locale)
    var caps = entry.capabilities || {}
    var versions = versionsForEntry(entry)
    var activeRelease =
      versions.find(function (v) {
        return v.version === state.selectedVersion
      }) ||
      versions[0] ||
      null
    if (activeRelease && state.selectedVersion !== activeRelease.version) state.selectedVersion = activeRelease.version
    var cmds = setupCommandsFor(entry, activeRelease)
    var isArchive = Boolean(activeRelease) || entry.sourceKind === 'archive' || entryDistribution(entry) === 'archive'

    var tier = entryRiskTier(entry)
    var riskExplain = tier === 'local-code' ? t('riskExplainLocalCode') : tier === 'remote-mcp' ? t('riskExplainRemoteMcp') : t('riskExplainPromptOnly')
    var distChip = isArchive ? '<span class="signal-chip zip-chip">' + esc(t('zipBadge')) + '</span>' : '<span class="signal-chip tok-chip">' + esc(t('gitBadge')) + '</span>'

    var trustBoxHtml =
      '<div class="trust-detail-box">' +
      '<div class="trust-detail-row">' +
      '<span class="signal-chip tok-chip">' +
      esc(t('tokBadge', { tokens: entryContextTokens(entry) })) +
      '</span>' +
      riskBadgeHtml(entry) +
      distChip +
      '</div>' +
      '<p class="trust-explain">' +
      esc(riskExplain) +
      '</p>' +
      '</div>'

    var includeRows = CAP_KEYS.filter(function (k) {
      return (Number(caps[k]) || 0) > 0
    })
      .map(function (k) {
        var icon = k === 'mcp' ? ICONS.plug : k === 'commands' ? ICONS.code : k === 'agents' ? ICONS.sparkles : ICONS.check
        return '<div class="include-item">' + icon + '<span>' + Number(caps[k]) + ' ' + esc(dict.capUnit[k]) + '</span></div>'
      })
      .join('')

    var compRows = ''
    if (entry.components) {
      var groups = CAP_KEYS.filter(function (k) {
        return Array.isArray(entry.components[k]) && entry.components[k].length > 0
      }).map(function (k) {
        return '<div class="tech-row"><div class="tech-row-head"><span>' + esc(dict.capUnit[k]) + '</span><span>' + esc(entry.components[k].join(', ')) + '</span></div></div>'
      })
      if (groups.length > 0) {
        compRows =
          '<details class="disclosure"><summary><span>' +
          esc(t('viewComponents')) +
          '</span>' +
          ICONS.chevronDown +
          '</summary><div class="disclosure-body">' +
          groups.join('') +
          '</div></details>'
      }
    }

    var highlightsHtml =
      highlights.length > 0
        ? '<div class="modal-section"><h3>' +
          esc(t('highlightsTitle')) +
          '</h3><ul class="highlights-list">' +
          highlights
            .map(function (h) {
              return '<li>' + esc(h) + '</li>'
            })
            .join('') +
          '</ul></div>'
        : ''

    var versionBlock = ''
    if (versions.length > 0) {
      var opts = versions
        .map(function (v) {
          return (
            '<option value="' +
            esc(v.version) +
            '"' +
            (activeRelease && activeRelease.version === v.version ? ' selected' : '') +
            '>v' +
            esc(v.version) +
            (v.releasedAt ? ' · ' + esc(v.releasedAt) : '') +
            '</option>'
          )
        })
        .join('')
      versionBlock =
        '<div class="tech-row"><div class="tech-row-head"><span>' +
        esc(t('versionLabel')) +
        '</span><select id="detail-version-select" class="sort-select">' +
        opts +
        '</select></div></div>'
    }

    var verified = entry.firstParty ? ICONS.verified : ''
    var primaryBtnLabel = isEmbedDsh ? t('embedInstallBtn') : t('copyPromptBtn')
    var primaryBtnIcon = isEmbedDsh ? ICONS.download : ICONS.copy

    modal.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<div class="modal-title-group">' +
      '<div class="modal-icon ' +
      esc(vis.tone) +
      '">' +
      vis.icon +
      '</div>' +
      '<div><div class="card-title-row"><h2 id="detail-title">' +
      esc(entry.name) +
      '</h2>' +
      verified +
      '</div><p class="modal-sub">' +
      esc(entry.author) +
      (entry.updatedAt ? ' · ' + esc(entry.updatedAt) : '') +
      '</p></div></div>' +
      '<button type="button" class="icon-btn" id="detail-close-btn" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div>' +
      '<p class="modal-desc">' +
      esc(desc) +
      '</p>' +
      trustBoxHtml +
      '<div class="primary-action-box">' +
      '<div class="primary-action-row">' +
      '<button type="button" class="btn btn-primary" id="detail-primary-btn">' +
      primaryBtnIcon +
      '<span>' +
      esc(primaryBtnLabel) +
      '</span></button>' +
      '<a class="btn" href="' +
      esc(isArchive && activeRelease ? activeRelease.archiveUrl : entry.repoUrl) +
      '" target="_blank" rel="noopener noreferrer">' +
      ICONS.external +
      '<span>' +
      esc(isArchive ? t('downloadArchive') : t('repoLink')) +
      '</span></a>' +
      '<button type="button" class="btn" id="detail-add-policy-btn">' +
      esc(t('addToPolicyBtn')) +
      '</button>' +
      '</div>' +
      (isEmbedDsh ? '' : '<p class="primary-hint">' + esc(t('copyPromptHint')) + '</p>') +
      '</div>' +
      (includeRows ? '<div class="modal-section"><h3>' + esc(t('whatsIncluded')) + '</h3><div class="include-list">' + includeRows + '</div>' + compRows + '</div>' : '') +
      highlightsHtml +
      '<details class="disclosure"><summary><span>' +
      esc(t('moreInstallTitle')) +
      '</span>' +
      ICONS.chevronDown +
      '</summary><div class="disclosure-body">' +
      versionBlock +
      '<div class="tech-row"><div class="tech-row-head"><span>' +
      esc(t('copyImportLink')) +
      '</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="dshLink">' +
      ICONS.copy +
      '<span>' +
      esc(t('copyImportLink')) +
      '</span></button></div><pre class="tech-code">' +
      esc(cmds.dshLink) +
      '</pre></div>' +
      '<div class="tech-row"><div class="tech-row-head"><span>' +
      esc(t('openDshWeb')) +
      '</span></div><div class="dsh-web-row"><input id="dsh-web-url-input" class="form-input" style="flex:1;padding:6px 10px;" type="url" value="' +
      esc(state.dshWebUrl) +
      '" /><button type="button" class="btn btn-sm" id="dsh-open-web-btn">' +
      ICONS.external +
      '<span>' +
      esc(t('openDshWeb')) +
      '</span></button></div></div>' +
      '<div class="tech-row"><div class="tech-row-head"><span>' +
      esc(t('copySourceUrl')) +
      '</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="url">' +
      ICONS.copy +
      '<span>' +
      esc(t('copySourceUrl')) +
      '</span></button></div><pre class="tech-code">' +
      esc(cmds.url) +
      '</pre></div>' +
      '<div class="tech-row"><div class="tech-row-head"><span>CLI</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="cli">' +
      ICONS.copy +
      '<span>' +
      esc(t('copyCli')) +
      '</span></button></div><pre class="tech-code">' +
      esc(cmds.cli) +
      '</pre></div>' +
      '<div class="modal-sub">' +
      esc(t('dialectLabel') + ': ' + entry.dialect + (cmds.sha256 ? ' · ' + t('shaLabel') + ': ' + shortSha(cmds.sha256) + '…' : '')) +
      '</div></div></details></div>'

    modal.classList.add('open')
    var closeBtn = document.getElementById('detail-close-btn')
    if (closeBtn) closeBtn.addEventListener('click', closeDetail)

    var primaryBtn = document.getElementById('detail-primary-btn')
    if (primaryBtn) {
      primaryBtn.addEventListener('click', function () {
        if (isEmbedDsh) {
          triggerEmbedImport(entry, cmds)
          return
        }
        safeTrack('one_click_import', { plugin: entry.id, mode: 'chat', kind: cmds.kind })
        copyText(cmds.chat).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    }

    var addPolicyBtn = document.getElementById('detail-add-policy-btn')
    if (addPolicyBtn) {
      addPolicyBtn.addEventListener('click', function () {
        addEntryToPolicyDraft(entry)
        closeDetail()
        state.policyTab = 'extensions'
        openModal('policy')
        showToast(t('addedToPolicyToast', { name: entry.name }))
      })
    }

    var verSel = document.getElementById('detail-version-select')
    if (verSel) {
      verSel.addEventListener('change', function () {
        state.selectedVersion = verSel.value
        renderDetailModal()
      })
    }

    var webInput = document.getElementById('dsh-web-url-input')
    if (webInput) {
      webInput.addEventListener('change', function () {
        state.dshWebUrl = webInput.value.trim() || 'http://localhost:3721'
        writeStorage('dsh_market_web_url', state.dshWebUrl)
      })
    }

    var openWebBtn = document.getElementById('dsh-open-web-btn')
    if (openWebBtn) {
      openWebBtn.addEventListener('click', function () {
        var base = (webInput && webInput.value.trim()) || state.dshWebUrl
        state.dshWebUrl = base
        writeStorage('dsh_market_web_url', base)
        safeTrack('one_click_import', { plugin: entry.id, mode: 'web', kind: cmds.kind })
        window.open(buildDshWebImportUrl(base, cmds.hashPart), '_blank', 'noopener,noreferrer')
      })
    }

    modal.querySelectorAll('.copy-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-mode')
        var payload = cmds[mode] || cmds.url
        safeTrack(mode === 'dshLink' ? 'one_click_import' : 'copy_install', { plugin: entry.id, mode: String(mode || 'url'), kind: cmds.kind })
        copyText(payload).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function computeRecommendedPlugins() {
    var rec = state.recommender
    var roleList = rec.roles.length > 0 ? rec.roles : ['coding']
    var candidateIds = []
    var seen = {}

    RECOMMENDER_ROLES.forEach(function (role) {
      if (roleList.indexOf(role.id) === -1) return
      role.pluginIds.forEach(function (pid) {
        if (!seen[pid]) {
          seen[pid] = true
          candidateIds.push(pid)
        }
      })
    })

    if (rec.noGit) {
      entries.forEach(function (e) {
        if (entryDistribution(e) === 'archive' && !seen[e.id]) {
          seen[e.id] = true
          candidateIds.unshift(e.id)
        }
      })
    }

    var candidates = candidateIds
      .map(function (id) {
        return entries.find(function (e) {
          return e.id === id
        })
      })
      .filter(function (e) {
        if (!e) return false
        if (rec.promptOnly && entryRiskTier(e) !== 'prompt-only') return false
        if (rec.noGit && entryDistribution(e) !== 'archive' && !e.firstParty) return false
        return true
      })

    if (rec.maxTokens > 0) {
      var budgeted = []
      var running = 0
      candidates.forEach(function (e) {
        var tok = entryContextTokens(e)
        if (running + tok <= rec.maxTokens || budgeted.length === 0) {
          if (running + tok <= rec.maxTokens) {
            budgeted.push(e)
            running += tok
          }
        }
      })
      candidates = budgeted
    }

    var active = candidates.filter(function (e) {
      return !rec.excludedIds[e.id]
    })

    var totalTok = active.reduce(function (sum, e) {
      return sum + entryContextTokens(e)
    }, 0)

    return { candidates: candidates, active: active, totalTokens: totalTok }
  }

  function openModal(tab) {
    state.modalOpen = true
    state.modalTab = tab || 'recommend'
    if (tab === 'creator' && !state.creatorAuthChecked) {
      state.creatorAuthChecked = true
      try {
        if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.auth && typeof window.ToolBay.auth.getUser === 'function') {
          Promise.resolve(window.ToolBay.auth.getUser())
            .then(function (u) {
              state.creatorUser = u || null
              if (state.modalOpen && state.modalTab === 'creator') renderActionModal()
            })
            .catch(function () {
              state.creatorUser = null
            })
        }
      } catch (_err) {
        // ignore
      }
    }
    renderActionModal()
  }

  function closeModal() {
    state.modalOpen = false
    var modal = document.getElementById('feedback-modal')
    if (modal) {
      modal.classList.remove('open')
      modal.innerHTML = ''
    }
  }

  function inspectorHtml(draft) {
    if (draft.inspectError) return '<div class="zip-result error">' + esc(draft.inspectError) + '</div>'
    if (!draft.inspection) return '<div class="modal-sub">' + esc(t('inspectorIdle')) + '</div>'
    var ins = draft.inspection
    if (ins.unsafePath) return '<div class="zip-result error">' + esc(t('inspectorUnsafe', { path: ins.unsafePath })) + '</div>'
    if (!ins.sha256) return '<div class="zip-result">' + esc(t('inspectorShaMissing', { files: ins.fileCount })) + '</div>'
    var c = ins.capabilities || {}
    return (
      '<div class="zip-result">' +
      esc(
        t('inspectorOk', {
          files: ins.fileCount,
          dialect: ins.dialect,
          skills: c.skills || 0,
          mcp: c.mcp || 0,
          commands: c.commands || 0,
          agents: c.agents || 0,
          sha: shortSha(ins.sha256) + '…'
        })
      ) +
      '</div>'
    )
  }

  function renderRecommenderModalBody() {
    var rec = state.recommender
    var computed = computeRecommendedPlugins()

    var rolesHtml = RECOMMENDER_ROLES.map(function (role) {
      var active = rec.roles.indexOf(role.id) !== -1
      return (
        '<label class="role-card' +
        (active ? ' active' : '') +
        '">' +
        '<input type="checkbox" class="rec-role-check" value="' +
        esc(role.id) +
        '"' +
        (active ? ' checked' : '') +
        ' />' +
        '<div><div class="role-card-title">' +
        esc(pickText(role.title, state.locale)) +
        '</div><div class="role-card-desc">' +
        esc(pickText(role.desc, state.locale)) +
        '</div></div></label>'
      )
    }).join('')

    var budgetPills = [
      { val: 0, label: t('recBudgetAll') },
      { val: 2500, label: t('recBudget2500') },
      { val: 5000, label: t('recBudget5000') }
    ]
      .map(function (b) {
        return '<button type="button" class="step-pill' + (rec.maxTokens === b.val ? ' active' : '') + '" data-budget="' + b.val + '">' + esc(b.label) + '</button>'
      })
      .join('')

    var listHtml =
      computed.candidates.length === 0
        ? '<div class="notice-box">' + esc(t('recEmpty')) + '</div>'
        : '<div class="rec-list">' +
          computed.candidates
            .map(function (e) {
              var checked = !rec.excludedIds[e.id]
              return (
                '<div class="rec-item">' +
                '<label class="rec-item-main">' +
                '<input type="checkbox" class="rec-plugin-toggle" data-plugin-id="' +
                esc(e.id) +
                '"' +
                (checked ? ' checked' : '') +
                ' />' +
                '<div><strong>' +
                esc(e.name) +
                '</strong> <span class="modal-sub">' +
                esc(pickText(e.summary, state.locale, '')) +
                '</span></div></label>' +
                '<div class="rec-item-actions">' +
                cardSignalsHtml(e) +
                '</div></div>'
              )
            })
            .join('') +
          '</div>'

    var primaryAction = isEmbedDsh
      ? '<button type="button" class="btn" id="rec-batch-embed-btn"' + (computed.active.length === 0 ? ' disabled' : '') + '>' + esc(t('recBatchEmbedBtn')) + '</button>'
      : '<button type="button" class="btn" id="rec-copy-prompts-btn"' + (computed.active.length === 0 ? ' disabled' : '') + '>' + esc(t('recCopyPromptsBtn')) + '</button>'

    return (
      '<div class="modal-section">' +
      '<h3>' +
      esc(t('recRolesTitle')) +
      '</h3>' +
      '<div class="role-grid">' +
      rolesHtml +
      '</div>' +
      '<h3>' +
      esc(t('recConstraintsTitle')) +
      '</h3>' +
      '<div class="surface-checks">' +
      '<label class="surface-check"><input type="checkbox" id="rec-prompt-only"' +
      (rec.promptOnly ? ' checked' : '') +
      ' /><span>' +
      esc(t('recConstraintPromptOnly')) +
      '</span></label>' +
      '<label class="surface-check"><input type="checkbox" id="rec-no-git"' +
      (rec.noGit ? ' checked' : '') +
      ' /><span>' +
      esc(t('recConstraintNoGit')) +
      '</span></label>' +
      '</div>' +
      '<div class="step-pills">' +
      budgetPills +
      '</div>' +
      '<div class="rec-summary-bar">' +
      '<strong>' +
      esc(t('recSummaryFmt', { count: computed.active.length, tokens: computed.totalTokens })) +
      '</strong>' +
      '</div>' +
      listHtml +
      '<div class="modal-foot">' +
      '<button type="button" class="btn" id="modal-cancel-btn">' +
      esc(t('close')) +
      '</button>' +
      primaryAction +
      '<button type="button" class="btn btn-primary" id="rec-to-policy-btn"' +
      (computed.active.length === 0 ? ' disabled' : '') +
      '>' +
      esc(t('recToPolicyBtn')) +
      '</button>' +
      '</div></div>'
    )
  }

  function renderPolicyModalBody() {
    var draft = state.policyDraft
    var tab = state.policyTab
    var tabsHtml =
      '<div class="modal-tabs">' +
      [
        ['sources', t('policyTabSources')],
        ['extensions', t('policyTabExtensions')],
        ['governance', t('policyTabGovernance')],
        ['export', t('policyTabExport')]
      ]
        .map(function (pair) {
          return '<button type="button" class="modal-tab' + (tab === pair[0] ? ' active' : '') + '" data-policy-tab="' + pair[0] + '">' + esc(pair[1]) + '</button>'
        })
        .join('') +
      '</div>'

    var contentHtml = ''
    if (tab === 'sources') {
      var sourcesHtml = draft.managedSources
        .map(function (s, idx) {
          var isArchive = s.kind === 'archive'
          return (
            '<div class="policy-subbox" data-src-idx="' +
            idx +
            '">' +
            '<div class="rec-summary-bar"><strong>' +
            esc(s.label || s.id || 'Source #' + (idx + 1)) +
            ' (' +
            esc(s.kind) +
            ')</strong><button type="button" class="btn btn-sm policy-del-src" data-src-idx="' +
            idx +
            '">' +
            esc(t('policyRemoveBtn')) +
            '</button></div>' +
            '<div class="form-grid-3">' +
            '<div class="form-group"><label>' +
            esc(t('policySourceId')) +
            '</label><input class="form-input pol-src-field" data-src-idx="' +
            idx +
            '" data-field="id" value="' +
            esc(s.id) +
            '" /></div>' +
            '<div class="form-group"><label>' +
            esc(t('policySourceLabel')) +
            '</label><input class="form-input pol-src-field" data-src-idx="' +
            idx +
            '" data-field="label" value="' +
            esc(s.label || '') +
            '" /></div>' +
            '<div class="form-group"><label>' +
            esc(t('policySourceKind')) +
            '</label><select class="form-input pol-src-kind" data-src-idx="' +
            idx +
            '"><option value="git"' +
            (s.kind === 'git' ? ' selected' : '') +
            '>git</option><option value="archive"' +
            (s.kind === 'archive' ? ' selected' : '') +
            '>archive (.zip)</option></select></div>' +
            '</div>' +
            '<div class="form-group"><label>' +
            esc(t('policySourceUrl')) +
            '</label><input class="form-input pol-src-field" data-src-idx="' +
            idx +
            '" data-field="url" value="' +
            esc(s.url) +
            '" /></div>' +
            (isArchive
              ? '<div class="form-group"><label>' +
                esc(t('policySourceSha')) +
                '</label><input class="form-input pol-src-field" data-src-idx="' +
                idx +
                '" data-field="sha256" value="' +
                esc(s.sha256 || '') +
                '" placeholder="64-hex sha256" /></div>'
              : '<div class="form-grid-2">' +
                '<div class="form-group"><label>' +
                esc(t('policySourceBranch')) +
                '</label><input class="form-input pol-src-field" data-src-idx="' +
                idx +
                '" data-field="branch" value="' +
                esc(s.branch || '') +
                '" /></div>' +
                '<div class="form-group"><label>' +
                esc(t('policySourceCommit')) +
                '</label><input class="form-input pol-src-field" data-src-idx="' +
                idx +
                '" data-field="pinCommit" value="' +
                esc(s.pinCommit || '') +
                '" placeholder="7-40 hex commit" /></div></div>') +
            '<label class="surface-check"><input type="checkbox" class="pol-src-locked" data-src-idx="' +
            idx +
            '"' +
            (s.locked !== false ? ' checked' : '') +
            ' /><span>' +
            esc(t('policySourceLocked')) +
            '</span></label></div>'
          )
        })
        .join('')

      var blobsHtml =
        state.hostedPackages.length > 0
          ? '<div class="dsh-web-row"><select id="policy-blob-select" class="form-input" style="flex:1;">' +
            state.hostedPackages
              .map(function (p) {
                return '<option value="' + esc(p.package_id) + '">' + esc(p.package_id + ' · v' + (p.latest || '1.0.0')) + '</option>'
              })
              .join('') +
            '</select><button type="button" class="btn btn-sm" id="policy-blob-pick-btn">' +
            esc(t('policyBlobPickBtn')) +
            '</button></div>'
          : '<div class="modal-sub">' + esc(t('policyBlobEmptyHint')) + '</div>'

      contentHtml =
        '<div class="form-grid-3">' +
        '<div class="form-group"><label for="pol-org-id">' +
        esc(t('policyOrgIdLabel')) +
        '</label><input id="pol-org-id" class="form-input pol-meta-input" data-meta="orgId" value="' +
        esc(draft.orgId) +
        '" /></div>' +
        '<div class="form-group"><label for="pol-org-name">' +
        esc(t('policyOrgNameLabel')) +
        '</label><input id="pol-org-name" class="form-input pol-meta-input" data-meta="orgName" value="' +
        esc(draft.orgName) +
        '" /></div>' +
        '<div class="form-group"><label for="pol-rev">' +
        esc(t('policyRevisionLabel')) +
        '</label><input id="pol-rev" class="form-input pol-meta-input" data-meta="revision" value="' +
        esc(draft.revision) +
        '" /></div></div>' +
        '<div class="form-grid-2">' +
        '<div class="form-group"><label for="pol-channel">' +
        esc(t('policyChannelLabel')) +
        '</label><select id="pol-channel" class="form-input pol-meta-input" data-meta="channel"><option value="stable"' +
        (draft.channel === 'stable' ? ' selected' : '') +
        '>stable</option><option value="canary"' +
        (draft.channel === 'canary' ? ' selected' : '') +
        '>canary</option></select></div>' +
        '<div class="form-group"><label for="pol-sync">' +
        esc(t('policySyncLabel')) +
        '</label><input id="pol-sync" class="form-input pol-meta-input" data-meta="syncIntervalMinutes" type="number" min="5" max="1440" value="' +
        esc(draft.syncIntervalMinutes) +
        '" /></div></div>' +
        '<div class="modal-section"><h3>' +
        esc(t('policySourcesTitle')) +
        '</h3>' +
        sourcesHtml +
        '<div class="primary-action-row">' +
        '<button type="button" class="btn btn-sm" id="pol-add-git-btn">' +
        esc(t('policyAddGitBtn')) +
        '</button>' +
        '<button type="button" class="btn btn-sm" id="pol-add-archive-btn">' +
        esc(t('policyAddArchiveBtn')) +
        '</button></div>' +
        '<div class="policy-subbox"><h4>' +
        esc(t('policyBlobPickLabel')) +
        '</h4>' +
        blobsHtml +
        '</div></div>'
    } else if (tab === 'extensions') {
      var catalogOptions = entries
        .map(function (e) {
          return '<option value="' + esc(e.id) + '">' + esc(e.name + ' (' + entryRiskTier(e) + ')') + '</option>'
        })
        .join('')

      var reqListHtml = draft.required
        .map(function (r, idx) {
          var surfHtml = SURFACE_KEYS.map(function (sk) {
            var checked = Array.isArray(r.enforcedSurfaces) && r.enforcedSurfaces.indexOf(sk) !== -1
            return (
              '<label class="surface-check"><input type="checkbox" class="pol-req-surface" data-req-idx="' +
              idx +
              '" value="' +
              sk +
              '"' +
              (checked ? ' checked' : '') +
              ' /><span>' +
              sk +
              '</span></label>'
            )
          }).join('')
          return (
            '<div class="policy-item"><div class="policy-item-main" style="flex-direction:column;">' +
            '<div><strong>' +
            esc(r.sourceId + '/' + r.pluginId) +
            '</strong> · <label><input type="checkbox" class="pol-req-enforced" data-req-idx="' +
            idx +
            '"' +
            (r.enforced !== false ? ' checked' : '') +
            ' /> ' +
            esc(t('policyEnforcedLabel')) +
            '</label></div>' +
            '<div class="surface-checks"><span class="modal-sub">' +
            esc(t('policySurfacesLabel')) +
            '</span>' +
            surfHtml +
            '</div></div>' +
            '<div class="policy-item-actions"><button type="button" class="btn btn-sm pol-del-req" data-req-idx="' +
            idx +
            '">' +
            esc(t('policyRemoveBtn')) +
            '</button></div></div>'
          )
        })
        .join('')

      var recListHtml = draft.recommended
        .map(function (r, idx) {
          return (
            '<div class="policy-item"><div class="policy-item-main" style="flex-direction:column;">' +
            '<strong>' +
            esc(r.sourceId + '/' + r.pluginId) +
            '</strong>' +
            '<input class="form-input pol-rec-note" data-rec-idx="' +
            idx +
            '" value="' +
            esc(r.note || '') +
            '" placeholder="note" /></div>' +
            '<div class="policy-item-actions"><button type="button" class="btn btn-sm pol-del-rec" data-rec-idx="' +
            idx +
            '">' +
            esc(t('policyRemoveBtn')) +
            '</button></div></div>'
          )
        })
        .join('')

      var blockListHtml = draft.blocked
        .map(function (b, idx) {
          return (
            '<div class="policy-item"><div class="policy-item-main"><code>' +
            esc(b.pattern) +
            '</code><span class="modal-sub">' +
            esc(b.reason || '') +
            '</span></div><div class="policy-item-actions"><button type="button" class="btn btn-sm pol-del-block" data-blk-idx="' +
            idx +
            '">' +
            esc(t('policyRemoveBtn')) +
            '</button></div></div>'
          )
        })
        .join('')

      var presetsHtml = draft.managedPresets
        .map(function (p, idx) {
          return (
            '<div class="policy-item"><div class="policy-item-main" style="flex-direction:column;"><strong>' +
            esc(p.name) +
            ' (' +
            esc(p.id) +
            ')</strong><span class="modal-sub">' +
            esc((p.plugins || []).join(', ')) +
            '</span></div><div class="policy-item-actions"><button type="button" class="btn btn-sm pol-del-preset" data-pre-idx="' +
            idx +
            '">' +
            esc(t('policyRemoveBtn')) +
            '</button></div></div>'
          )
        })
        .join('')

      contentHtml =
        '<div class="policy-subbox"><h4>' +
        esc(t('policyAddFromCatalog')) +
        '</h4><div class="dsh-web-row"><select id="pol-catalog-select" class="form-input" style="flex:1;">' +
        catalogOptions +
        '</select><button type="button" class="btn btn-sm" id="pol-add-req-btn">' +
        esc(t('policyAddRequiredBtn')) +
        '</button><button type="button" class="btn btn-sm" id="pol-add-rec-btn">' +
        esc(t('policyAddRecommendedBtn')) +
        '</button></div></div>' +
        '<div class="modal-section"><h3>' +
        esc(t('policyRequiredTitle')) +
        '</h3><div class="policy-list">' +
        reqListHtml +
        '</div></div>' +
        '<div class="modal-section"><h3>' +
        esc(t('policyRecommendedTitle')) +
        '</h3><div class="policy-list">' +
        recListHtml +
        '</div></div>' +
        '<div class="modal-section"><h3>' +
        esc(t('policyBlockedTitle')) +
        '</h3><div class="policy-list">' +
        blockListHtml +
        '</div><div class="dsh-web-row"><input id="pol-blk-pattern" class="form-input" style="flex:1;" value="' +
        esc(state.policyNewBlockPattern) +
        '" placeholder="' +
        esc(t('policyBlockPatternPh')) +
        '" /><input id="pol-blk-reason" class="form-input" style="flex:1;" value="' +
        esc(state.policyNewBlockReason) +
        '" placeholder="' +
        esc(t('policyBlockReasonPh')) +
        '" /><button type="button" class="btn btn-sm" id="pol-add-blk-btn">' +
        esc(t('policyAddBlockBtn')) +
        '</button></div></div>' +
        '<div class="modal-section"><h3>' +
        esc(t('policyPresetsTitle')) +
        '</h3><div class="policy-list">' +
        presetsHtml +
        '</div><div class="dsh-web-row"><input id="pol-preset-name" class="form-input" style="flex:1;" value="' +
        esc(state.policyNewPresetName) +
        '" placeholder="' +
        esc(t('policyPresetNamePh')) +
        '" /><button type="button" class="btn btn-sm" id="pol-add-preset-btn">' +
        esc(t('policyAddPresetBtn')) +
        '</button></div></div>'
    } else if (tab === 'governance') {
      var gov = draft.governance
      contentHtml =
        '<div class="modal-section"><h3>' +
        esc(t('policyPostureTitle')) +
        '</h3><div class="radio-grid">' +
        '<label class="radio-card' +
        (draft.posture === 'open-baseline' ? ' active' : '') +
        '"><input type="radio" name="pol-posture" class="pol-posture-radio" value="open-baseline"' +
        (draft.posture === 'open-baseline' ? ' checked' : '') +
        ' /><div><div class="role-card-title">' +
        esc(t('policyPostureOpenTitle')) +
        '</div><div class="role-card-desc">' +
        esc(t('policyPostureOpenDesc')) +
        '</div></div></label>' +
        '<label class="radio-card' +
        (draft.posture === 'strict-allowlist' ? ' active' : '') +
        '"><input type="radio" name="pol-posture" class="pol-posture-radio" value="strict-allowlist"' +
        (draft.posture === 'strict-allowlist' ? ' checked' : '') +
        ' /><div><div class="role-card-title">' +
        esc(t('policyPostureStrictTitle')) +
        '</div><div class="role-card-desc">' +
        esc(t('policyPostureStrictDesc')) +
        '</div></div></label>' +
        '</div></div>' +
        '<div class="policy-subbox">' +
        '<label class="surface-check"><input type="checkbox" class="pol-gov-bool" data-gov="allowUserSources"' +
        (gov.allowUserSources ? ' checked' : '') +
        ' /><span>' +
        esc(t('policyAllowUserSources')) +
        '</span></label>' +
        '<label class="surface-check"><input type="checkbox" class="pol-gov-bool" data-gov="allowExternalHooks"' +
        (gov.allowExternalHooks ? ' checked' : '') +
        ' /><span>' +
        esc(t('policyAllowExtHooks')) +
        '</span></label>' +
        '<label class="surface-check"><input type="checkbox" class="pol-gov-bool" data-gov="allowExternalStdioMcp"' +
        (gov.allowExternalStdioMcp ? ' checked' : '') +
        ' /><span>' +
        esc(t('policyAllowExtStdio')) +
        '</span></label>' +
        '<label class="surface-check"><input type="checkbox" class="pol-gov-bool" data-gov="allowHttpArchives"' +
        (gov.allowHttpArchives ? ' checked' : '') +
        ' /><span>' +
        esc(t('policyAllowHttpArchives')) +
        '</span></label>' +
        '<div class="form-group"><label for="pol-prefixes">' +
        esc(t('policyAllowedPrefixesLabel')) +
        '</label><textarea id="pol-prefixes" class="form-textarea" placeholder="' +
        esc(t('policyAllowedPrefixesPh')) +
        '">' +
        esc(gov.allowedSourceUrlPrefixesText || '') +
        '</textarea></div></div>'
    } else {
      var doc = buildEnterprisePolicyDocument(draft)
      var valRes = validatePolicyDocument(doc)
      var jsonStr = JSON.stringify(doc, null, 2)
      var deepUrl = state.policyLinkUrl.trim() || 'https://intranet.example.com/dsh/managed-policy.json'
      var deepLink = buildPolicyDeepLink(deepUrl, state.policyPubkey.trim(), doc.orgName)

      contentHtml =
        '<div class="' +
        (valRes.ok ? 'zip-result' : 'zip-result error') +
        '" id="policy-val-banner">' +
        esc(valRes.ok ? t('policyValidationOk') : t('policyValidationFail', { errors: valRes.errors.join(', ') })) +
        '</div>' +
        '<div class="primary-action-row">' +
        (isEmbedDsh ? '<button type="button" class="btn btn-primary" id="pol-embed-apply-btn">' + esc(t('policyEmbedApplyBtn')) + '</button>' : '') +
        '<button type="button" class="btn' +
        (isEmbedDsh ? '' : ' btn-primary') +
        '" id="pol-download-btn">' +
        ICONS.download +
        '<span>' +
        esc(t('policyDownloadBtn')) +
        '</span></button>' +
        '<button type="button" class="btn" id="pol-copy-json-btn">' +
        ICONS.copy +
        '<span>' +
        esc(t('policyCopyJsonBtn')) +
        '</span></button>' +
        '</div>' +
        '<pre class="tech-code" id="policy-live-preview" style="max-height:220px;overflow:auto;">' +
        esc(jsonStr) +
        '</pre>' +
        '<div class="policy-subbox"><h4>' +
        esc(t('policyDeepLinkTitle')) +
        '</h4><div class="form-grid-2">' +
        '<div class="form-group"><label for="pol-hosted-url">' +
        esc(t('policyHostedUrlLabel')) +
        '</label><input id="pol-hosted-url" class="form-input" value="' +
        esc(state.policyLinkUrl) +
        '" placeholder="' +
        esc(t('policyHostedUrlPh')) +
        '" /></div>' +
        '<div class="form-group"><label for="pol-pubkey">' +
        esc(t('policyPubkeyLabel')) +
        '</label><input id="pol-pubkey" class="form-input" value="' +
        esc(state.policyPubkey) +
        '" placeholder="' +
        esc(t('policyPubkeyPh')) +
        '" /></div></div>' +
        '<div class="tech-row"><div class="tech-row-head"><span>dsh://</span><button type="button" class="btn btn-sm" id="pol-copy-deeplink-btn">' +
        ICONS.copy +
        '<span>' +
        esc(t('policyCopyDeepLinkBtn')) +
        '</span></button></div><pre class="tech-code" id="pol-deeplink-preview">' +
        esc(deepLink) +
        '</pre></div></div>' +
        '<details class="disclosure"><summary><span>' +
        esc(t('policyMdmTitle')) +
        '</span>' +
        ICONS.chevronDown +
        '</summary><div class="disclosure-body">' +
        '<p class="modal-sub">' +
        esc(t('policyMdmNotes')) +
        '</p>' +
        '<pre class="tech-code">macOS:     /Library/Application Support/dsh-agent-plugins/managed-policy.json\nWindows:   C:\\ProgramData\\dsh-agent-plugins\\managed-policy.json\nLinux:     /etc/dsh-agent-plugins/managed-policy.json\nWorkspace: .dsh/workspace-policy.json</pre>' +
        '</div></details>'
    }

    return tabsHtml + contentHtml + '<div class="modal-foot"><button type="button" class="btn" id="modal-cancel-btn">' + esc(t('close')) + '</button></div>'
  }

  function renderActionModal() {
    var modal = document.getElementById('feedback-modal')
    if (!modal || !state.modalOpen) return

    var tab = state.modalTab
    var isWide = tab === 'recommender' || tab === 'policy'
    var titleKey =
      tab === 'creator' ? 'creatorTitle' : tab === 'feedback' ? 'feedbackTitle' : tab === 'recommender' ? 'recommenderTitle' : tab === 'policy' ? 'policyTitle' : 'recommendTitle'
    var subKey = tab === 'creator' ? 'creatorSub' : tab === 'feedback' ? '' : tab === 'recommender' ? 'recommenderSub' : tab === 'policy' ? 'policySub' : 'recommendSub'
    var bodyHtml = ''

    if (tab === 'recommender') {
      bodyHtml = renderRecommenderModalBody()
    } else if (tab === 'policy') {
      bodyHtml = renderPolicyModalBody()
    } else if (tab === 'recommend') {
      bodyHtml =
        '<form id="rec-form" class="modal-section">' +
        '<div class="form-group"><label for="rec-url">' +
        esc(t('recUrlLabel')) +
        '</label><input id="rec-url" class="form-input" type="url" placeholder="' +
        esc(t('recUrlPh')) +
        '" /></div>' +
        '<div id="rec-gh-preview">' +
        (state.recPreview ? '<div class="gh-preview">' + esc(state.recPreview) + '</div>' : '') +
        '</div>' +
        '<div class="form-group"><label for="rec-reason">' +
        esc(t('recReasonLabel')) +
        '</label><textarea id="rec-reason" class="form-textarea" placeholder="' +
        esc(t('recReasonPh')) +
        '"></textarea></div>' +
        '<div class="form-group"><label for="rec-contact">' +
        esc(t('recContactLabel')) +
        '</label><input id="rec-contact" class="form-input" type="text" placeholder="' +
        esc(t('recContactPh')) +
        '" /></div>' +
        '<div class="modal-foot"><button type="button" class="btn" id="modal-cancel-btn">' +
        esc(t('close')) +
        '</button><button type="submit" class="btn btn-primary">' +
        esc(t('recSubmitBtn')) +
        '</button></div></form>'
    } else if (tab === 'creator') {
      var hasAuth = typeof window !== 'undefined' && window.ToolBay && window.ToolBay.auth && typeof window.ToolBay.auth.getUser === 'function'
      var hasBlobs = typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.upload === 'function'
      var cd = state.creatorDraft
      var gateBlock = ''
      if (hasAuth && hasBlobs && state.creatorUser) {
        var myPkgs = (state.hostedPackages || []).filter(function (p) {
          return p && p.owner_id === state.creatorUser.id
        })
        var myPkgsHtml =
          '<div class="modal-section"><h3>' +
          esc(t('creatorMyPackages')) +
          '</h3>' +
          (myPkgs.length === 0
            ? '<p class="modal-sub">' + esc(t('creatorNoPackages')) + '</p>'
            : '<div class="my-pkg-list">' +
              myPkgs
                .map(function (p) {
                  var verTags = (p.versions || [])
                    .map(function (v) {
                      return (
                        '<span class="ver-tag"><span>v' +
                        esc(v.version) +
                        '</span><button type="button" class="ver-del-btn" data-pkg="' +
                        esc(p.package_id) +
                        '" data-ver="' +
                        esc(v.version) +
                        '" title="' +
                        esc(t('close')) +
                        '">×</button></span>'
                      )
                    })
                    .join('')
                  return (
                    '<div class="my-pkg-item"><div class="my-pkg-head"><strong>' +
                    esc(p.package_id) +
                    ' · v' +
                    esc(p.latest) +
                    '</strong><button type="button" class="btn btn-sm pick-pkg-btn" data-pkg="' +
                    esc(p.package_id) +
                    '">' +
                    esc(t('creatorNewVerBtn')) +
                    '</button></div><div class="my-pkg-versions">' +
                    verTags +
                    '</div></div>'
                  )
                })
                .join('') +
              '</div>') +
          '</div>'

        gateBlock =
          '<div class="creator-bar"><span>' +
          esc(t('creatorLoggedAs', { name: state.creatorUser.name || state.creatorUser.email || state.creatorUser.id })) +
          '</span><button type="button" class="btn btn-sm" id="creator-logout-btn">' +
          esc(t('creatorLogoutBtn')) +
          '</button></div>' +
          myPkgsHtml +
          '<form id="creator-upload-form" class="modal-section">' +
          '<div class="form-grid-2">' +
          '<div class="form-group"><label for="cr-pkg">' +
          esc(t('creatorPkgIdLabel')) +
          '</label><input id="cr-pkg" class="form-input" type="text" value="' +
          esc(cd.packageId || '') +
          '" placeholder="my-skills-pack" /></div>' +
          '<div class="form-group"><label for="cr-ver">' +
          esc(t('creatorVersionLabel')) +
          '</label><input id="cr-ver" class="form-input" type="text" value="' +
          esc(cd.version || '1.0.0') +
          '" placeholder="1.0.0" /></div></div>' +
          '<div class="form-group"><label for="cr-desc">' +
          esc(t('creatorDescLabel')) +
          '</label><input id="cr-desc" class="form-input" type="text" value="' +
          esc(cd.description || '') +
          '" placeholder="' +
          esc(t('creatorDescPh')) +
          '" /></div>' +
          '<div class="form-group"><label for="cr-log">' +
          esc(t('creatorChangelogLabel')) +
          '</label><input id="cr-log" class="form-input" type="text" value="' +
          esc(cd.changelog || '') +
          '" /></div>' +
          '<div class="modal-foot"><button type="button" class="btn" id="modal-cancel-btn">' +
          esc(t('close')) +
          '</button><button type="submit" class="btn btn-primary"' +
          (state.creatorUploading ? ' disabled' : '') +
          '>' +
          esc(state.creatorUploading ? t('creatorUploading') : t('creatorPublishBtn')) +
          '</button></div></form>'
      } else if (hasAuth && hasBlobs && !state.creatorUser) {
        gateBlock =
          '<div class="notice-box warn">' +
          '<strong>' +
          esc(t('creatorLoginNeedTitle')) +
          '</strong>' +
          '<span>' +
          esc(t('creatorLoginNeedDesc')) +
          '</span>' +
          '<div><button type="button" class="btn btn-primary" id="creator-login-btn">' +
          esc(t('creatorLoginBtn')) +
          '</button></div></div>'
      } else {
        gateBlock = '<div class="notice-box warn"><strong>' + esc(t('creatorLoginNeedTitle')) + '</strong><span>' + esc(t('creatorLoginNeedDesc')) + '</span></div>'
      }

      bodyHtml =
        '<div class="modal-section">' +
        '<div class="notice-box">' +
        esc(t('creatorRuleBanner')) +
        '</div>' +
        '<div class="zip-dropzone"><label for="creator-zip-file" style="font-weight:600;">' +
        esc(t('inspectorLabel')) +
        '</label><input id="creator-zip-file" type="file" accept=".zip,.tar.gz,.tgz,.tar" /><div id="creator-inspect-out">' +
        inspectorHtml(state.creatorDraft) +
        '</div></div>' +
        gateBlock +
        '<div class="modal-foot" style="justify-content:space-between;align-items:center;">' +
        '<button type="button" class="footer-link-btn" id="switch-feedback-btn">' +
        esc(t('creatorFeedbackLink')) +
        '</button>' +
        (hasAuth && hasBlobs && state.creatorUser ? '' : '<button type="button" class="btn" id="modal-cancel-btn">' + esc(t('close')) + '</button>') +
        '</div></div>'
    } else {
      bodyHtml =
        '<form id="fb-form" class="modal-section">' +
        '<div class="form-group"><textarea id="fb-content" class="form-textarea" placeholder="' +
        esc(t('feedbackPh')) +
        '"></textarea></div>' +
        '<div class="modal-foot"><button type="button" class="btn" id="modal-cancel-btn">' +
        esc(t('close')) +
        '</button><button type="submit" class="btn btn-primary">' +
        esc(t('feedbackBtn')) +
        '</button></div></form>'
    }

    modal.innerHTML =
      '<div class="modal-panel' +
      (isWide ? ' modal-wide' : '') +
      '">' +
      '<div class="modal-head">' +
      '<div><h2 id="feedback-title">' +
      esc(t(titleKey)) +
      '</h2>' +
      (subKey ? '<p class="modal-sub">' + esc(t(subKey)) + '</p>' : '') +
      '</div><button type="button" class="icon-btn" id="modal-close-btn" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div>' +
      bodyHtml +
      '</div>'

    modal.classList.add('open')
    document.getElementById('modal-close-btn').addEventListener('click', closeModal)
    var cancelBtn = document.getElementById('modal-cancel-btn')
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal)

    if (tab === 'recommender') {
      bindRecommenderEvents(modal)
    } else if (tab === 'policy') {
      bindPolicyEvents(modal)
    } else if (tab === 'recommend') {
      bindRecommendEvents()
    } else if (tab === 'creator') {
      bindCreatorEvents(modal)
    } else {
      document.getElementById('fb-form').addEventListener('submit', function (ev) {
        ev.preventDefault()
        var content = (document.getElementById('fb-content').value || '').trim()
        if (!content) {
          showToast(t('feedbackEmpty'))
          return
        }
        if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.feedback === 'function') {
          Promise.resolve(window.ToolBay.feedback({ kind: 'idea', content: content })).then(function () {
            showToast(t('feedbackSuccess'))
            closeModal()
          })
        } else {
          copyText(content).then(function () {
            showToast(t('copiedToast'))
            closeModal()
          })
        }
      })
    }
  }

  function bindRecommenderEvents(modal) {
    modal.querySelectorAll('.rec-role-check').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var next = []
        modal.querySelectorAll('.rec-role-check').forEach(function (c) {
          if (c.checked) next.push(c.value)
        })
        state.recommender.roles = next
        renderActionModal()
      })
    })

    var poChk = document.getElementById('rec-prompt-only')
    if (poChk) {
      poChk.addEventListener('change', function () {
        state.recommender.promptOnly = poChk.checked
        renderActionModal()
      })
    }
    var ngChk = document.getElementById('rec-no-git')
    if (ngChk) {
      ngChk.addEventListener('change', function () {
        state.recommender.noGit = ngChk.checked
        renderActionModal()
      })
    }

    modal.querySelectorAll('[data-budget]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.recommender.maxTokens = Number(btn.getAttribute('data-budget')) || 0
        renderActionModal()
      })
    })

    modal.querySelectorAll('.rec-plugin-toggle').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var pid = chk.getAttribute('data-plugin-id')
        if (chk.checked) delete state.recommender.excludedIds[pid]
        else state.recommender.excludedIds[pid] = true
        renderActionModal()
      })
    })

    var copyBtn = document.getElementById('rec-copy-prompts-btn')
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var active = computeRecommendedPlugins().active
        var text = active
          .map(function (e) {
            return setupCommandsFor(e, versionsForEntry(e)[0] || null).chat
          })
          .join('\n')
        safeTrack('recommender_copy', { count: String(active.length) })
        copyText(text).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    }

    var embedBtn = document.getElementById('rec-batch-embed-btn')
    if (embedBtn) {
      embedBtn.addEventListener('click', function () {
        var active = computeRecommendedPlugins().active
        active.forEach(function (e) {
          triggerEmbedImport(e, setupCommandsFor(e, versionsForEntry(e)[0] || null))
        })
      })
    }

    var toPolBtn = document.getElementById('rec-to-policy-btn')
    if (toPolBtn) {
      toPolBtn.addEventListener('click', function () {
        var active = computeRecommendedPlugins().active
        var ids = active.map(function (e) {
          return e.id
        })
        safeTrack('recommender_to_policy', { count: String(ids.length) })
        seedPolicyFromPlugins(ids, state.locale === 'zh' ? '定制研发方案' : 'Custom Stack', 'custom-stack')
      })
    }
  }

  function bindPolicyEvents(modal) {
    var draft = state.policyDraft

    modal.querySelectorAll('[data-policy-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.policyTab = btn.getAttribute('data-policy-tab') || 'sources'
        renderActionModal()
      })
    })

    modal.querySelectorAll('.pol-meta-input').forEach(function (el) {
      el.addEventListener('input', function () {
        var key = el.getAttribute('data-meta')
        draft[key] = key === 'syncIntervalMinutes' ? Number(el.value) || 60 : el.value
      })
    })

    modal.querySelectorAll('.pol-src-field').forEach(function (el) {
      el.addEventListener('input', function () {
        var idx = Number(el.getAttribute('data-src-idx'))
        var field = el.getAttribute('data-field')
        if (draft.managedSources[idx]) draft.managedSources[idx][field] = el.value
      })
    })

    modal.querySelectorAll('.pol-src-kind').forEach(function (el) {
      el.addEventListener('change', function () {
        var idx = Number(el.getAttribute('data-src-idx'))
        if (draft.managedSources[idx]) {
          draft.managedSources[idx].kind = el.value === 'archive' ? 'archive' : 'git'
          renderActionModal()
        }
      })
    })

    modal.querySelectorAll('.pol-src-locked').forEach(function (el) {
      el.addEventListener('change', function () {
        var idx = Number(el.getAttribute('data-src-idx'))
        if (draft.managedSources[idx]) draft.managedSources[idx].locked = el.checked
      })
    })

    modal.querySelectorAll('.policy-del-src').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-src-idx'))
        draft.managedSources.splice(idx, 1)
        renderActionModal()
      })
    })

    var addGitBtn = document.getElementById('pol-add-git-btn')
    if (addGitBtn) {
      addGitBtn.addEventListener('click', function () {
        draft.managedSources.push({
          id: 'intranet-git-' + (draft.managedSources.length + 1),
          label: 'Intranet Git',
          kind: 'git',
          url: 'https://git.internal.example.com/ai/agent-plugins.git',
          branch: 'main',
          pinCommit: '',
          sha256: '',
          locked: true
        })
        renderActionModal()
      })
    }

    var addArcBtn = document.getElementById('pol-add-archive-btn')
    if (addArcBtn) {
      addArcBtn.addEventListener('click', function () {
        draft.managedSources.push({
          id: 'zip-bundle-' + (draft.managedSources.length + 1),
          label: 'Non-Dev Zip Bundle',
          kind: 'archive',
          url: 'https://intranet.example.com/plugins/team-pack.zip',
          branch: '',
          pinCommit: '',
          sha256: '',
          locked: true
        })
        renderActionModal()
      })
    }

    var blobPickBtn = document.getElementById('policy-blob-pick-btn')
    if (blobPickBtn) {
      blobPickBtn.addEventListener('click', function () {
        var sel = document.getElementById('policy-blob-select')
        var pkgId = sel ? sel.value : ''
        var pkg = (state.hostedPackages || []).find(function (p) {
          return p && p.package_id === pkgId
        })
        if (!pkg || !Array.isArray(pkg.versions) || pkg.versions.length === 0) return
        var latest =
          pkg.versions.find(function (v) {
            return v.version === pkg.latest
          }) || pkg.versions[0]
        if (!latest || !latest.url) return
        var srcId = sanitizeSafeId(pkg.package_id, 'hosted-zip')
        if (
          !draft.managedSources.some(function (s) {
            return s.id === srcId
          })
        ) {
          draft.managedSources.push({
            id: srcId,
            label: pkg.package_id + ' (Hosted Zip)',
            kind: 'archive',
            url: latest.url,
            branch: '',
            pinCommit: '',
            sha256: latest.sha256 || '',
            locked: true
          })
        }
        renderActionModal()
      })
    }

    var addReqBtn = document.getElementById('pol-add-req-btn')
    if (addReqBtn) {
      addReqBtn.addEventListener('click', function () {
        var sel = document.getElementById('pol-catalog-select')
        var entry = entries.find(function (e) {
          return e.id === (sel ? sel.value : '')
        })
        if (!entry) return
        var ref = resolvePluginSourceRef(entry)
        if (
          !draft.managedSources.some(function (s) {
            return s.id === ref.sourceId
          })
        ) {
          draft.managedSources.push(ref.source)
        }
        if (
          !draft.required.some(function (r) {
            return r.sourceId === ref.sourceId && r.pluginId === ref.pluginId
          })
        ) {
          draft.required.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, enforced: true, enforcedSurfaces: ['skills'] })
        }
        renderActionModal()
      })
    }

    var addRecBtn = document.getElementById('pol-add-rec-btn')
    if (addRecBtn) {
      addRecBtn.addEventListener('click', function () {
        var sel = document.getElementById('pol-catalog-select')
        var entry = entries.find(function (e) {
          return e.id === (sel ? sel.value : '')
        })
        if (!entry) return
        var ref = resolvePluginSourceRef(entry)
        if (
          !draft.managedSources.some(function (s) {
            return s.id === ref.sourceId
          })
        ) {
          draft.managedSources.push(ref.source)
        }
        if (
          !draft.recommended.some(function (r) {
            return r.sourceId === ref.sourceId && r.pluginId === ref.pluginId
          })
        ) {
          draft.recommended.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, note: pickText(entry.summary, state.locale, entry.name).slice(0, 100) })
        }
        renderActionModal()
      })
    }

    modal.querySelectorAll('.pol-req-enforced').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var idx = Number(chk.getAttribute('data-req-idx'))
        if (draft.required[idx]) draft.required[idx].enforced = chk.checked
      })
    })

    modal.querySelectorAll('.pol-req-surface').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var idx = Number(chk.getAttribute('data-req-idx'))
        var item = draft.required[idx]
        if (!item) return
        var next = []
        modal.querySelectorAll('.pol-req-surface[data-req-idx="' + idx + '"]').forEach(function (c) {
          if (c.checked) next.push(c.value)
        })
        item.enforcedSurfaces = next
      })
    })

    modal.querySelectorAll('.pol-del-req').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.required.splice(Number(btn.getAttribute('data-req-idx')), 1)
        renderActionModal()
      })
    })

    modal.querySelectorAll('.pol-rec-note').forEach(function (el) {
      el.addEventListener('input', function () {
        var idx = Number(el.getAttribute('data-rec-idx'))
        if (draft.recommended[idx]) draft.recommended[idx].note = el.value
      })
    })

    modal.querySelectorAll('.pol-del-rec').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.recommended.splice(Number(btn.getAttribute('data-rec-idx')), 1)
        renderActionModal()
      })
    })

    var blkPat = document.getElementById('pol-blk-pattern')
    if (blkPat) {
      blkPat.addEventListener('input', function () {
        state.policyNewBlockPattern = blkPat.value
      })
    }
    var blkRea = document.getElementById('pol-blk-reason')
    if (blkRea) {
      blkRea.addEventListener('input', function () {
        state.policyNewBlockReason = blkRea.value
      })
    }
    var addBlkBtn = document.getElementById('pol-add-blk-btn')
    if (addBlkBtn) {
      addBlkBtn.addEventListener('click', function () {
        var pat = state.policyNewBlockPattern.trim()
        if (!pat) return
        draft.blocked.push({ pattern: pat, reason: state.policyNewBlockReason.trim() })
        state.policyNewBlockPattern = ''
        state.policyNewBlockReason = ''
        renderActionModal()
      })
    }

    modal.querySelectorAll('.pol-del-block').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.blocked.splice(Number(btn.getAttribute('data-blk-idx')), 1)
        renderActionModal()
      })
    })

    var preInput = document.getElementById('pol-preset-name')
    if (preInput) {
      preInput.addEventListener('input', function () {
        state.policyNewPresetName = preInput.value
      })
    }
    var addPresetBtn = document.getElementById('pol-add-preset-btn')
    if (addPresetBtn) {
      addPresetBtn.addEventListener('click', function () {
        var name = state.policyNewPresetName.trim() || 'Team Pack'
        var plugins = []
        draft.required.concat(draft.recommended).forEach(function (ext) {
          var s = ext.sourceId + '/' + ext.pluginId
          if (plugins.indexOf(s) === -1) plugins.push(s)
        })
        draft.managedPresets.push({ id: sanitizeSafeId(name, 'preset-' + (draft.managedPresets.length + 1)), name: name, plugins: plugins })
        state.policyNewPresetName = ''
        renderActionModal()
      })
    }

    modal.querySelectorAll('.pol-del-preset').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.managedPresets.splice(Number(btn.getAttribute('data-pre-idx')), 1)
        renderActionModal()
      })
    })

    modal.querySelectorAll('.pol-posture-radio').forEach(function (rad) {
      rad.addEventListener('change', function () {
        if (!rad.checked) return
        draft.posture = rad.value === 'strict-allowlist' ? 'strict-allowlist' : 'open-baseline'
        draft.governance.allowUserSources = draft.posture === 'open-baseline'
        draft.governance.allowExternalHooks = false
        draft.governance.allowExternalStdioMcp = false
        renderActionModal()
      })
    })

    modal.querySelectorAll('.pol-gov-bool').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var key = chk.getAttribute('data-gov')
        draft.governance[key] = chk.checked
      })
    })

    var prefEl = document.getElementById('pol-prefixes')
    if (prefEl) {
      prefEl.addEventListener('input', function () {
        draft.governance.allowedSourceUrlPrefixesText = prefEl.value
      })
    }

    var downloadBtn = document.getElementById('pol-download-btn')
    if (downloadBtn) {
      downloadBtn.addEventListener('click', function () {
        var doc = buildEnterprisePolicyDocument(draft)
        var blob = new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' })
        var a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'managed-policy.json'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(function () {
          URL.revokeObjectURL(a.href)
        }, 1000)
        safeTrack('policy_export', { mode: 'download', orgId: doc.orgId })
      })
    }

    var copyJsonBtn = document.getElementById('pol-copy-json-btn')
    if (copyJsonBtn) {
      copyJsonBtn.addEventListener('click', function () {
        var doc = buildEnterprisePolicyDocument(draft)
        safeTrack('policy_export', { mode: 'copy_json', orgId: doc.orgId })
        copyText(JSON.stringify(doc, null, 2)).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    }

    var embedApplyBtn = document.getElementById('pol-embed-apply-btn')
    if (embedApplyBtn) {
      embedApplyBtn.addEventListener('click', function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!isEmbedDsh) return
        window.parent.postMessage(
          {
            type: 'dsh-market:policy',
            policy: doc,
            url: state.policyLinkUrl.trim() || undefined,
            pubkey: state.policyPubkey.trim() || undefined
          },
          '*'
        )
        safeTrack('policy_export', { mode: 'embed', orgId: doc.orgId })
        showToast(t('policyEmbedSentToast'))
      })
    }

    var updateDeepLinkPreview = function () {
      var doc = buildEnterprisePolicyDocument(draft)
      var deepUrl = state.policyLinkUrl.trim() || 'https://intranet.example.com/dsh/managed-policy.json'
      var link = buildPolicyDeepLink(deepUrl, state.policyPubkey.trim(), doc.orgName)
      var pre = document.getElementById('pol-deeplink-preview')
      if (pre) pre.textContent = link
    }

    var hostedUrlEl = document.getElementById('pol-hosted-url')
    if (hostedUrlEl) {
      hostedUrlEl.addEventListener('input', function () {
        state.policyLinkUrl = hostedUrlEl.value
        updateDeepLinkPreview()
      })
    }
    var pubkeyEl = document.getElementById('pol-pubkey')
    if (pubkeyEl) {
      pubkeyEl.addEventListener('input', function () {
        state.policyPubkey = pubkeyEl.value
        updateDeepLinkPreview()
      })
    }
    var copyDeepBtn = document.getElementById('pol-copy-deeplink-btn')
    if (copyDeepBtn) {
      copyDeepBtn.addEventListener('click', function () {
        var doc = buildEnterprisePolicyDocument(draft)
        var deepUrl = state.policyLinkUrl.trim() || 'https://intranet.example.com/dsh/managed-policy.json'
        var link = buildPolicyDeepLink(deepUrl, state.policyPubkey.trim(), doc.orgName)
        safeTrack('policy_export', { mode: 'deeplink', orgId: doc.orgId })
        copyText(link).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    }
  }

  function bindRecommendEvents() {
    var recUrlInput = document.getElementById('rec-url')
    var recTimer = null
    if (recUrlInput && typeof window !== 'undefined' && window.ToolBay && window.ToolBay.proxy && typeof window.ToolBay.proxy.githubRepo === 'function') {
      recUrlInput.addEventListener('input', function () {
        if (recTimer) clearTimeout(recTimer)
        var rawVal = recUrlInput.value.trim()
        var m = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(rawVal)
        if (!m) {
          state.recPreview = ''
          var pvEmpty = document.getElementById('rec-gh-preview')
          if (pvEmpty) pvEmpty.innerHTML = ''
          return
        }
        recTimer = setTimeout(function () {
          Promise.resolve(window.ToolBay.proxy.githubRepo(m[1], m[2]))
            .then(function (repoMeta) {
              if (!repoMeta || !repoMeta.full_name) return
              state.recPreview = t('ghPreviewLabel', {
                stars: Number(repoMeta.stargazers_count) || 0,
                desc: String(repoMeta.description || repoMeta.full_name).slice(0, 90)
              })
              var pvEl = document.getElementById('rec-gh-preview')
              if (pvEl) pvEl.innerHTML = '<div class="gh-preview">' + esc(state.recPreview) + '</div>'
            })
            .catch(function () {
              // ignore proxy miss/offline
            })
        }, 350)
      })
    }

    document.getElementById('rec-form').addEventListener('submit', function (ev) {
      ev.preventDefault()
      var validUrl = validateHttpsUrl(document.getElementById('rec-url').value)
      if (!validUrl) {
        showToast(t('recInvalidUrl'))
        return
      }
      var reason = (document.getElementById('rec-reason').value || '').trim()
      if (!reason) {
        showToast(t('recMissingReason'))
        return
      }
      var canon = canonicalUrl(validUrl)
      var dup = entries.find(function (e) {
        return canonicalUrl(e.sourceUrl || e.repoUrl) === canon
      })
      if (dup) {
        showToast(t('recDupToast', { name: dup.name }))
        return
      }
      var payload = {
        submissionType: 'recommend',
        repoUrl: validUrl,
        canonicalUrl: canon,
        reason: reason,
        submitter: (document.getElementById('rec-contact').value || '').trim() || 'community',
        status: 'pending',
        submittedAt: new Date().toISOString()
      }
      safeTrack('submit_plugin', { mode: 'recommend' })
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function') {
        Promise.resolve(window.ToolBay.table('submissions').add(payload))
          .then(function () {
            showToast(t('recSuccess'))
            closeModal()
          })
          .catch(function () {
            copyText(JSON.stringify(payload, null, 2)).then(function () {
              showToast(t('recOffline'))
              closeModal()
            })
          })
      } else {
        copyText(JSON.stringify(payload, null, 2)).then(function () {
          showToast(t('recOffline'))
          closeModal()
        })
      }
    })
  }

  function bindCreatorEvents(modal) {
    var swFb = document.getElementById('switch-feedback-btn')
    if (swFb)
      swFb.addEventListener('click', function () {
        openModal('feedback')
      })

    var loginBtn = document.getElementById('creator-login-btn')
    if (loginBtn && window.ToolBay && window.ToolBay.auth && typeof window.ToolBay.auth.login === 'function') {
      loginBtn.addEventListener('click', function () {
        Promise.resolve(window.ToolBay.auth.login())
          .then(function (u) {
            state.creatorUser = u || null
            state.creatorAuthChecked = true
            loadHostedBlobs()
            renderActionModal()
          })
          .catch(function (err) {
            showToast(t('creatorErrorToast', { err: err && err.message ? err.message : String(err) }))
          })
      })
    }

    var logoutBtn = document.getElementById('creator-logout-btn')
    if (logoutBtn && window.ToolBay && window.ToolBay.auth && typeof window.ToolBay.auth.logout === 'function') {
      logoutBtn.addEventListener('click', function () {
        Promise.resolve(window.ToolBay.auth.logout())
          .then(function () {
            state.creatorUser = null
            renderActionModal()
          })
          .catch(function (err) {
            showToast(t('creatorErrorToast', { err: err && err.message ? err.message : String(err) }))
          })
      })
    }

    modal.querySelectorAll('.pick-pkg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pkg = btn.getAttribute('data-pkg') || ''
        state.creatorDraft.packageId = pkg
        var pkgInput = document.getElementById('cr-pkg')
        if (pkgInput) pkgInput.value = pkg
        var verInput = document.getElementById('cr-ver')
        if (verInput) verInput.focus()
      })
    })

    modal.querySelectorAll('.ver-del-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pkg = btn.getAttribute('data-pkg') || ''
        var ver = btn.getAttribute('data-ver') || ''
        if (!pkg || !ver) return
        if (!window.confirm(t('creatorDeleteConfirm', { pkg: pkg, ver: ver }))) return
        Promise.resolve(window.ToolBay.blobs.remove(pkg, ver))
          .then(function () {
            showToast(t('creatorDeletedToast', { ver: ver }))
            loadHostedBlobs()
          })
          .catch(function (err) {
            showToast(t('creatorErrorToast', { err: err && err.message ? err.message : String(err) }))
          })
      })
    })

    var fileEl = document.getElementById('creator-zip-file')
    if (fileEl) {
      fileEl.addEventListener('change', function () {
        var picked = fileEl.files && fileEl.files[0]
        if (!picked) return
        state.creatorDraft.file = picked
        state.creatorDraft.inspectError = ''
        if (!state.creatorDraft.packageId) {
          state.creatorDraft.packageId = picked.name
            .replace(/\.(zip|tar\.gz|tgz|tar)$/i, '')
            .toLowerCase()
            .replace(/[^a-z0-9._-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64)
          var pkgEl = document.getElementById('cr-pkg')
          if (pkgEl && !pkgEl.value.trim()) pkgEl.value = state.creatorDraft.packageId
        }
        inspectArchiveFile(picked)
          .then(function (res) {
            state.creatorDraft.inspection = res
            state.creatorDraft.inspectError = ''
            var out = document.getElementById('creator-inspect-out')
            if (out) out.innerHTML = inspectorHtml(state.creatorDraft)
          })
          .catch(function (err) {
            state.creatorDraft.inspection = null
            state.creatorDraft.inspectError = t('inspectorFail', { err: err && err.message ? err.message : String(err) })
            var out = document.getElementById('creator-inspect-out')
            if (out) out.innerHTML = inspectorHtml(state.creatorDraft)
          })
      })
    }

    ;[
      ['cr-pkg', 'packageId'],
      ['cr-ver', 'version'],
      ['cr-desc', 'description'],
      ['cr-log', 'changelog']
    ].forEach(function (pair) {
      var el = document.getElementById(pair[0])
      if (el) {
        el.addEventListener('input', function () {
          state.creatorDraft[pair[1]] = el.value
        })
      }
    })

    var upForm = document.getElementById('creator-upload-form')
    if (upForm) {
      upForm.addEventListener('submit', function (ev) {
        ev.preventDefault()
        if (state.creatorUploading) return
        var pkgId = (document.getElementById('cr-pkg').value || '').trim().toLowerCase()
        var ver = validateVersionStr(document.getElementById('cr-ver').value)
        var desc = (document.getElementById('cr-desc').value || '').trim()
        var log = (document.getElementById('cr-log').value || '').trim()
        if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(pkgId)) {
          showToast(t('creatorInvalidPkg'))
          return
        }
        if (!ver) {
          showToast(t('creatorVersionLabel'))
          return
        }
        if (!state.creatorDraft.file) {
          showToast(t('creatorNeedFile'))
          return
        }
        if (state.creatorDraft.inspection && state.creatorDraft.inspection.unsafePath) {
          showToast(t('creatorUnsafeFile'))
          return
        }
        state.creatorUploading = true
        renderActionModal()
        Promise.resolve(
          window.ToolBay.blobs.upload(state.creatorDraft.file, {
            packageId: pkgId,
            version: ver,
            changelog: log,
            description: desc
          })
        )
          .then(function () {
            safeTrack('publish_blob', { pkg: pkgId, ver: ver })
            state.creatorDraft.file = null
            state.creatorDraft.inspection = null
            state.creatorDraft.changelog = ''
            showToast(t('creatorPublishSuccess', { version: ver }))
            loadHostedBlobs()
            renderActionModal()
          })
          .catch(function (err) {
            showToast(t('creatorErrorToast', { err: err && err.message ? err.message : String(err) }))
          })
          .finally(function () {
            state.creatorUploading = false
            if (state.modalOpen && state.modalTab === 'creator') renderActionModal()
          })
      })
    }
  }

  document.addEventListener('click', function (ev) {
    var detailModal = document.getElementById('detail-modal')
    if (ev.target === detailModal) closeDetail()
    var fbModal = document.getElementById('feedback-modal')
    if (ev.target === fbModal) closeModal()
  })

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (state.modalOpen) closeModal()
      else if (state.selectedId) closeDetail()
    }
  })

  renderApp()
  loadLiveCatalogFromKv()
  loadHostedBlobs()
})()
