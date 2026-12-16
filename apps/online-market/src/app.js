;(function () {
  'use strict'

  var catalogEl = document.getElementById('catalog-data')
  var catalog = JSON.parse(catalogEl ? catalogEl.textContent || '{}' : '{}')
  var curatedEntries = Array.isArray(catalog.entries) ? catalog.entries.slice() : []
  var bundledEntriesById = {}
  curatedEntries.forEach(function (e) {
    if (e && e.id) bundledEntriesById[e.id] = e
  })
  var entries = curatedEntries.slice()
  var stacks = Array.isArray(catalog.stacks) ? catalog.stacks : []
  var hostedEntries = []

  var DEFAULT_ADMIN_USER_IDS = ['lnaez5cxnacd861']
  var DEFAULT_ADMIN_EMAILS = ['zifanuu@gmail.com']
  var PUBLIC_MARKET_ORIGIN = 'https://agent-plugins-market.app.toolbay.kapukapu.cn/'

  var urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
  var hasParentWindow = typeof window !== 'undefined' && window.parent !== window
  var isEmbedDsh = urlParams.get('embed') === 'dsh'
  var forcedLang = urlParams.get('lang')
  var initCollectionSlug = (urlParams.get('collection') || '').trim()
  var initPackSlug = (urlParams.get('pack') || '').trim() || initCollectionSlug
  var initPolicySlug = (urlParams.get('policy') || '').trim()
  var initViewParam = (urlParams.get('view') || '').trim()
  var initNavParam = (urlParams.get('nav') || '').trim()

  var CAP_KEYS = ['skills', 'agents', 'commands', 'hooks', 'mcp', 'lsp', 'outputStyles']
  var FACET_CAP_KEYS = ['skills', 'mcp', 'commands', 'agents', 'hooks', 'lsp', 'outputStyles']
  var SURFACE_KEYS = ['skills', 'agents', 'commands', 'hooks', 'mcp', 'lsp', 'outputStyles']
  var COMP_KINDS = ['skills', 'agents', 'commands', 'hooks', 'mcp', 'lsp', 'outputStyles']
  var STRICT_CUSTOMIZATION_SURFACES = ['skills', 'agents', 'hooks', 'mcp']
  var DOMAIN_TABS = ['all', 'official', 'eng', 'mcp', 'design', 'quality', 'knowledge']
  var ENTRY_TYPE_FILTERS = ['all', 'plugin', 'marketplace', 'directory', 'archive']

  var COMP_COLOR_VAR = {
    skills: 'var(--comp-skills)',
    agents: 'var(--comp-agents)',
    commands: 'var(--comp-commands)',
    hooks: 'var(--comp-hooks)',
    mcp: 'var(--comp-mcp)',
    lsp: 'var(--comp-lsp)',
    outputStyles: 'var(--comp-styles)'
  }

  var ALIAS_GROUPS = [
    ['mcp', 'server', 'connector', 'connectors', '连接器'],
    ['lsp', 'language server', 'language engine', '语言引擎'],
    ['hooks', 'hook', '钩子'],
    ['command', 'commands', 'slash', '命令', '快捷指令'],
    ['agent', 'agents', 'subagent', '角色', '专家'],
    ['plugin', 'plugins', '扩展', '插件', 'extension', 'extensions'],
    ['skill', 'skills', '技能'],
    ['outputstyles', 'output-styles', 'output style', 'style', 'styles', '输出样式'],
    ['preset', 'presets', '预设'],
    ['source', 'sources', '来源'],
    ['zip', 'archive', '压缩包', '非研发', 'offline', '离线']
  ]

  var ICONS = {
    menu: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>',
    search:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    close:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    check:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
    copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    download:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
    upload:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>',
    layers:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    external:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/></svg>',
    sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>',
    chevronDown:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    chevronRight:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    compass:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    grid: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    package:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 9.4 7.55 4.24"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/></svg>',
    shield:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    sliders:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/></svg>'
  }

  var I18N = {
    zh: {
      pageTitle: 'DSH 在线扩展市场 · Agent Plugins Market',
      brandTitle: '在线扩展市场',
      navGroupDiscover: '发现',
      navGroupShare: '分享与组装',
      navGroupPolicy: '团队治理',
      navMarketplaces: '市场源',
      navPlugins: '插件',
      navCustomMarkets: '自定义市场',
      navCustomPlugin: '自定义插件打包',
      navAuthorPublish: '作者发布台',
      navPolicy: '团队治理',
      navAdmin: '数据源管理',
      navMarket: '发现',
      navMarketShort: '发现',
      navShare: '分享与组装',
      navShareShort: '组装',
      navPolicyShort: '治理',
      navAdminShort: '管理',
      navDrawerLabel: '导航菜单',
      signInBtn: '登录',
      signOutBtn: '退出',
      adminBadge: '管理员',
      loadoutEmpty: '方案',
      loadoutCount: '方案 · {count}',
      drawerTitle: '我的方案 ({count})',
      themeAria: '切换明暗主题',
      langAria: '切换界面语言',
      marketSubtitle: '发现并安装经过审阅的插件与市场源，支持跨仓组件挑选、零 Git .zip 打包与团队策略 2.0 下发。',
      marketplacesSubtitle: '浏览主流插件市场源与参考目录，查看包含插件清单并一键添加来源到 DSH。',
      tabAll: '全部',
      tabOfficial: '官方',
      tabEng: '研发工程',
      tabMcp: '连接器',
      tabDesign: '前端设计',
      tabQuality: '测试安全',
      tabKnowledge: '文档科研',
      tabZip: '零 Git .zip',
      starterPackLabel: '场景预设',
      starterPackAll: '全部插件',
      starterPackClear: '重置预设',
      searchPlaceholder: '搜索插件、技能、指令、MCP 或作者',
      compSearchPlaceholder: '搜索去重组件名称、描述或来源插件…',
      whatsInsideSearchPh: '筛选内部组件…',
      clearSearch: '清空搜索',
      scrollCatsAria: '向右滚动分类',
      riskAll: '全部',
      riskAllExplain: '显示全部安全等级的插件',
      riskPrompt: '纯提示词',
      riskMcp: '含 MCP',
      riskMcpShort: '含 MCP',
      riskCode: '可执行代码',
      riskTierLabel: '安全等级',
      sortFeatured: '精选优先',
      sortStars: '星标最多',
      sortLightest: '最省上下文',
      sortRecent: '最近更新',
      sortCaps: '能力最多',
      facetsBtn: '筛选',
      facetsCapTitle: '包含能力',
      facetsTypeTitle: '形态与分发',
      facetsQuickTitle: '快捷开关',
      typeAll: '全部',
      typePlugin: '单插件',
      typeMarketplace: '市场源',
      typeDirectory: '参考目录',
      typeArchive: '零 Git .zip',
      inLoadoutOnly: '仅看已加入方案',
      filterCountFmt: '显示 {shown} / {total} 项',
      resetAllBtn: '重置全部',
      chipCapPrefix: '能力: ',
      chipStackPrefix: '场景: ',
      chipQueryPrefix: '关键词: ',
      chipLoadout: '仅已选',
      detailMtZh: '中文机翻',
      detailMtOrig: '原文',
      detailMtBadge: '机翻',
      detailMtAria: '详情文档语言切换',
      lazyBodyNoMtNote: '实时拉取上游原文（大型仓库按需加载，暂未预译）',
      mtTranslatingNote: '正在调用浏览器本地模型翻译…',
      loginTabOpenedToast: '已在新标签页打开 ToolBay 授权，完成登录后请刷新本页面',
      loginPopupBlockedToast: '浏览器拦截了授权新标签页，请允许弹出窗口后重试',
      toList: '切换到列表视图',
      toGrid: '切换到卡片网格视图',
      addPack: '整组加入方案',
      toTeamBtn: '转为团队策略基线',
      clearBtn: '清除',
      sharedPackTitle: '已打开同事分享的插件组合',
      installEmbed: '安装',
      installCopy: '安装',
      cardActionSource: '添加源',
      cardActionRepo: '源码',
      detailInstallEmbed: '一键安装到 DSH',
      detailInstallCopy: '复制安装指令',
      detailAddSourceEmbed: '添加到 DSH 来源',
      detailAddSourceCopy: '复制添加来源指令',
      openSourceRepo: '打开源码仓库',
      browseRepoCta: '浏览源码仓库',
      embedSentToast: '已发送至 DSH，请在确认弹窗完成安装',
      copiedToast: '已复制到剪贴板',
      copiedInstallToast: '已复制安装指令，请粘贴到 DSH 对话框发送',
      copiedShareLinkToast: '已复制分享链接',
      copyFailedToast: '复制失败，请手动复制',
      inLoadout: '已加入方案',
      addToLoadout: '+ 加入方案',
      addToCustomMarket: '+ 加入自定义市场',
      inCustomMarket: '已在自定义市场',
      addToCustomPlugin: '+ 加入自定义插件',
      inCustomPlugin: '已加入插件篮子',
      copyShareLinkBtn: '复制分享链接',
      overviewSection: '概览',
      authorLabel: '作者',
      distLabel: '分发形态',
      contextLabel: '上下文开销',
      estTokensFmt: '预估 ~{tok} tok',
      updatedLabel: '更新 · 星标 · 协议',
      starsLabel: 'Repo 星标',
      updatedKpiLabel: '最近更新',
      shipsKpiLabel: '包含能力',
      sessionTokKpiLabel: '每次会话',
      riskKpiLabel: '风险等级',
      stageCostTitle: '三阶段上下文消耗模型',
      stageAlwaysLabel: '每次会话常驻',
      stageAlwaysNote: '启动即加载元数据与摘要说明',
      stageInvokeLabel: '调用时加载',
      stageInvokeNote: '按需展开完整正文或工具定义',
      stageExtraLabel: '仅需要时读取',
      stageExtraNote: '附属脚本 / 参考文件 ({count} 个)',
      whatsInsideTitle: '内部组件清单',
      safetySignalsTitle: '安全信号',
      commitLabel: '最近提交',
      syncErrorTag: '同步异常',
      introSection: '简介',
      skillsSection: '技能',
      agentsSection: '子专家',
      commandsSection: '快捷指令',
      hooksSection: '钩子',
      mcpSection: '连接器',
      lspSection: '语言引擎',
      outputStylesSection: '输出样式',
      readmeSection: '完整项目文档 / README.md',
      subPluginsSection: '包含插件列表',
      viewSourceFile: '在 GitHub 查看源文件',
      loadingDocsNote: '正在同步完整文档与组件正文…',
      loadingComponentBody: '正在从 GitHub 代理拉取完整正文…',
      proxyFetchError: '当前无法通过代理读取正文，可点击上方链接前往 GitHub 查看源文件。',
      readmeTruncatedNote: '提示：README 篇幅较长，已按 80 KiB 边界展示；完整原文请前往 GitHub 查看。',
      capabilitiesOverview: '包含能力概览',
      capabilitiesHonestNote: '完整组件清单与 SKILL.md 正文将在添加到 DSH 后由本机扫描解析，或直接前往源码仓库审阅。',
      installAuditSection: '安装方式与安全审计',
      directoryNotice: '这是一个社区聚合参考目录，请前往源码仓库挑选需要安装的单个项目。',
      emptyMarket: '没有匹配的条目，试试清空筛选条件或更换关键词。',
      resetBtn: '重置筛选',
      tagOfficial: '官方',
      tagCommunity: '社区',
      tagMarketplace: '市场源',
      tagDirectory: '目录',
      tagZip: '零 Git .zip',
      riskExplainPrompt: '仅包含 Markdown 技能与结构化指引，不在本机执行 Hook 脚本或语言引擎进程，适合团队默认放行。',
      riskExplainMcp: '包含外部或远程 MCP 连接器配置，安装后可访问对应服务接口，建议确认凭据作用域与白名单。',
      riskExplainCode: '包含本地 Hook 脚本或 LSP 语言服务，会在本机触发代码执行，建议审计后纳入白名单或锁定版本。',
      loginGateTitle: '登录后启用云端协作与托管工作台',
      loginGateDesc: '浏览插件市场、查看完整文档、本地打包 .zip 与策略校验均无需登录；创建可持久化的云端资产需要绑定 ToolBay 账号：',
      loginGateItem1: '保存并管理可分享的自定义市场链接（?collection= / ?pack=）',
      loginGateItem2: '提交 Git 仓库收录申请并实时追踪审核状态',
      loginGateItem3: '上传并版本化管理零 Git .zip 插件压缩包',
      loginGateItem4: '保存草稿、版本快照、发布团队治理策略并生成同事接收页（?policy=）',
      loginGateCta: '使用 ToolBay 账号登录',
      loginGateOfflineNote: '当前为本地离线/嵌入式预览环境，未检测到 ToolBay 登录服务；请在 ToolBay 在线网页端访问本页面以登录。',
      shareSub: '组装自定义市场（?collection= / marketplace.json）、零 Git 打包标准插件 .zip，或提交 Git 仓库。',
      shareTabPack: '自定义市场',
      shareTabZipBuilder: '自定义插件 .zip',
      shareTabAuthor: '作者发布台',
      shareEmptySelect: '请先添加至少 1 个插件或市场源',
      shareOnlySelected: '仅看已选',
      shareSearchPh: '搜索插件名或描述…',
      gitLookupBtn: '读取上游仓库',
      gitLookupLoading: '正在读取 GitHub 仓库信息…',
      gitLookup404: '未找到该 GitHub 仓库（404），请检查链接。',
      gitLookupFailed: '读取 GitHub 仓库信息失败，请稍后重试或直接提交推荐理由。',
      gitLookupNotFound: '未找到该 GitHub 仓库（404）或当前无法访问，请检查链接。',
      gitLookupInvalid: '请输入有效的 https:// 仓库或归档链接',
      gitLookupInvalidUrl: '请输入有效的 https:// 仓库或归档链接',
      gitLookupDeepWarn: '检测到深层路径或文件链接，提交前请确认是否为仓库根目录地址。',
      gitLookupProxyUnavailable: '当前为离线/本地预览环境，未连接 ToolBay 托管代理，无法在线拉取仓库星标与简介；你仍可直接填写推荐理由后提交收录。',
      gitLookupProxyUnavailableToast: '本地预览未连接 GitHub 代理，可直接提交推荐理由',
      gitLookupNonGithub: '已识别非 GitHub 仓库地址，暂不支持在线拉取星标与简介，可直接填写推荐理由提交。',
      gitRepoFallbackDesc: '（仓库暂无简介）',
      zipChoosePrimary: '选择 .zip 压缩包',
      zipSampleBtn: '加载示例 .zip 体检',
      zipSampleBanner: '当前为示例 .zip 体检结果（仅作安全演示，上传发布请先选择本地真实压缩包）',
      zipTarNotice: '客户端已计算 .tar.gz SHA-256；内部路径与组件结构将在 DSH 客户端解压时校验。',
      zipCopySha: '复制 SHA-256',
      zipDeleteVerTitle: '删除版本',
      zipDeleteConfirm: '确认删除 {pkg} v{ver}？',
      zipDeletedToast: '已删除 {pkg} v{ver}',
      zipLoginError: '登录 ToolBay 失败，请重试',
      zipLogoutError: '退出登录失败，请重试',
      zipUploadError: '上传发布失败：{err}',
      zipDeleteError: '删除版本失败：{err}',
      archiveErrNoFile: '未选择压缩包文件',
      archiveErrTooLarge: '压缩包超过 256 MiB 大小限制',
      archiveErrTooSmall: '文件过小，不是有效的 .zip 或 .tar.gz 压缩包',
      archiveErrInvalid: '文件格式无效，请选择完整的 .zip 或 .tar.gz 压缩包',
      archiveErrCorrupt: '压缩包目录结构损坏或文件不完整',
      archiveErrGeneric: '压缩包本地体检失败，请确认文件未损坏',
      govTabGroups: '策略与分组',
      govTabGuardrails: '准入与护栏',
      govTabSimulator: '生效模拟 & 版本历史',
      govTabDeploy: '分发与部署',
      footerNote: '共收录 {count} 个插件与市场源 · DSH Online Extension Market',
      close: '关闭',
      removeAria: '移除',
      polValidOk: 'Schema v2.0.0 校验通过',
      polExampleWarn: '提示：策略中仍包含 example.com 示例地址，下发前请替换为内网实际地址。',
      polShowCount: '显示 {shown} / {total} 项',
      polSurfaceChip: '锁定能力',
      inspectorIdle: '拖入或选择 .zip / .tar.gz 压缩包，或点击「加载示例 .zip 体检」查看 SHA-256 指纹与结构扫描。',
      inspectorUnsafe: '拦截：压缩包包含不安全路径（../ 或绝对路径）：{path}',
      inspectorOk: '通过：{files} 个文件 · 识别 {dialect} · 技能 {skills} / MCP {mcp} / 指令 {commands} / 专家 {agents}',
      capUnit: {
        skills: '技能',
        agents: '子专家',
        commands: '指令',
        hooks: '钩子',
        mcp: 'MCP',
        lsp: 'LSP',
        outputStyles: '样式'
      },
      capFacetLabel: {
        skills: '技能 Skills',
        agents: '子专家 Agents',
        commands: '快捷指令',
        hooks: '钩子 Hooks',
        mcp: '连接器 MCP',
        lsp: '语言引擎 LSP',
        outputStyles: '输出样式'
      },
      cats: {
        all: '全部',
        coding: '工程研发',
        workflow: '工作流',
        mcp: '连接器',
        design: '前端设计',
        testing: '测试验证',
        security: '安全审计',
        docs: '文档知识',
        devops: '运维部署',
        science: '科研计算',
        collection: '合集目录'
      }
    },
    en: {
      pageTitle: 'DSH Extension Market · Agent Plugins',
      brandTitle: 'Extension Market',
      navGroupDiscover: 'Discover',
      navGroupShare: 'Share & Build',
      navGroupPolicy: 'Governance',
      navMarketplaces: 'Marketplaces',
      navPlugins: 'Plugins',
      navCustomMarkets: 'Custom Markets',
      navCustomPlugin: 'Plugin .zip Builder',
      navAuthorPublish: 'Author Publish',
      navPolicy: 'Team Governance',
      navAdmin: 'Data Admin',
      navMarket: 'Discover',
      navMarketShort: 'Discover',
      navShare: 'Share & Build',
      navShareShort: 'Build',
      navPolicyShort: 'Policy',
      navAdminShort: 'Admin',
      navDrawerLabel: 'Navigation',
      signInBtn: 'Sign in',
      signOutBtn: 'Sign out',
      adminBadge: 'Admin',
      loadoutEmpty: 'Pack',
      loadoutCount: 'Pack · {count}',
      drawerTitle: 'My Pack ({count})',
      themeAria: 'Toggle color theme',
      langAria: 'Switch language',
      marketSubtitle: 'Discover audited plugins & marketplaces, browse deduplicated components, build zero-Git .zip plugins, and govern team policy v2.0.0.',
      marketplacesSubtitle: 'Browse curated plugin marketplaces and directories, inspect included plugins, and add sources to DSH.',
      tabAll: 'All',
      tabOfficial: 'Official',
      tabEng: 'Engineering',
      tabMcp: 'MCP',
      tabDesign: 'Design',
      tabQuality: 'Testing & Security',
      tabKnowledge: 'Docs & Research',
      tabZip: 'Zero-Git .zip',
      starterPackLabel: 'Starter Packs',
      starterPackAll: 'All Plugins',
      starterPackClear: 'Clear pack',
      searchPlaceholder: 'Search plugins, skills, commands, MCP, or author',
      compSearchPlaceholder: 'Search deduplicated component name, summary, or source plugin...',
      whatsInsideSearchPh: 'Filter components...',
      clearSearch: 'Clear search',
      scrollCatsAria: 'Scroll categories right',
      riskAll: 'All',
      riskAllExplain: 'Show plugins across all security risk tiers.',
      riskPrompt: 'Prompt-only',
      riskMcp: 'Remote MCP',
      riskMcpShort: 'MCP',
      riskCode: 'Local code',
      riskTierLabel: 'Risk Tier',
      sortFeatured: 'Featured',
      sortStars: 'Most Stars',
      sortLightest: 'Lightest context',
      sortRecent: 'Recently updated',
      sortCaps: 'Most capabilities',
      facetsBtn: 'Filters',
      facetsCapTitle: 'Capabilities',
      facetsTypeTitle: 'Type & Delivery',
      facetsQuickTitle: 'Quick Filter',
      typeAll: 'All',
      typePlugin: 'Single Plugin',
      typeMarketplace: 'Marketplace',
      typeDirectory: 'Directory',
      typeArchive: 'Zero-Git .zip',
      inLoadoutOnly: 'In My Pack only',
      filterCountFmt: 'Showing {shown} of {total}',
      resetAllBtn: 'Reset All',
      chipCapPrefix: 'Cap: ',
      chipStackPrefix: 'Pack: ',
      chipQueryPrefix: 'Query: ',
      chipLoadout: 'In Pack',
      detailMtZh: 'Chinese MT',
      detailMtOrig: 'Original',
      detailMtBadge: 'MT',
      detailMtAria: 'Toggle documentation language',
      lazyBodyNoMtNote: 'Fetched live from upstream (on-demand for large repos, pre-translation unavailable).',
      mtTranslatingNote: 'Translating on-device...',
      loginTabOpenedToast: 'Opened ToolBay sign-in in a new tab. Complete authorization there, then refresh this page.',
      loginPopupBlockedToast: 'Sign-in tab was blocked by your browser. Allow popups and try again.',
      toList: 'Switch to list view',
      toGrid: 'Switch to grid view',
      addPack: 'Add whole pack',
      toTeamBtn: 'Promote to policy baseline',
      clearBtn: 'Clear',
      sharedPackTitle: 'Shared Plugin Collection Loaded',
      installEmbed: 'Install',
      installCopy: 'Install',
      cardActionSource: 'Add Source',
      cardActionRepo: 'Repo',
      detailInstallEmbed: 'Install to DSH',
      detailInstallCopy: 'Copy Install Prompt',
      detailAddSourceEmbed: 'Add Source to DSH',
      detailAddSourceCopy: 'Copy Add-Source Prompt',
      openSourceRepo: 'Open Source Repo',
      browseRepoCta: 'Browse Source Repo',
      embedSentToast: 'Sent to DSH host. Confirm inside the dialog.',
      copiedToast: 'Copied to clipboard',
      copiedInstallToast: 'Copied install prompt — paste into DSH chat to install',
      copiedShareLinkToast: 'Copied share link',
      copyFailedToast: 'Copy failed; copy manually',
      inLoadout: 'In Pack',
      addToLoadout: '+ Add to Pack',
      addToCustomMarket: '+ Add to Custom Market',
      inCustomMarket: 'In Custom Market',
      addToCustomPlugin: '+ Add to Custom Plugin',
      inCustomPlugin: 'In Plugin Basket',
      copyShareLinkBtn: 'Copy Share Link',
      overviewSection: 'Overview',
      authorLabel: 'Author',
      distLabel: 'Delivery',
      contextLabel: 'Context Cost',
      estTokensFmt: 'Est. ~{tok} tok',
      updatedLabel: 'Updated · Stars · License',
      starsLabel: 'Repo stars',
      updatedKpiLabel: 'Updated',
      shipsKpiLabel: 'Ships',
      sessionTokKpiLabel: 'Every session',
      riskKpiLabel: 'Risk',
      stageCostTitle: '3-Stage Context Cost',
      stageAlwaysLabel: 'Every session',
      stageAlwaysNote: 'Loaded at startup (manifest & summaries)',
      stageInvokeLabel: 'When invoked',
      stageInvokeNote: 'Loaded on demand when skill/tool runs',
      stageExtraLabel: 'Only if needed',
      stageExtraNote: 'Extra scripts & assets ({count} files)',
      whatsInsideTitle: "What's inside",
      safetySignalsTitle: 'Safety signals',
      commitLabel: 'Latest Commit',
      syncErrorTag: 'Sync error',
      introSection: 'Description',
      skillsSection: 'Skills',
      agentsSection: 'Agents',
      commandsSection: 'Commands',
      hooksSection: 'Hooks',
      mcpSection: 'MCP Servers',
      lspSection: 'LSP Servers',
      outputStylesSection: 'Output Styles',
      readmeSection: 'Full Documentation / README.md',
      subPluginsSection: 'Included Plugins',
      viewSourceFile: 'View Source on GitHub',
      loadingDocsNote: 'Loading full documentation & component contents…',
      loadingComponentBody: 'Fetching full Markdown via GitHub proxy…',
      proxyFetchError: 'Unable to fetch full body via proxy right now; open the source file on GitHub above.',
      readmeTruncatedNote: 'Note: README capped at 80 KiB for fast delivery; open GitHub for the complete document.',
      capabilitiesOverview: 'Capabilities Overview',
      capabilitiesHonestNote: 'Full component inventory and SKILL.md contents are parsed locally after adding to DSH, or inspect directly in the source repository.',
      installAuditSection: 'Install & Security Audit',
      directoryNotice: 'This is a curated reference directory. Open the source repository to pick individual projects.',
      emptyMarket: 'No items match the current filters.',
      resetBtn: 'Reset Filters',
      tagOfficial: 'Official',
      tagCommunity: 'Community',
      tagMarketplace: 'Marketplace',
      tagDirectory: 'Directory',
      tagZip: 'Zero-Git .zip',
      riskExplainPrompt: 'Contains Markdown skills and prompts only. Zero local hook or binary execution; safe baseline default.',
      riskExplainMcp: 'Configures external or local MCP servers. Review credentials and endpoints before enabling org-wide.',
      riskExplainCode: 'Includes local hook scripts or LSP executables. Audit and pin source commits or SHA-256 digests.',
      loginGateTitle: 'Sign in to unlock Cloud Publishing & Saved Governance',
      loginGateDesc: 'Browsing, inspecting docs, local .zip building, and policy JSON preview/validation are open to everyone. Cloud persistence requires a ToolBay account:',
      loginGateItem1: 'Save and manage shareable custom market links (?collection= / ?pack=)',
      loginGateItem2: 'Submit Git repositories and track live admin review status',
      loginGateItem3: 'Upload and manage versioned zero-Git .zip archives in ToolBay Blobs',
      loginGateItem4: 'Save drafts, version snapshots, publish team policies, and share ?policy= receiver links',
      loginGateCta: 'Sign in with ToolBay',
      loginGateOfflineNote: 'Offline / embedded preview detected without ToolBay auth. Open the hosted web market to sign in.',
      shareSub: 'Assemble custom marketplaces (?collection= / marketplace.json), build zero-Git .zip plugins, or submit upstream repos.',
      shareTabPack: 'Custom Markets',
      shareTabZipBuilder: 'Plugin .zip Builder',
      shareTabAuthor: 'Author Publish',
      shareEmptySelect: 'Select at least 1 plugin or marketplace first',
      shareOnlySelected: 'Selected only',
      shareSearchPh: 'Filter plugins...',
      gitLookupBtn: 'Lookup Repo',
      gitLookupLoading: 'Fetching GitHub repository metadata...',
      gitLookup404: 'GitHub repository not found (404). Please check the URL.',
      gitLookupFailed: 'Failed to fetch GitHub repository metadata. Retry or submit directly.',
      gitLookupNotFound: 'GitHub repository not found (404) or unreachable. Verify the URL.',
      gitLookupInvalid: 'Enter a valid https:// repository or archive URL',
      gitLookupInvalidUrl: 'Enter a valid https:// repository or archive URL',
      gitLookupDeepWarn: 'Deep path or file URL detected — verify you intend to submit the repository root.',
      gitLookupProxyUnavailable:
        'Offline / local preview mode: ToolBay GitHub proxy is unavailable here, so stars and description cannot be fetched automatically. You can still fill in your rationale and submit.',
      gitLookupProxyUnavailableToast: 'Offline preview: GitHub proxy unavailable; you can still submit',
      gitLookupNonGithub: 'Non-GitHub repository URL parsed; live metadata lookup is only available for GitHub repos.',
      gitRepoFallbackDesc: '(No repository description)',
      zipChoosePrimary: 'Choose .zip Archive',
      zipSampleBtn: 'Test Sample .zip',
      zipSampleBanner: 'Showing sample .zip inspection (demo only — choose a real local .zip before uploading)',
      zipTarNotice: 'Computed .tar.gz SHA-256 locally; internal paths and components will be verified when DSH extracts the archive.',
      zipCopySha: 'Copy SHA-256',
      zipDeleteVerTitle: 'Delete version',
      zipDeleteConfirm: 'Delete {pkg} v{ver}?',
      zipDeletedToast: 'Deleted {pkg} v{ver}',
      zipLoginError: 'ToolBay sign-in failed; please retry',
      zipLogoutError: 'Sign out failed; please retry',
      zipUploadError: 'Upload failed: {err}',
      zipDeleteError: 'Failed to delete version: {err}',
      archiveErrNoFile: 'No archive file selected',
      archiveErrTooLarge: 'File exceeds 256 MiB limit',
      archiveErrTooSmall: 'File is too small to be a valid .zip or .tar.gz archive',
      archiveErrInvalid: 'Not a valid .zip or .tar.gz archive',
      archiveErrCorrupt: 'Corrupt or truncated .zip central directory',
      archiveErrGeneric: 'Archive inspection failed; verify the file is intact',
      govTabGroups: 'Policies & Groups',
      govTabGuardrails: 'Access & Guardrails',
      govTabSimulator: 'Simulator & Versions',
      govTabDeploy: 'Deploy & Distribute',
      footerNote: '{count} plugins & marketplaces · DSH Online Extension Market',
      close: 'Close',
      removeAria: 'Remove',
      polValidOk: 'Schema v2.0.0 Valid',
      polExampleWarn: 'Note: policy still contains example.com placeholder URLs. Replace before rolling out.',
      polShowCount: 'Showing {shown} of {total}',
      polSurfaceChip: 'Lock surfaces',
      inspectorIdle: 'Drop a .zip / .tar.gz file, or click "Test Sample .zip" to inspect SHA-256 and skills locally.',
      inspectorUnsafe: 'Blocked: archive contains unsafe traversal or absolute path: {path}',
      inspectorOk: 'Verified: {files} files · {dialect} · {skills} skills / {mcp} MCP / {commands} cmds / {agents} agents',
      capUnit: {
        skills: 'skills',
        agents: 'agents',
        commands: 'cmds',
        hooks: 'hooks',
        mcp: 'MCP',
        lsp: 'LSP',
        outputStyles: 'styles'
      },
      capFacetLabel: {
        skills: 'Skills',
        agents: 'Agents',
        commands: 'Commands',
        hooks: 'Hooks',
        mcp: 'MCP',
        lsp: 'LSP',
        outputStyles: 'Output Styles'
      },
      cats: {
        all: 'All',
        coding: 'Coding',
        workflow: 'Workflow',
        mcp: 'MCP',
        design: 'Design',
        testing: 'Testing',
        security: 'Security',
        docs: 'Docs',
        devops: 'DevOps',
        science: 'Science',
        collection: 'Collections'
      }
    }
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

  function resolveInitialTheme() {
    var paramTheme = urlParams.get('theme')
    if (paramTheme === 'dark' || paramTheme === 'light') return paramTheme
    var stored = readStorage(isEmbedDsh ? 'dsh_market_embed_theme' : 'dsh_market_theme', '')
    if (stored === 'dark' || stored === 'light') return stored
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }
    return 'light'
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function formatInlineCode(text) {
    return esc(text).replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
  }

  function formatStars(num) {
    var n = Number(num) || 0
    if (n <= 0) return ''
    if (n >= 100000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
    try {
      return n.toLocaleString('en-US')
    } catch (_err) {
      return String(n)
    }
  }

  function decodeBase64Utf8(b64) {
    try {
      var clean = String(b64 || '').replace(/\s+/g, '')
      if (!clean) return ''
      var bin = atob(clean)
      var bytes = new Uint8Array(bin.length)
      for (var i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i)
      }
      if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(bytes)
      }
      return decodeURIComponent(escape(bin))
    } catch (_err) {
      return ''
    }
  }

  function stripYamlFrontmatter(md) {
    return String(md || '').replace(/^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '')
  }

  function hasControlChars(str, allowMultiline) {
    for (var i = 0; i < str.length; i += 1) {
      var code = str.charCodeAt(i)
      if (allowMultiline && (code === 9 || code === 10 || code === 13)) continue
      if (code < 32 || code === 127) return true
    }
    return false
  }

  function hasTraversalSeg(pathStr) {
    return String(pathStr || '')
      .split(/[\\/]/)
      .some(function (seg) {
        return seg === '..'
      })
  }

  function isSafeHttpUrl(rawUrl) {
    var trimmed = String(rawUrl || '').trim()
    if (!trimmed || hasControlChars(trimmed) || /[\s"'<>`]/.test(trimmed)) return false
    if (!/^https?:\/\//i.test(trimmed)) return false
    try {
      var u = new URL(trimmed)
      return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname
    } catch (_err) {
      return false
    }
  }

  function formatInlineStyles(escapedStr) {
    return escapedStr
      .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+?)__/g, '<strong>$1</strong>')
      .replace(/~~([^~\n]+?)~~/g, '<del class="md-strike">$1</del>')
      .replace(/(^|[^\*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[\s(])_([^_\n]+?)_(?=$|[\s).,!?:;])/g, '$1<em>$2</em>')
  }

  function renderMarkdownInline(rawText) {
    var src = String(rawText || '').replace(/\u0000/g, '')
    var codeTokens = []
    var linkTokens = []

    function restoreInlineCodeTokensToRaw(str) {
      return String(str || '').replace(/\u0000IC_(\d+)\u0000/g, function (_m, i) {
        return (codeTokens[Number(i)] && codeTokens[Number(i)].raw) || ''
      })
    }

    function expandInnerLabelTokens(str) {
      var out = String(str || '')
      for (var pass = 0; pass < 2; pass += 1) {
        out = out.replace(/\u0000LN_(\d+)\u0000/g, function (_m, i) {
          var tok = linkTokens[Number(i)]
          return tok ? tok.labelHtml : ''
        })
      }
      return out
    }

    src = src.replace(/(`+)([^\n]*?)\1/g, function (full, _ticks, inner) {
      var idx = codeTokens.length
      codeTokens.push({
        html: '<code class="inline-code">' + esc(inner.trim()) + '</code>',
        raw: full
      })
      return '\u0000IC_' + idx + '\u0000'
    })

    src = src.replace(/\[!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, function (_m, alt, imgUrl, linkUrl) {
      var idx = linkTokens.length
      var rawLink = restoreInlineCodeTokensToRaw(linkUrl)
      var rawImg = restoreInlineCodeTokensToRaw(imgUrl)
      var labelHtml = formatInlineStyles(esc(alt || rawLink || rawImg))
      var anchorHtml = isSafeHttpUrl(rawLink) ? '<a class="md-link" href="' + esc(rawLink) + '" target="_blank" rel="noopener noreferrer">' + labelHtml + '</a>' : labelHtml
      linkTokens.push({ anchorHtml: anchorHtml, labelHtml: labelHtml })
      return '\u0000LN_' + idx + '\u0000'
    })

    src = src.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, function (_m, alt, url) {
      var idx = linkTokens.length
      var rawUrl = restoreInlineCodeTokensToRaw(url)
      var labelHtml = esc(alt || rawUrl)
      var anchorHtml = isSafeHttpUrl(rawUrl) ? '<a class="md-link" href="' + esc(rawUrl) + '" target="_blank" rel="noopener noreferrer">' + labelHtml + '</a>' : labelHtml
      linkTokens.push({ anchorHtml: anchorHtml, labelHtml: labelHtml })
      return '\u0000LN_' + idx + '\u0000'
    })

    src = src.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, function (_m, label, url) {
      var idx = linkTokens.length
      var rawUrl = restoreInlineCodeTokensToRaw(url)
      var labelHtml = expandInnerLabelTokens(formatInlineStyles(esc(label)))
      var anchorHtml = isSafeHttpUrl(rawUrl) ? '<a class="md-link" href="' + esc(rawUrl) + '" target="_blank" rel="noopener noreferrer">' + labelHtml + '</a>' : labelHtml
      linkTokens.push({ anchorHtml: anchorHtml, labelHtml: labelHtml })
      return '\u0000LN_' + idx + '\u0000'
    })

    var html = formatInlineStyles(esc(src))
    for (var p = 0; p < 2; p += 1) {
      html = html.replace(/\u0000LN_(\d+)\u0000/g, function (_m, i) {
        return (linkTokens[Number(i)] && linkTokens[Number(i)].anchorHtml) || ''
      })
    }
    html = html.replace(/\u0000IC_(\d+)\u0000/g, function (_m, i) {
      return (codeTokens[Number(i)] && codeTokens[Number(i)].html) || ''
    })
    return html
  }

  function splitTableRow(line) {
    var trimmed = line.trim()
    if (trimmed.charAt(0) === '|') trimmed = trimmed.slice(1)
    if (trimmed.charAt(trimmed.length - 1) === '|') trimmed = trimmed.slice(0, -1)
    return trimmed.split('|').map(function (c) {
      return c.trim()
    })
  }

  function renderMarkdownBlocks(text, codeBlocks) {
    var lines = text.split('\n')
    var out = []
    var i = 0

    function isBlockStart(line) {
      if (!line || !line.trim()) return true
      if (/^\u0000CB_\d+\u0000$/.test(line.trim())) return true
      if (/^#{1,6}\s+/.test(line)) return true
      if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) return true
      if (/^>\s?/.test(line)) return true
      if (/^\s*[-*+]\s+/.test(line)) return true
      if (/^\s*\d+\.\s+/.test(line)) return true
      return false
    }

    function parseListAt(startIdx, minIndent) {
      var firstLine = lines[startIdx]
      var firstUl = /^(\s*)([-*+])\s+(.*)$/.exec(firstLine)
      var firstOl = /^(\s*)(\d+)\.\s+(.*)$/.exec(firstLine)
      var isOrdered = !firstUl && Boolean(firstOl)
      var baseIndent = (firstUl ? firstUl[1] : firstOl ? firstOl[1] : '').length
      if (baseIndent < minIndent) return null
      var olStart = firstOl ? Math.max(1, Number(firstOl[2]) || 1) : 1
      var items = []
      var k = startIdx

      while (k < lines.length) {
        var cur = lines[k]
        var m = isOrdered ? /^(\s*)(\d+)\.\s+(.*)$/.exec(cur) : /^(\s*)[-*+]\s+(.*)$/.exec(cur)
        if (!m || m[1].length !== baseIndent) break
        var itemHtml = renderMarkdownInline(isOrdered ? m[3] : m[2])
        k += 1
        var subHtml = ''
        while (k < lines.length) {
          var subLine = lines[k]
          var subListMatch = /^(\s*)(?:[-*+]|\d+\.)\s+/.exec(subLine)
          if (subListMatch && subListMatch[1].length > baseIndent) {
            var nested = parseListAt(k, baseIndent + 1)
            if (nested) {
              subHtml += nested.html
              k = nested.nextIndex
              continue
            }
          }
          break
        }
        items.push('<li>' + itemHtml + subHtml + '</li>')
      }

      if (items.length === 0) return null
      var tagOpen = isOrdered ? '<ol class="md-list"' + (olStart !== 1 ? ' start="' + olStart + '"' : '') + '>' : '<ul class="md-list">'
      return { html: tagOpen + items.join('') + (isOrdered ? '</ol>' : '</ul>'), nextIndex: k }
    }

    while (i < lines.length) {
      var line = lines[i]
      var trimmed = line.trim()

      if (!trimmed) {
        i += 1
        continue
      }

      var cbMatch = /^\u0000CB_(\d+)\u0000$/.exec(trimmed)
      if (cbMatch) {
        var cb = codeBlocks[Number(cbMatch[1])]
        if (cb) {
          out.push(
            '<div class="md-pre-wrap">' + (cb.lang ? '<div class="md-code-lang">' + esc(cb.lang) + '</div>' : '') + '<pre class="md-pre"><code>' + cb.code + '</code></pre></div>'
          )
        }
        i += 1
        continue
      }

      var hMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed)
      if (hMatch) {
        var lvl = Math.min(4, hMatch[1].length)
        out.push('<h' + lvl + ' class="md-h' + lvl + '">' + renderMarkdownInline(hMatch[2].replace(/\s+#+\s*$/, '')) + '</h' + lvl + '>')
        i += 1
        continue
      }

      if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
        out.push('<hr class="md-hr" />')
        i += 1
        continue
      }

      if (line.indexOf('|') !== -1 && i + 1 < lines.length && /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?$/.test(lines[i + 1].trim())) {
        var headers = splitTableRow(line)
        i += 2
        var bodyRows = []
        while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') !== -1 && !/^\u0000CB_\d+\u0000$/.test(lines[i].trim())) {
          bodyRows.push(splitTableRow(lines[i]))
          i += 1
        }
        var thHtml = headers
          .map(function (h) {
            return '<th>' + renderMarkdownInline(h) + '</th>'
          })
          .join('')
        var tbHtml = bodyRows
          .map(function (row) {
            var cells = headers.map(function (_h, cIdx) {
              return '<td>' + renderMarkdownInline(row[cIdx] || '') + '</td>'
            })
            return '<tr>' + cells.join('') + '</tr>'
          })
          .join('')
        out.push('<div class="md-table-wrap"><table class="md-table"><thead><tr>' + thHtml + '</tr></thead><tbody>' + tbHtml + '</tbody></table></div>')
        continue
      }

      if (/^>\s?/.test(line)) {
        var quoteLines = []
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^>\s?/, ''))
          i += 1
        }
        out.push('<blockquote class="md-quote">' + renderMarkdownBlocks(quoteLines.join('\n'), codeBlocks) + '</blockquote>')
        continue
      }

      if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
        var parsedList = parseListAt(i, 0)
        if (parsedList) {
          out.push(parsedList.html)
          i = parsedList.nextIndex
          continue
        }
      }

      var paraLines = []
      while (i < lines.length && !isBlockStart(lines[i])) {
        if (lines[i].indexOf('|') !== -1 && i + 1 < lines.length && /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?$/.test(lines[i + 1].trim())) {
          break
        }
        paraLines.push(lines[i].trim())
        i += 1
      }
      if (paraLines.length > 0) {
        out.push('<p class="md-p">' + renderMarkdownInline(paraLines.join(' ')) + '</p>')
      } else {
        i += 1
      }
    }
    return out.join('')
  }

  function renderMarkdown(markdown) {
    var clean = String(markdown || '')
      .replace(/\u0000/g, '')
      .replace(/\r\n?/g, '\n')
      .trim()
    if (!clean) return ''

    var codeBlocks = []
    var lines = clean.split('\n')
    var outLines = []
    var inFence = false
    var fenceChar = ''
    var fenceLen = 0
    var fenceLang = ''
    var fenceBody = []

    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i]
      if (!inFence) {
        var openMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
        if (openMatch) {
          inFence = true
          fenceChar = openMatch[1].charAt(0)
          fenceLen = openMatch[1].length
          var info =
            String(openMatch[2] || '')
              .trim()
              .split(/\s+/)[0] || ''
          fenceLang = /^[A-Za-z0-9_.+-]{1,24}$/.test(info) ? info : ''
          fenceBody = []
          continue
        }
        outLines.push(line)
      } else {
        var closeMatch = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)
        if (closeMatch && closeMatch[1].charAt(0) === fenceChar && closeMatch[1].length >= fenceLen) {
          var cbIdx = codeBlocks.length
          codeBlocks.push({ lang: fenceLang, code: esc(fenceBody.join('\n')) })
          outLines.push('\u0000CB_' + cbIdx + '\u0000')
          inFence = false
          fenceChar = ''
          fenceLen = 0
          fenceLang = ''
          fenceBody = []
        } else {
          fenceBody.push(line)
        }
      }
    }
    if (inFence) {
      var cbIdx2 = codeBlocks.length
      codeBlocks.push({ lang: fenceLang, code: esc(fenceBody.join('\n')) })
      outLines.push('\u0000CB_' + cbIdx2 + '\u0000')
    }

    return '<div class="md-body">' + renderMarkdownBlocks(outLines.join('\n'), codeBlocks) + '</div>'
  }

  function pickText(map, locale, fallback) {
    if (!map) return fallback || ''
    if (typeof map === 'string') return map
    return map[locale] || map.zh || map.en || fallback || ''
  }

  function pickList(map, locale) {
    if (!map) return []
    if (Array.isArray(map)) return map
    return map[locale] || map.zh || map.en || []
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

  function sanitizeSafePluginId(raw, fallback) {
    var cleaned = String(raw || '')
      .trim()
      .replace(/[^A-Za-z0-9._@-]+/g, '-')
      .replace(/^[^A-Za-z0-9]+|-+$/g, '')
      .slice(0, 128)
    return cleaned || sanitizeSafeId(fallback, 'plugin')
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

  function validateVersionStr(raw) {
    var s = String(raw || '').trim()
    if (!s || s.length > 64 || s.indexOf('..') !== -1) return null
    return /^[A-Za-z0-9._+-]+$/.test(s) ? s : null
  }

  function totalCapCount(entry) {
    var caps = (entry && entry.capabilities) || {}
    return CAP_KEYS.reduce(function (sum, k) {
      return sum + (Number(caps[k]) || 0)
    }, 0)
  }

  function entryRiskTier(entry) {
    if (entry && (entry.riskTier === 'prompt-only' || entry.riskTier === 'remote-mcp' || entry.riskTier === 'local-code')) {
      return entry.riskTier
    }
    var caps = (entry && entry.capabilities) || {}
    if ((Number(caps.hooks) || 0) > 0 || (Number(caps.lsp) || 0) > 0) return 'local-code'
    if ((Number(caps.mcp) || 0) > 0) return 'remote-mcp'
    return 'prompt-only'
  }

  function entryDistribution(entry) {
    if (!entry) return 'git'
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
    if (!entry) return 0
    if (typeof entry.contextTokens === 'number' && entry.contextTokens > 0) return entry.contextTokens
    return Math.max(120, Math.round(totalCapCount(entry) * 90))
  }

  function formatTokens(num) {
    var n = Number(num) || 0
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
    return String(n)
  }

  function versionsForEntry(entry) {
    if (!entry || !Array.isArray(entry.versions)) return []
    return entry.versions.filter(function (v) {
      return v && v.version && v.archiveUrl
    })
  }

  function formatCapLabel(key, val, locale) {
    if (locale === 'en') {
      if (key === 'skills') return val + (val === 1 ? ' skill' : ' skills')
      if (key === 'agents') return val + (val === 1 ? ' agent' : ' agents')
      if (key === 'commands') return val + (val === 1 ? ' cmd' : ' cmds')
      if (key === 'hooks') return val + (val === 1 ? ' hook' : ' hooks')
      if (key === 'mcp') return val + ' MCP'
      if (key === 'lsp') return val + ' LSP'
      if (key === 'outputStyles') return val + (val === 1 ? ' style' : ' styles')
    }
    var dict = I18N[locale] || I18N.zh
    return val + ' ' + ((dict.capUnit && dict.capUnit[key]) || key)
  }

  function capSummaryText(entry, locale) {
    var caps = (entry && entry.capabilities) || {}
    var chunks = []
    CAP_KEYS.forEach(function (k) {
      var val = Number(caps[k]) || 0
      if (val > 0) chunks.push(formatCapLabel(k, val, locale))
    })
    if (chunks.length === 0) return (entry && entry.dialect) || 'plugin'
    if (chunks.length > 3) {
      return chunks.slice(0, 3).join(' · ') + ' +' + (chunks.length - 3)
    }
    return chunks.join(' · ')
  }

  function riskMeta(tier, locale) {
    var dict = I18N[locale] || I18N.zh
    if (tier === 'local-code') return { tier: tier, label: dict.riskCode, explain: dict.riskExplainCode }
    if (tier === 'remote-mcp') return { tier: tier, label: dict.riskMcp, explain: dict.riskExplainMcp }
    return { tier: 'prompt-only', label: dict.riskPrompt, explain: dict.riskExplainPrompt }
  }

  function renderSemanticCompBarHtml(entry) {
    var caps = (entry && entry.capabilities) || {}
    var total = totalCapCount(entry)
    if (total <= 0) {
      return '<div class="comp-bar" aria-hidden="true"></div>'
    }
    var segs = CAP_KEYS.map(function (k) {
      var val = Number(caps[k]) || 0
      if (val <= 0) return ''
      var cls = k === 'outputStyles' ? 'comp-seg-outputStyles' : 'comp-seg-' + k
      var pct = Math.max(4, Math.round((val / total) * 1000) / 10)
      return '<span class="comp-seg ' + cls + '" style="flex:' + val + ' 1 ' + pct + '%;"></span>'
    })
      .filter(Boolean)
      .join('')
    return '<div class="comp-bar" aria-hidden="true">' + segs + '</div>'
  }

  function renderTopCapSummaryHtml(entry, locale) {
    var caps = (entry && entry.capabilities) || {}
    var items = []
    CAP_KEYS.forEach(function (k) {
      var val = Number(caps[k]) || 0
      if (val > 0) items.push({ key: k, val: val })
    })
    items.sort(function (a, b) {
      return b.val - a.val
    })
    if (items.length === 0) {
      return '<span class="rc-comp-more">' + esc((entry && entry.dialect) || 'plugin') + '</span>'
    }
    var topTwo = items.slice(0, 2)
    var moreCount = items.length - 2
    return (
      topTwo
        .map(function (it) {
          return (
            '<span class="rc-comp-chip"><span class="comp-dot comp-dot-' +
            esc(it.key) +
            '" aria-hidden="true"></span><span>' +
            esc(formatCapLabel(it.key, it.val, locale)) +
            '</span></span>'
          )
        })
        .join('') + (moreCount > 0 ? '<span class="rc-comp-more">+' + moreCount + (locale === 'en' ? ' more' : ' 项') + '</span>' : '')
    )
  }

  function computeEntryStageTokens(entry, doc) {
    var alwaysTok = entryContextTokens(entry)
    var invokeTok = 0
    var extraFiles = 0
    var comps = (doc && doc.components) || (entry && entry.components) || {}
    var hasCompTokens = false
    COMP_KINDS.forEach(function (k) {
      var list = comps[k]
      if (!Array.isArray(list)) return
      list.forEach(function (c) {
        if (!c || typeof c !== 'object') return
        if (typeof c.invokeTokens === 'number' && c.invokeTokens > 0) {
          invokeTok += c.invokeTokens
          hasCompTokens = true
        } else if (typeof c.bodyMarkdown === 'string' && c.bodyMarkdown.length > 0) {
          invokeTok += Math.max(80, Math.ceil(c.bodyMarkdown.length / 4))
          hasCompTokens = true
        }
        if (typeof c.extraFilesCount === 'number' && c.extraFilesCount > 0) {
          extraFiles += c.extraFilesCount
        }
      })
    })
    if (!hasCompTokens) {
      invokeTok = Math.max(400, totalCapCount(entry) * 350)
    }
    return {
      alwaysTokens: alwaysTok,
      invokeTokens: invokeTok,
      extraFilesCount: extraFiles
    }
  }

  function buildSearchHaystack(entry) {
    var parts = [
      entry.id,
      entry.name,
      entry.author,
      entry.dialect,
      entry.entryType || 'plugin',
      entryRiskTier(entry),
      entryDistribution(entry),
      (entry.dialects || []).join(' '),
      (entry.categories || []).join(' '),
      (entry.tags || []).join(' '),
      pickText(entry.summary, 'zh', ''),
      pickText(entry.summary, 'en', ''),
      pickText(entry.description, 'zh', ''),
      pickText(entry.description, 'en', '')
    ]
    if (entry.components) {
      CAP_KEYS.forEach(function (cap) {
        var list = entry.components[cap]
        if (Array.isArray(list)) {
          list.forEach(function (item) {
            if (typeof item === 'string') parts.push(item)
            else if (item && typeof item === 'object') parts.push(item.name || '', item.description || '', item.descriptionZh || '')
          })
        }
      })
    }
    if (Array.isArray(entry.subPlugins)) {
      entry.subPlugins.forEach(function (sp) {
        if (sp && typeof sp === 'object') {
          parts.push(sp.name || '', sp.description || '', sp.descriptionZh || '', sp.category || '')
        }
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

  function pruneLoadoutIds() {
    var valid = {}
    entries.forEach(function (e) {
      valid[e.id] = true
    })
    state.loadoutIds = state.loadoutIds.filter(function (id) {
      return !!valid[id]
    })
    if (Array.isArray(state.customMarketIds)) {
      state.customMarketIds = state.customMarketIds.filter(function (id) {
        return !!valid[id]
      })
    }
  }

  function syncMergedEntries() {
    var byId = {}
    var merged = []
    curatedEntries.forEach(function (e) {
      if (!e || !e.id || e.enabled === false || byId[e.id]) return
      byId[e.id] = true
      merged.push(e)
    })
    hostedEntries.forEach(function (e) {
      if (!e || !e.id || e.enabled === false || byId[e.id]) return
      byId[e.id] = true
      merged.push(e)
    })
    entries = merged
    rebuildSearchIndex()
    if (typeof state !== 'undefined' && !state.bootHydrating) pruneLoadoutIds()
  }

  rebuildSearchIndex()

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
    var trimmed = String(rawQuery || '')
      .trim()
      .toLowerCase()
    if (!trimmed) return true
    var tokens = trimmed.split(/\s+/).filter(Boolean)
    return tokens.every(function (tok) {
      return expandTokenAliases(tok).some(function (form) {
        return item.haystack.indexOf(form) !== -1
      })
    })
  }

  function isArchiveEntry(entry) {
    return Boolean(entry && (entry.hostedDownloadUrl || entryDistribution(entry) === 'archive'))
  }

  function isMarketplaceOrDirectory(entry) {
    return Boolean(entry && (entry.entryType === 'marketplace' || entry.entryType === 'directory'))
  }

  function matchesDomainTab(entry, domainTab) {
    if (!domainTab || domainTab === 'all') return true
    if (domainTab === 'official') return !!entry.firstParty
    var cats = Array.isArray(entry.categories) ? entry.categories : []
    if (domainTab === 'eng') {
      return cats.some(function (c) {
        return c === 'coding' || c === 'workflow' || c === 'devops' || c === 'ops'
      })
    }
    if (domainTab === 'mcp') {
      return cats.indexOf('mcp') !== -1 || Boolean(entry.capabilities && Number(entry.capabilities.mcp) > 0)
    }
    if (domainTab === 'design') return cats.indexOf('design') !== -1
    if (domainTab === 'quality') {
      return cats.some(function (c) {
        return c === 'testing' || c === 'security'
      })
    }
    if (domainTab === 'knowledge') {
      return cats.some(function (c) {
        return c === 'docs' || c === 'science'
      })
    }
    return true
  }

  function matchesEntryTypeFilter(entry, etype) {
    if (!etype || etype === 'all') return true
    if (etype === 'archive') return isArchiveEntry(entry)
    return (entry.entryType || 'plugin') === etype
  }

  function matchesCapabilityFilters(entry, capFilters) {
    if (!Array.isArray(capFilters) || capFilters.length === 0) return true
    var caps = (entry && entry.capabilities) || {}
    return capFilters.every(function (cap) {
      return (Number(caps[cap]) || 0) > 0
    })
  }

  function filterEntries(opts) {
    var o = opts || {}
    var stackMap = null
    if (o.stackId) {
      var st = stacks.find(function (s) {
        return s.id === o.stackId
      })
      if (st && Array.isArray(st.pluginIds)) {
        stackMap = {}
        st.pluginIds.forEach(function (id) {
          stackMap[id] = true
        })
      }
    }
    var loadoutMap = null
    if (o.inLoadoutOnly && typeof state !== 'undefined' && Array.isArray(state.loadoutIds)) {
      loadoutMap = {}
      state.loadoutIds.forEach(function (id) {
        loadoutMap[id] = true
      })
    }

    var list = searchIndex
      .filter(function (item) {
        var e = item.entry
        if (o.scope === 'marketplaces' && !isMarketplaceOrDirectory(e)) return false
        if (o.scope === 'plugins' && isMarketplaceOrDirectory(e)) return false
        if (stackMap && !stackMap[e.id]) return false
        if (loadoutMap && !loadoutMap[e.id]) return false
        if (o.onlyOfficial && !e.firstParty) return false
        if (o.domainTab && o.domainTab !== 'all' && !matchesDomainTab(e, o.domainTab)) return false
        if (o.category && o.category !== 'all' && (e.categories || []).indexOf(o.category) === -1) return false
        if (o.riskFilter && o.riskFilter !== 'all' && entryRiskTier(e) !== o.riskFilter) return false
        if (o.delivery && o.delivery !== 'all' && entryDistribution(e) !== o.delivery) return false
        if (o.entryTypeFilter && o.entryTypeFilter !== 'all' && !matchesEntryTypeFilter(e, o.entryTypeFilter)) return false
        if (Array.isArray(o.capFilters) && o.capFilters.length > 0 && !matchesCapabilityFilters(e, o.capFilters)) return false
        return matchesQuery(item, o.query)
      })
      .map(function (item) {
        return item.entry
      })

    var sort = o.sort || 'featured'
    return list.sort(function (a, b) {
      if (sort === 'stars') {
        var starDiff = (Number(b.stars) || 0) - (Number(a.stars) || 0)
        if (starDiff !== 0) return starDiff
      }
      if (sort === 'recent') return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      if (sort === 'lightest') {
        var tokDiff = entryContextTokens(a) - entryContextTokens(b)
        if (tokDiff !== 0) return tokDiff
      }
      if (sort === 'caps' || sort === 'capabilities') {
        var capDiff = totalCapCount(b) - totalCapCount(a)
        if (capDiff !== 0) return capDiff
      }
      if (!!a.firstParty !== !!b.firstParty) return a.firstParty ? -1 : 1
      if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1
      var sDiff = (Number(b.stars) || 0) - (Number(a.stars) || 0)
      if (sDiff !== 0) return sDiff
      return totalCapCount(b) - totalCapCount(a)
    })
  }

  function computeLoadoutMetrics(ids) {
    var byId = {}
    entries.forEach(function (e) {
      byId[e.id] = e
    })
    var selected = []
    var totalTokens = 0
    var riskRank = 0
    ;(ids || []).forEach(function (id) {
      var e = byId[id]
      if (!e) return
      selected.push(e)
      totalTokens += entryContextTokens(e)
      var rt = entryRiskTier(e)
      var rk = rt === 'local-code' ? 2 : rt === 'remote-mcp' ? 1 : 0
      if (rk > riskRank) riskRank = rk
    })
    var maxRisk = riskRank === 2 ? 'local-code' : riskRank === 1 ? 'remote-mcp' : 'prompt-only'
    var level = totalTokens <= 3500 ? 'light' : totalTokens <= 7000 ? 'balanced' : 'heavy'
    return { entries: selected, count: selected.length, totalTokens: totalTokens, maxRisk: maxRisk, level: level }
  }

  /* Components Index Hydration & Cross-Repo Deduplication */
  var componentsById = {}
  var componentsByKind = {}
  COMP_KINDS.forEach(function (k) {
    componentsByKind[k] = []
  })

  function rebuildComponentsIndex(rawIdx) {
    var src = rawIdx && typeof rawIdx === 'object' ? rawIdx : {}
    var items = Array.isArray(src.items) ? src.items.slice() : []
    var seen = {}
    items.forEach(function (it) {
      if (it && it.id) seen[it.id] = it
    })

    // Supplement with any structured components on hydrated entries not yet in index
    entries.forEach(function (entry) {
      if (!entry || !entry.components) return
      COMP_KINDS.forEach(function (kind) {
        var list = entry.components[kind]
        if (!Array.isArray(list)) return
        list.forEach(function (c) {
          if (!c || typeof c !== 'object' || !c.name) return
          var norm = String(c.name).trim().toLowerCase().replace(/^\/+/, '').replace(/\s+/g, '-')
          var cid = kind + ':' + norm
          var alt = {
            pluginId: entry.id,
            pluginName: entry.name,
            author: entry.author || '',
            stars: Number(entry.stars) || 0,
            sourcePath: c.sourcePath || '',
            fileUrl: c.fileUrl || '',
            alwaysTokens: typeof c.alwaysTokens === 'number' && c.alwaysTokens > 0 ? c.alwaysTokens : 30,
            invokeTokens: typeof c.invokeTokens === 'number' ? c.invokeTokens : 220,
            extraFilesCount: typeof c.extraFilesCount === 'number' ? c.extraFilesCount : 0,
            description: c.description || c.name,
            descriptionZh: c.descriptionZh || '',
            hasBody: Boolean(c.bodyMarkdown || c.sourcePath),
            lazyBody: !c.bodyMarkdown
          }
          if (!seen[cid]) {
            var created = {
              id: cid,
              kind: kind,
              name: c.name,
              firstParty: Boolean(entry.firstParty),
              stars: Number(entry.stars) || 0,
              pluginsCount: 1,
              primaryPluginId: entry.id,
              primaryPluginName: entry.name,
              description: c.description || c.name,
              descriptionZh: c.descriptionZh || '',
              alwaysTokens: alt.alwaysTokens,
              invokeTokens: alt.invokeTokens,
              extraFilesCount: alt.extraFilesCount,
              argumentHint: c.argumentHint || '',
              model: c.model || '',
              hasBody: alt.hasBody,
              lazyBody: alt.lazyBody,
              bodyMarkdown: c.bodyMarkdown || '',
              bodyMarkdownZh: c.bodyMarkdownZh || '',
              alternatives: [alt]
            }
            seen[cid] = created
            items.push(created)
          } else {
            var cur = seen[cid]
            if (Array.isArray(cur.alternatives)) {
              var hasAlt = cur.alternatives.some(function (a) {
                return a && a.pluginId === entry.id
              })
              if (!hasAlt) {
                cur.alternatives.push(alt)
                cur.pluginsCount = cur.alternatives.length
              }
            }
          }
        })
      })
    })

    componentsById = {}
    COMP_KINDS.forEach(function (k) {
      componentsByKind[k] = []
    })
    items.forEach(function (it) {
      if (!it || !it.kind || !componentsByKind[it.kind]) return
      componentsById[it.id] = it
      componentsByKind[it.kind].push(it)
    })
  }

  function filterComponentsDirectory(kind) {
    var list = componentsByKind[kind] || []
    var q = String((state && state.compQuery) || '')
      .trim()
      .toLowerCase()
    var pFilter = (state && state.compPluginFilter) || ''
    var sort = (state && state.compSort) || 'stars'
    var tokens = q ? q.split(/\s+/).filter(Boolean) : []

    var filtered = list.filter(function (it) {
      if (pFilter) {
        var inAlts =
          it.primaryPluginId === pFilter ||
          (Array.isArray(it.alternatives) &&
            it.alternatives.some(function (a) {
              return a && a.pluginId === pFilter
            }))
        if (!inAlts) return false
      }
      if (tokens.length === 0) return true
      var hay = (
        it.name +
        ' ' +
        (it.description || '') +
        ' ' +
        (it.descriptionZh || '') +
        ' ' +
        (it.primaryPluginName || '') +
        ' ' +
        (it.alternatives || [])
          .map(function (a) {
            return (a.pluginName || '') + ' ' + (a.author || '')
          })
          .join(' ')
      ).toLowerCase()
      return tokens.every(function (tok) {
        return expandTokenAliases(tok).some(function (form) {
          return hay.indexOf(form) !== -1
        })
      })
    })

    return filtered.slice().sort(function (a, b) {
      if (sort === 'plugins') {
        var pd = (Number(b.pluginsCount) || 1) - (Number(a.pluginsCount) || 1)
        if (pd !== 0) return pd
      }
      if (sort === 'tokens') {
        var td = (Number(a.alwaysTokens) || 0) - (Number(b.alwaysTokens) || 0)
        if (td !== 0) return td
      }
      if (sort === 'name') {
        return String(a.name || '').localeCompare(String(b.name || ''))
      }
      if (!!a.firstParty !== !!b.firstParty) return a.firstParty ? -1 : 1
      var sd = (Number(b.stars) || 0) - (Number(a.stars) || 0)
      if (sd !== 0) return sd
      return String(a.name || '').localeCompare(String(b.name || ''))
    })
  }

  /* Deep Links, Copy & Telemetry */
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
    if (!isSafeHttpUrl(cleanBase)) cleanBase = 'http://localhost:3721'
    return cleanBase + '/' + hashPart
  }

  function setupCommandsFor(entry, locale, releaseVer) {
    var versions = versionsForEntry(entry)
    var rel =
      (releaseVer &&
        versions.find(function (v) {
          return v.version === releaseVer
        })) ||
      versions[0] ||
      null
    var isArchive = Boolean(rel) || entry.sourceKind === 'archive' || entryDistribution(entry) === 'archive'
    var url = (rel && rel.archiveUrl) || entry.sourceUrl || entry.repoUrl
    var selector = entry.pluginSelector || ''
    var target = selector || entry.name
    var sha = (rel && rel.sha256) || entry.sha256 || ''
    var ver = (rel && rel.version) || entry.version || ''
    var kind = isArchive ? 'archive' : 'git'
    var branch = isArchive ? '' : entry.branch || ''
    var dshLink = buildImportDeepLink(url, selector, branch, isArchive ? 'archive' : '', 'dsh://agent-plugins/import', sha, ver)
    var hashPart = buildImportDeepLink(url, selector, branch, isArchive ? 'archive' : '', '#/agent-plugins/import', sha, ver)
    var cliSteps = [
      '# 1. Install dsh-agent-plugins-market (if not installed)',
      'dsh plugin --profile default add dsh-agent-plugins-market',
      '# 2. Add source URL in DSH Settings -> Agent Plugins:',
      url,
      isArchive && sha ? '# SHA-256: ' + sha : '',
      entry.entryType === 'marketplace' ? '# 3. Browse & pick plugins from this source in DSH' : '# 3. Install plugin: ' + target
    ]
      .filter(Boolean)
      .join('\n')

    var chatPrompt = ''
    if (entry.entryType === 'directory') {
      chatPrompt = locale === 'en' ? 'Open source repository to browse projects: ' + entry.repoUrl : '打开源码仓库挑选所需项目：' + entry.repoUrl
    } else if (entry.entryType === 'marketplace') {
      chatPrompt =
        locale === 'en'
          ? 'Please add plugin source ' + url + ' and list its available plugins for me to choose from'
          : '请帮我添加插件来源 ' + url + '，并列出其中的可用插件供我挑选'
    } else if (entry.firstParty) {
      chatPrompt = locale === 'en' ? 'Please install ' + entry.id + ' from the built-in official source' : '请直接从内置官方来源安装 ' + entry.id
    } else {
      chatPrompt = locale === 'en' ? 'Please add source ' + url + ' and install ' + target : '请帮我添加来源 ' + url + ' 并安装 ' + target
    }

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

  function safeTrack(eventName, props) {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.track === 'function') {
        window.ToolBay.track(eventName, Object.assign({ lang: state.locale }, props || {}))
      }
    } catch (_err) {
      // ignore offline telemetry
    }
  }

  var loggedMisses = {}
  function recordSearchMiss(query) {
    var trimmed = String(query || '').trim()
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

  function getPublicBaseUrl() {
    var rawHref = String((typeof window !== 'undefined' && window.location && window.location.href) || '')
    if (/^https?:/i.test(rawHref)) {
      try {
        var u = new URL(rawHref)
        return u.origin + u.pathname
      } catch (_err) {}
    }
    return PUBLIC_MARKET_ORIGIN
  }

  function encodePackUrl(ids) {
    var clean = (ids || []).filter(Boolean)
    if (clean.length === 0) return ''
    var rawHref = String((typeof window !== 'undefined' && window.location && window.location.href) || '')
    var base = /^https?:/i.test(rawHref) ? rawHref.split('#')[0] : PUBLIC_MARKET_ORIGIN
    return base + '#pack=' + encodeURIComponent(clean.join(','))
  }

  function encodePackSlugUrl(packId, paramName) {
    var key = paramName === 'collection' ? 'collection' : 'pack'
    return getPublicBaseUrl() + '?' + key + '=' + encodeURIComponent(String(packId || ''))
  }

  function encodePolicySlugUrl(policyId) {
    return getPublicBaseUrl() + '?policy=' + encodeURIComponent(String(policyId || ''))
  }

  function decodePackHash() {
    try {
      var hash = String((typeof window !== 'undefined' && window.location && window.location.hash) || '')
      if (!hash || /(?:^|[#&?])tb_auth_code=/.test(hash)) return []
      var m = /(?:^|[#&?])pack=([^&]+)/.exec(hash)
      if (!m) return []
      return decodeURIComponent(m[1])
        .split(',')
        .map(function (s) {
          return s.trim()
        })
        .filter(Boolean)
    } catch (_err) {
      return []
    }
  }

  function buildShareMessage(selectedEntries, locale, packTitle, overrideUrl) {
    if (!selectedEntries || selectedEntries.length === 0) return ''
    var metrics = computeLoadoutMetrics(
      selectedEntries.map(function (e) {
        return e.id
      })
    )
    var title = packTitle || (locale === 'en' ? 'Recommended DSH Plugin Collection' : '推荐一套 DSH 插件组合')
    var url =
      overrideUrl ||
      encodePackUrl(
        selectedEntries.map(function (e) {
          return e.id
        })
      )
    var lines = [locale === 'en' ? title : '【' + title + '】']
    if (locale === 'en') {
      lines.push(
        selectedEntries.length +
          (selectedEntries.length === 1 ? ' plugin' : ' plugins') +
          ' · ~' +
          formatTokens(metrics.totalTokens) +
          ' tok · ' +
          riskMeta(metrics.maxRisk, 'en').label
      )
    } else {
      lines.push('共 ' + selectedEntries.length + ' 项插件 · 约 ' + formatTokens(metrics.totalTokens) + ' token 上下文 · 最高风险：' + riskMeta(metrics.maxRisk, 'zh').label)
    }
    lines.push('')
    selectedEntries.forEach(function (e, idx) {
      lines.push(idx + 1 + '. ' + e.name + ' - ' + pickText(e.summary, locale, ''))
    })
    lines.push('')
    lines.push(locale === 'en' ? 'Open collection link:' : '打开集合直达链接：')
    lines.push(url)
    lines.push('')
    lines.push(locale === 'en' ? 'Or ask DSH in chat:' : '或在 DSH 对话框发送一键安装：')
    selectedEntries.forEach(function (e) {
      lines.push(setupCommandsFor(e, locale).chat)
    })
    return lines.join('\n')
  }

  function parseRepoUrl(raw) {
    var trimmed = String(raw || '').trim()
    if (!trimmed) return { valid: false }
    var u
    try {
      u = new URL(trimmed)
    } catch (_err) {
      return { valid: false }
    }
    if (!/^https?:$/i.test(u.protocol) || !u.hostname) return { valid: false }
    if (/\.(zip|tar\.gz|tgz|tar)$/i.test(u.pathname)) {
      return {
        valid: true,
        isArchive: true,
        host: u.hostname,
        cleanUrl: 'https://' + u.hostname + u.pathname,
        pluginId: sanitizeSafeId(
          u.pathname
            .split('/')
            .pop()
            .replace(/\.(zip|tar\.gz|tgz|tar)$/i, ''),
          'archive-pack'
        )
      }
    }
    var segs = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean)
    if (segs.length < 2) return { valid: false }
    var owner = segs[0]
    var repo = segs[1].replace(/\.git$/i, '')
    if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return { valid: false }
    return {
      valid: true,
      isArchive: false,
      isDeepPath: segs.length > 2,
      host: u.hostname,
      owner: owner,
      repo: repo,
      pluginId: sanitizeSafeId(repo, 'custom-plugin'),
      cleanUrl: 'https://' + u.hostname + '/' + owner + '/' + repo
    }
  }

  /* Pure-JS SHA-256 fallback so non-HTTPS local preview computes valid 64-hex checksums */
  function pureSha256Hex(bytes) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
      0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
      0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
      0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
    var len = bytes.length
    var bitLen = len * 8
    var withOne = len + 1
    var padLen = withOne % 64 <= 56 ? 56 - (withOne % 64) : 120 - (withOne % 64)
    var buf = new Uint8Array(withOne + padLen + 8)
    buf.set(bytes)
    buf[len] = 0x80
    var view = new DataView(buf.buffer)
    view.setUint32(buf.length - 8, Math.floor(bitLen / 0x100000000), false)
    view.setUint32(buf.length - 4, bitLen >>> 0, false)
    var W = new Uint32Array(64)
    function rotr(x, n) {
      return (x >>> n) | (x << (32 - n))
    }
    for (var offset = 0; offset < buf.length; offset += 64) {
      for (var n = 0; n < 16; n++) W[n] = view.getUint32(offset + n * 4, false)
      for (var n2 = 16; n2 < 64; n2++) {
        var s0 = rotr(W[n2 - 15], 7) ^ rotr(W[n2 - 15], 18) ^ (W[n2 - 15] >>> 3)
        var s1 = rotr(W[n2 - 2], 17) ^ rotr(W[n2 - 2], 19) ^ (W[n2 - 2] >>> 10)
        W[n2] = (W[n2 - 16] + s0 + W[n2 - 7] + s1) >>> 0
      }
      var a = H[0],
        b = H[1],
        c = H[2],
        d = H[3],
        e = H[4],
        f = H[5],
        g = H[6],
        h = H[7]
      for (var i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
        var ch = (e & f) ^ (~e & g)
        var temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
        var maj = (a & b) ^ (a & c) ^ (b & c)
        var temp2 = (S0 + maj) >>> 0
        h = g
        g = f
        f = e
        e = (d + temp1) >>> 0
        d = c
        c = b
        b = a
        a = (temp1 + temp2) >>> 0
      }
      H[0] = (H[0] + a) >>> 0
      H[1] = (H[1] + b) >>> 0
      H[2] = (H[2] + c) >>> 0
      H[3] = (H[3] + d) >>> 0
      H[4] = (H[4] + e) >>> 0
      H[5] = (H[5] + f) >>> 0
      H[6] = (H[6] + g) >>> 0
      H[7] = (H[7] + h) >>> 0
    }
    return H.map(function (x) {
      return ('00000000' + x.toString(16)).slice(-8)
    }).join('')
  }

  function sha256HexFromBuffer(buf) {
    var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
      return window.crypto.subtle
        .digest('SHA-256', bytes)
        .then(function (digest) {
          return Array.from(new Uint8Array(digest))
            .map(function (b) {
              return ('00' + b.toString(16)).slice(-2)
            })
            .join('')
        })
        .catch(function () {
          return pureSha256Hex(bytes)
        })
    }
    return Promise.resolve(pureSha256Hex(bytes))
  }

  /* Pure-JS IEEE 802.3 CRC32 & RFC-compliant PKZIP Stored Builder (Zero-Git Custom Plugin) */
  var CRC32_TABLE = (function () {
    var tbl = new Uint32Array(256)
    for (var i = 0; i < 256; i += 1) {
      var c = i
      for (var k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      }
      tbl[i] = c >>> 0
    }
    return tbl
  })()

  function crc32Bytes(bytes) {
    var crc = 0xffffffff
    for (var i = 0; i < bytes.length; i += 1) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
  }

  function sanitizeZipPath(rawPath) {
    var s = String(rawPath || '')
    if (!s || s.indexOf('\0') !== -1 || hasControlChars(s)) {
      throw new Error('Invalid ZIP path: control characters or NUL byte')
    }
    if (s.charAt(0) === '/' || s.indexOf('\\') !== -1 || /^[A-Za-z]:/.test(s)) {
      throw new Error('Invalid ZIP path: absolute or backslash path rejected: ' + s)
    }
    var segs = s.split('/')
    for (var i = 0; i < segs.length; i += 1) {
      if (!segs[i] || segs[i] === '.' || segs[i] === '..') {
        throw new Error('Invalid ZIP path: traversal or empty segment rejected: ' + s)
      }
    }
    return s
  }

  function encodeUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str || ''))
    var out = []
    var s = unescape(encodeURIComponent(String(str || '')))
    for (var i = 0; i < s.length; i += 1) out.push(s.charCodeAt(i) & 0xff)
    return new Uint8Array(out)
  }

  function buildPkzipBytes(fileSpecs) {
    if (!Array.isArray(fileSpecs) || fileSpecs.length === 0) {
      throw new Error('Cannot build empty ZIP archive')
    }
    if (fileSpecs.length > 5000) {
      throw new Error('Too many ZIP entries (max 5000)')
    }
    var now = new Date()
    var dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f)
    var dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f)

    var seenPaths = {}
    var localParts = []
    var centralParts = []
    var offset = 0
    var totalDataBytes = 0
    var MAX_ZIP_PAYLOAD_BYTES = 64 * 1024 * 1024
    var fileList = []

    fileSpecs.forEach(function (spec) {
      var cleanPath = sanitizeZipPath(spec.path)
      if (seenPaths[cleanPath]) throw new Error('Duplicate ZIP path: ' + cleanPath)
      seenPaths[cleanPath] = true
      var nameBytes = encodeUtf8Bytes(cleanPath)
      var dataBytes = spec.data instanceof Uint8Array ? spec.data : encodeUtf8Bytes(spec.data)
      totalDataBytes += dataBytes.length
      if (totalDataBytes > MAX_ZIP_PAYLOAD_BYTES) {
        throw new Error('ZIP payload exceeds 64 MiB limit')
      }
      var crc = crc32Bytes(dataBytes)

      var lh = new Uint8Array(30 + nameBytes.length + dataBytes.length)
      var lv = new DataView(lh.buffer)
      lv.setUint32(0, 0x04034b50, true)
      lv.setUint16(4, 20, true) // version needed
      lv.setUint16(6, 0x0800, true) // UTF-8 filename flag
      lv.setUint16(8, 0, true) // stored (method 0)
      lv.setUint16(10, dosTime, true)
      lv.setUint16(12, dosDate, true)
      lv.setUint32(14, crc, true)
      lv.setUint32(18, dataBytes.length, true)
      lv.setUint32(22, dataBytes.length, true)
      lv.setUint16(26, nameBytes.length, true)
      lv.setUint16(28, 0, true)
      lh.set(nameBytes, 30)
      lh.set(dataBytes, 30 + nameBytes.length)
      localParts.push(lh)

      var ch = new Uint8Array(46 + nameBytes.length)
      var cv = new DataView(ch.buffer)
      cv.setUint32(0, 0x02014b50, true)
      cv.setUint16(4, 20, true)
      cv.setUint16(6, 20, true)
      cv.setUint16(8, 0x0800, true)
      cv.setUint16(10, 0, true)
      cv.setUint16(12, dosTime, true)
      cv.setUint16(14, dosDate, true)
      cv.setUint32(16, crc, true)
      cv.setUint32(20, dataBytes.length, true)
      cv.setUint32(24, dataBytes.length, true)
      cv.setUint16(28, nameBytes.length, true)
      cv.setUint16(30, 0, true)
      cv.setUint16(32, 0, true)
      cv.setUint16(34, 0, true)
      cv.setUint16(36, 0, true)
      cv.setUint32(38, 0, true)
      cv.setUint32(42, offset, true)
      ch.set(nameBytes, 46)
      centralParts.push(ch)

      offset += lh.length
      fileList.push({ path: cleanPath, size: dataBytes.length })
    })

    var cdSize = centralParts.reduce(function (s, p) {
      return s + p.length
    }, 0)
    var eocd = new Uint8Array(22)
    var ev = new DataView(eocd.buffer)
    ev.setUint32(0, 0x06054b50, true)
    ev.setUint16(4, 0, true)
    ev.setUint16(6, 0, true)
    ev.setUint16(8, fileSpecs.length, true)
    ev.setUint16(10, fileSpecs.length, true)
    ev.setUint32(12, cdSize, true)
    ev.setUint32(16, offset, true)
    ev.setUint16(20, 0, true)

    var totalLen = offset + cdSize + 22
    var out = new Uint8Array(totalLen)
    var cursor = 0
    localParts.forEach(function (p) {
      out.set(p, cursor)
      cursor += p.length
    })
    centralParts.forEach(function (p) {
      out.set(p, cursor)
      cursor += p.length
    })
    out.set(eocd, cursor)
    return { bytes: out, files: fileList }
  }

  function resolveBasketItemMarkdown(item) {
    if (item && item.bodyMarkdown && String(item.bodyMarkdown).trim()) return String(item.bodyMarkdown)
    if (item && item.pluginId) {
      var entry = findEntry(item.pluginId)
      if (entry) {
        var doc = getMergedEntryDoc(entry)
        var list = (doc.components && doc.components[item.kind]) || []
        var match = list.find(function (c) {
          return c && (c.sourcePath === item.sourcePath || c.name === item.name)
        })
        if (match && match.bodyMarkdown) return String(match.bodyMarkdown)
      }
    }
    var rawKey = (item.pluginId || '') + '::' + (item.sourcePath || item.kind + ':' + item.name)
    if (rawFileCache[rawKey] && rawFileCache[rawKey].markdown) return String(rawFileCache[rawKey].markdown)
    return '# ' + (item.name || 'component') + '\n\n' + (item.description || 'Assembled via DSH Online Market.')
  }

  function buildStandardPluginZip(opts, basketItems) {
    var pluginId = sanitizeSafeId(opts.pluginId || 'custom-plugin', 'custom-plugin')
    var version = validateVersionStr(opts.version || '1.0.0') || '1.0.0'
    var description = String(opts.description || '').trim() || 'Custom assembled DSH plugin'
    var authorName = String(opts.author || '').trim() || 'dsh-builder'

    var manifest = {
      name: pluginId,
      version: version,
      description: description,
      author: { name: authorName }
    }

    var fileSpecs = [{ path: '.claude-plugin/plugin.json', data: JSON.stringify(manifest, null, 2) + '\n' }]
    var usedSlugs = {}
    var mcpServers = {}
    var hooksEntries = []
    var lspServers = {}

    function uniqueSlug(kind, rawName) {
      var base = sanitizeSafeId(String(rawName || '').replace(/^\/+/, ''), 'item')
      var key = kind + ':' + base
      if (!usedSlugs[key]) {
        usedSlugs[key] = 1
        return base
      }
      usedSlugs[key] += 1
      return base + '-' + usedSlugs[key]
    }

    ;(basketItems || []).forEach(function (item) {
      if (!item || !item.kind) return
      var slug = uniqueSlug(item.kind, item.name)
      var mdBody = resolveBasketItemMarkdown(item)
      var safeDesc = String(item.description || item.name || '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
      if (item.kind === 'skills') {
        var skillDoc = '---\nname: ' + slug + '\ndescription: ' + JSON.stringify(safeDesc) + '\n---\n\n' + stripYamlFrontmatter(mdBody).trim() + '\n'
        fileSpecs.push({ path: 'skills/' + slug + '/SKILL.md', data: skillDoc })
      } else if (item.kind === 'agents') {
        var agentDoc = '---\nname: ' + slug + '\ndescription: ' + JSON.stringify(safeDesc) + '\n---\n\n' + stripYamlFrontmatter(mdBody).trim() + '\n'
        fileSpecs.push({ path: 'agents/' + slug + '.md', data: agentDoc })
      } else if (item.kind === 'commands') {
        var cmdDoc = '---\ndescription: ' + JSON.stringify(safeDesc) + '\n---\n\n' + stripYamlFrontmatter(mdBody).trim() + '\n'
        fileSpecs.push({ path: 'commands/' + slug + '.md', data: cmdDoc })
      } else if (item.kind === 'outputStyles') {
        var styleDoc = '---\nname: ' + slug + '\ndescription: ' + JSON.stringify(safeDesc) + '\n---\n\n' + stripYamlFrontmatter(mdBody).trim() + '\n'
        fileSpecs.push({ path: 'output-styles/' + slug + '.md', data: styleDoc })
      } else if (item.kind === 'mcp') {
        mcpServers[slug] = {
          command: item.command || 'npx',
          args: Array.isArray(item.args) ? item.args : ['-y', String(item.name || slug)],
          description: safeDesc
        }
      } else if (item.kind === 'hooks') {
        hooksEntries.push({
          name: item.name || slug,
          event: item.event || 'PreToolUse',
          description: safeDesc
        })
      } else if (item.kind === 'lsp') {
        lspServers[slug] = {
          command: item.command || slug,
          description: safeDesc
        }
      }
    })

    if (Object.keys(mcpServers).length > 0) {
      fileSpecs.push({ path: '.mcp.json', data: JSON.stringify({ mcpServers: mcpServers }, null, 2) + '\n' })
    }
    if (hooksEntries.length > 0) {
      fileSpecs.push({ path: 'hooks/hooks.json', data: JSON.stringify({ hooks: hooksEntries }, null, 2) + '\n' })
    }
    if (Object.keys(lspServers).length > 0) {
      fileSpecs.push({ path: '.lsp.json', data: JSON.stringify({ lspServers: lspServers }, null, 2) + '\n' })
    }

    var built = buildPkzipBytes(fileSpecs)
    return sha256HexFromBuffer(built.bytes).then(function (sha256) {
      return {
        pluginId: pluginId,
        version: version,
        fileName: pluginId + '-' + version + '.zip',
        bytes: built.bytes,
        sha256: sha256,
        files: built.files
      }
    })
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
    var styleSet = {}
    unwrapped.forEach(function (p) {
      var sm = /^(?:.*\/)?skills\/([^/]+)\/SKILL\.md$/i.exec(p)
      if (sm) skillSet[sm[1]] = true
      var cm = /^(?:.*\/)?commands\/([^/]+)\.md$/i.exec(p)
      if (cm) cmdSet[cm[1]] = true
      var am = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
      if (am) agentSet[am[1]] = true
      var ym = /^(?:.*\/)?output-styles\/([^/]+)\.md$/i.exec(p)
      if (ym) styleSet[ym[1]] = true
    })

    return {
      dialect: dialect,
      fileCount: unwrapped.length,
      files: unwrapped.slice(0, 60),
      capabilities: {
        skills: Object.keys(skillSet).length,
        commands: Object.keys(cmdSet).length,
        agents: Object.keys(agentSet).length,
        outputStyles: Object.keys(styleSet).length,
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

  function archiveError(key, fallback) {
    var err = new Error(fallback)
    err.errorKey = key
    return err
  }

  function inspectArchiveBuffer(buf, fileName) {
    return sha256HexFromBuffer(buf).then(function (sha256) {
      var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
      if (bytes.length < 10) throw archiveError('archiveErrTooSmall', 'File too small')
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
        return {
          format: 'targz',
          fileName: fileName || 'package.tar.gz',
          sha256: sha256,
          fileCount: 0,
          files: [],
          dialect: 'tar.gz',
          capabilities: { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 },
          unsafePath: ''
        }
      }
      if (bytes.length < 22) throw archiveError('archiveErrInvalid', 'Not a valid .zip or .tar.gz archive')
      var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      var minOff = Math.max(0, bytes.length - 65557)
      var eocdOff = -1
      for (var pos = bytes.length - 22; pos >= minOff; pos -= 1) {
        if (view.getUint32(pos, true) === 0x06054b50) {
          eocdOff = pos
          break
        }
      }
      if (eocdOff === -1) throw archiveError('archiveErrInvalid', 'Not a valid .zip or .tar.gz archive')
      var totalEntries = view.getUint16(eocdOff + 10, true)
      var cdOffset = view.getUint32(eocdOff + 16, true)
      if (cdOffset > eocdOff || (totalEntries > 0 && cdOffset + 46 > eocdOff)) {
        throw archiveError('archiveErrCorrupt', 'Corrupt or truncated .zip central directory')
      }
      var cursor = cdOffset
      var decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null
      var paths = []
      var unsafePath = ''
      for (var i = 0; i < Math.min(totalEntries, 5000) && cursor + 46 <= bytes.length; i += 1) {
        if (view.getUint32(cursor, true) !== 0x02014b50) break
        var nameLen = view.getUint16(cursor + 28, true)
        var extraLen = view.getUint16(cursor + 30, true)
        var commentLen = view.getUint16(cursor + 32, true)
        if (cursor + 46 + nameLen > bytes.length) {
          throw archiveError('archiveErrCorrupt', 'Corrupt or truncated .zip central directory')
        }
        var nameSlice = bytes.subarray(cursor + 46, cursor + 46 + nameLen)
        var entryName = decoder ? decoder.decode(nameSlice) : String.fromCharCode.apply(null, nameSlice)
        if (
          !unsafePath &&
          (entryName.indexOf('\0') !== -1 ||
            hasControlChars(entryName) ||
            entryName.split(/[\\/]/).indexOf('..') !== -1 ||
            entryName.charAt(0) === '/' ||
            entryName.indexOf('\\') !== -1 ||
            /^[A-Za-z]:/.test(entryName))
        ) {
          unsafePath = entryName
        }
        paths.push(entryName)
        cursor += 46 + nameLen + extraLen + commentLen
      }
      if (totalEntries > 0 && paths.length === 0) {
        throw archiveError('archiveErrCorrupt', 'Corrupt or truncated .zip central directory')
      }
      var classified = classifyArchivePaths(paths)
      return {
        format: 'zip',
        fileName: fileName || 'package.zip',
        sha256: sha256,
        unsafePath: unsafePath,
        fileCount: classified.fileCount,
        files: classified.files,
        dialect: classified.dialect,
        capabilities: classified.capabilities
      }
    })
  }

  function inspectArchiveFile(file) {
    if (!file) return Promise.reject(archiveError('archiveErrNoFile', 'No file selected'))
    if (file.size > 256 * 1024 * 1024) return Promise.reject(archiveError('archiveErrTooLarge', 'File exceeds 256 MiB limit'))
    return file.arrayBuffer().then(
      function (buf) {
        return inspectArchiveBuffer(buf, file.name)
      },
      function () {
        throw archiveError('archiveErrGeneric', 'Archive inspection failed')
      }
    )
  }

  function createSampleZipInspection() {
    var files = [
      { path: '.claude-plugin/plugin.json', data: '{"name":"team-ops-pack","version":"1.2.0","description":"Team weekly ops skills"}' },
      { path: 'skills/weekly-ops-rollup/SKILL.md', data: '# Weekly Ops Rollup\nSummarize KPIs calmly.' },
      { path: 'skills/kpi-check/SKILL.md', data: '# KPI Check\nAudit anomalies.' },
      { path: 'commands/weekly-report.md', data: '# /weekly-report\nGenerate Friday brief.' }
    ]
    var built = buildPkzipBytes(files)
    return inspectArchiveBuffer(built.bytes.buffer, 'team-ops-pack-1.2.0.zip').then(function (rep) {
      rep.isSample = true
      return rep
    })
  }

  /* Enterprise Policy Engine (Schema v2.0.0, backward-compatible with v1.0.0) */
  function todayRevision() {
    var d = new Date()
    var y = d.getFullYear()
    var m = ('0' + (d.getMonth() + 1)).slice(-2)
    var day = ('0' + d.getDate()).slice(-2)
    return y + '.' + m + '.' + day + '-01'
  }

  function normalizeGitLikeUrl(raw) {
    var value = String(raw || '').trim()
    if (!value) return ''
    if (value.indexOf('git+') === 0) value = value.slice(4)
    var scp = /^([A-Za-z0-9._-]+)@([^:/\\]+):(.*)$/.exec(value)
    if (scp && value.indexOf('://') === -1) {
      var host = scp[2].toLowerCase()
      var p = scp[3]
        .replace(/^\/+/, '')
        .replace(/\/+$/, '')
        .replace(/\.git$/i, '')
        .replace(/\/+$/, '')
      return p === '' ? 'https://' + host : 'https://' + host + '/' + p
    }
    if (/^(?:ssh|git):\/\//i.test(value)) {
      value = value.replace(/^(?:ssh|git):\/\//i, 'https://')
    }
    if (!/^[A-Za-z]:[\\/]/.test(value) && /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) {
      try {
        var parsed = new URL(value)
        var pn = decodeURIComponent(parsed.pathname)
          .replace(/\/+$/, '')
          .replace(/\.git$/i, '')
          .replace(/\/+$/, '')
        return parsed.protocol.toLowerCase() + '//' + parsed.host.toLowerCase() + pn + parsed.search
      } catch (_err) {}
    }
    return value
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '')
  }

  function globToRegExp(pattern) {
    var escaped = String(pattern || '')
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')
    return new RegExp('^' + escaped + '$', 'i')
  }

  function matchGlobOrExact(pattern, candidate, caseInsensitive) {
    if (pattern.indexOf('*') !== -1 || pattern.indexOf('?') !== -1) {
      return globToRegExp(pattern).test(candidate)
    }
    return caseInsensitive ? pattern.toLowerCase() === candidate.toLowerCase() : pattern === candidate
  }

  function tryParseNormalizedUrl(raw) {
    var norm = normalizeGitLikeUrl(raw)
    if (!norm || /^[A-Za-z]:[\\/]/.test(norm) || norm.charAt(0) === '/' || norm.charAt(0) === '~') return null
    if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(norm)) return null
    try {
      return new URL(norm)
    } catch (_err) {
      return null
    }
  }

  function matchesMarketplaceMatcher(matcher, rawUrl) {
    if (!matcher || !matcher.source) return false
    var trimmed = String(rawUrl || '').trim()
    if (matcher.source === 'github') {
      var parsed = tryParseNormalizedUrl(trimmed)
      if (!parsed || parsed.hostname.toLowerCase() !== 'github.com') return false
      var repoPath = parsed.pathname.replace(/^\/+|\/+$/g, '')
      var targetRepo = String(matcher.repo || '')
        .replace(/^\/+|\/+$/g, '')
        .replace(/\.git$/i, '')
      return matchGlobOrExact(targetRepo, repoPath, true)
    }
    if (matcher.source === 'git') {
      return matchGlobOrExact(normalizeGitLikeUrl(matcher.url), normalizeGitLikeUrl(trimmed), true)
    }
    if (matcher.source === 'url' || matcher.source === 'archive') {
      return matchGlobOrExact(normalizeGitLikeUrl(matcher.url), normalizeGitLikeUrl(trimmed), false)
    }
    if (matcher.source === 'file') {
      var lf = String(matcher.path || '')
        .replace(/\\/g, '/')
        .replace(/\/+$/, '')
      var rf = trimmed.replace(/\\/g, '/').replace(/\/+$/, '')
      return matchGlobOrExact(lf, rf, false)
    }
    if (matcher.source === 'directory') {
      var dir = String(matcher.path || '')
        .replace(/\\/g, '/')
        .replace(/\/+$/, '')
      var cand = trimmed.replace(/\\/g, '/').replace(/\/+$/, '')
      if (dir.indexOf('*') !== -1 || dir.indexOf('?') !== -1) return globToRegExp(dir).test(cand)
      return cand === dir || (dir === '/' ? cand.charAt(0) === '/' : cand.indexOf(dir + '/') === 0)
    }
    if (matcher.source === 'hostPattern') {
      var hp = tryParseNormalizedUrl(trimmed)
      if (!hp || !hp.hostname) return false
      try {
        return new RegExp(matcher.hostPattern, 'i').test(hp.hostname)
      } catch (_err) {
        return false
      }
    }
    if (matcher.source === 'pathPattern') {
      var pp = tryParseNormalizedUrl(trimmed)
      var subj = pp ? pp.pathname : trimmed
      try {
        return new RegExp(matcher.pathPattern).test(subj)
      } catch (_err) {
        return false
      }
    }
    if (matcher.source === 'skills-dir') {
      var lower = trimmed.toLowerCase()
      return lower === 'skills-dir' || lower === '@skills' || lower.indexOf('skills-dir:') === 0
    }
    return false
  }

  function matchesBlockPattern(pattern, sourceId, pluginId) {
    var target = sourceId + '/' + pluginId
    if (pattern.indexOf('*') !== -1 || pattern.indexOf('?') !== -1) {
      var rx = globToRegExp(pattern)
      return pattern.indexOf('/') !== -1 ? rx.test(target) : rx.test(pluginId) || rx.test(target)
    }
    if (pattern.indexOf('/') !== -1) {
      return target.toLowerCase() === pattern.toLowerCase()
    }
    return target.toLowerCase().indexOf(pattern.toLowerCase()) !== -1
  }

  function normalizeManagedSourceObj(s) {
    var obj = {
      id: String((s && s.id) || '').trim(),
      kind: s && s.kind === 'archive' ? 'archive' : s && s.kind === 'local' ? 'local' : 'git',
      url: String((s && s.url) || '').trim(),
      locked: !s || s.locked !== false
    }
    if (s && typeof s.autoUpdate === 'boolean') obj.autoUpdate = s.autoUpdate
    var lbl = String((s && s.label) || '').trim()
    if (lbl) obj.label = lbl
    if (obj.kind === 'git') {
      var br = String((s && s.branch) || '').trim()
      var pin = String((s && s.pinCommit) || '')
        .trim()
        .toLowerCase()
      if (br) obj.branch = br
      if (pin) obj.pinCommit = pin
    } else if (obj.kind === 'archive') {
      var sha = String((s && s.sha256) || '')
        .trim()
        .toLowerCase()
      if (sha) obj.sha256 = sha
    }
    return obj
  }

  function resolvePluginSourceRef(entry) {
    var isOfficial = Boolean(entry.firstParty) || canonicalUrl(entry.sourceUrl || entry.repoUrl).indexOf('sivan757/dsh-agent-plugins-market') !== -1
    var rawName = String(entry.name || entry.id || '')
    var slug = rawName.indexOf('/') !== -1 ? rawName.split('/').pop() : rawName
    var pluginId = sanitizeSafePluginId(entry.pluginSelector || slug, entry.id)
    if (isOfficial) {
      return {
        sourceId: 'dsh-official',
        pluginId: pluginId,
        key: 'dsh-official/' + pluginId,
        source: normalizeManagedSourceObj({
          id: 'dsh-official',
          label: 'DSH Official Plugins',
          kind: 'git',
          url: 'https://github.com/Sivan757/dsh-agent-plugins-market.git',
          branch: 'main',
          locked: true,
          autoUpdate: true
        })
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
      key: srcId + '/' + pluginId,
      source:
        dist === 'archive'
          ? normalizeManagedSourceObj({ id: srcId, label: entry.name, kind: 'archive', url: rawUrl, sha256: sha, locked: true, autoUpdate: true })
          : normalizeManagedSourceObj({
              id: srcId,
              label: entry.name,
              kind: 'git',
              url: /\.git$/i.test(rawUrl) ? rawUrl : rawUrl.replace(/\/+$/, '') + '.git',
              branch: entry.branch || 'main',
              locked: true,
              autoUpdate: true
            })
    }
  }

  var POLICY_TEMPLATES = [
    {
      id: 'dev-open-baseline',
      title: { zh: '研发保底基线 · 保底不封顶', en: 'Eng Open Baseline' },
      desc: { zh: '全员必装官方研发包，允许团队自装合规工具', en: 'Enforce core workflows while keeping dev freedom' },
      pluginIds: ['toolkit', 'engineering', 'obra-superpowers', 'upstash-context7'],
      requiredIds: ['toolkit', 'engineering'],
      posture: 'open-baseline',
      governance: {
        allowUserSources: true,
        allowedSourceUrlPrefixesText: '',
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: false,
        managedSourcesBehavior: 'merge',
        strictKnownMarketplaces: [],
        useStrictKnown: false,
        blockedMarketplaces: [],
        strictPluginOnlyCustomization: false,
        forceRemoteRefresh: false,
        cacheMaxAgeHours: 24,
        trustMessage: '',
        managedInstructions: ''
      }
    },
    {
      id: 'prompt-only-safe',
      title: { zh: '纯技能零风险基线', en: 'Prompt-Only Safe' },
      desc: { zh: '严格白名单与零本机脚本执行，适合高敏合规项目', en: 'Strict allowlist, prompt skills only, zero hook scripts' },
      pluginIds: ['toolkit', 'plugin-dev', 'anthropics-skills'],
      requiredIds: ['toolkit', 'anthropics-skills'],
      posture: 'strict-allowlist',
      governance: {
        allowUserSources: false,
        allowedSourceUrlPrefixesText: 'https://github.com/Sivan757/\nhttps://github.com/anthropics/',
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: false,
        managedSourcesBehavior: 'first-wins',
        strictKnownMarketplaces: [
          { source: 'github', repo: 'Sivan757/*' },
          { source: 'github', repo: 'anthropics/*' }
        ],
        useStrictKnown: true,
        blockedMarketplaces: [],
        strictPluginOnlyCustomization: ['hooks', 'mcp'],
        forceRemoteRefresh: false,
        cacheMaxAgeHours: 12,
        trustMessage: 'Only install plugins reviewed by Security Engineering.',
        managedInstructions: ''
      }
    },
    {
      id: 'intranet-zip-nondev',
      title: { zh: '非研发 · 内网 .zip 离线基线', en: 'Non-Dev Archive Baseline' },
      desc: { zh: '免 Git 压缩包 + SHA-256 校验，员工免装命令行工具', en: 'Archive-only via SHA-256 checksums; zero Git needed' },
      pluginIds: [],
      requiredIds: [],
      archiveOnly: true,
      extraSources: [
        {
          id: 'intranet-zip-ops',
          label: 'Ops Archive Mirror (.zip)',
          kind: 'archive',
          url: 'https://intranet.example.com/dsh/ops-skills-1.2.0.zip',
          branch: '',
          pinCommit: '',
          sha256: '4a9f2e81c7d0b341908f7c3b2e4d1f6a89c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4',
          locked: true,
          autoUpdate: true,
          pluginId: 'ops-skills',
          role: 'required'
        },
        {
          id: 'intranet-zip-docs',
          label: 'Docs Archive Mirror (.zip)',
          kind: 'archive',
          url: 'https://intranet.example.com/dsh/docs-assistant-1.0.0.zip',
          branch: '',
          pinCommit: '',
          sha256: '9c1d3e5f7a8b0c2d4e6f8a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d',
          locked: true,
          autoUpdate: false,
          pluginId: 'docs-assistant',
          role: 'recommended'
        }
      ],
      posture: 'open-baseline',
      governance: {
        allowUserSources: true,
        allowedSourceUrlPrefixesText: 'https://intranet.example.com/\nhttp://intranet.example.com/',
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: true,
        managedSourcesBehavior: 'merge',
        strictKnownMarketplaces: [{ source: 'hostPattern', hostPattern: '^intranet\\.example\\.com$' }],
        useStrictKnown: true,
        blockedMarketplaces: [],
        strictPluginOnlyCustomization: false,
        forceRemoteRefresh: false,
        cacheMaxAgeHours: 24,
        trustMessage: '',
        managedInstructions: ''
      }
    }
  ]

  function createDefaultGroups(locale) {
    var isZh = locale !== 'en'
    return [
      {
        id: 'engineering',
        name: isZh ? '研发工程 (Engineering)' : 'Engineering',
        isFallback: false,
        channel: 'canary',
        allowUserSources: true,
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        strictPluginOnlyCustomization: false,
        requiredIds: ['toolkit', 'engineering'],
        recommendedIds: ['obra-superpowers']
      },
      {
        id: 'frontend',
        name: isZh ? '前端与设计 (Frontend)' : 'Frontend',
        isFallback: false,
        channel: 'stable',
        allowUserSources: true,
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        strictPluginOnlyCustomization: false,
        requiredIds: ['toolkit'],
        recommendedIds: []
      },
      {
        id: 'non-dev',
        name: isZh ? '非研发职能 (Non-Dev)' : 'Non-Dev',
        isFallback: false,
        channel: 'stable',
        allowUserSources: false,
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        strictPluginOnlyCustomization: true,
        requiredIds: [],
        recommendedIds: ['anthropics-skills']
      },
      {
        id: 'everyone-else',
        name: isZh ? '兜底组 (Everyone else)' : 'Everyone else',
        isFallback: true,
        channel: 'stable',
        allowUserSources: false,
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        strictPluginOnlyCustomization: false,
        requiredIds: ['toolkit'],
        recommendedIds: []
      }
    ]
  }

  function createBlankPolicyDraft(locale) {
    return {
      orgId: 'dsh-team',
      orgName: locale === 'en' ? 'DSH Team Baseline' : 'DSH 团队基线策略',
      revision: todayRevision(),
      channel: 'stable',
      syncIntervalMinutes: 60,
      policyScope: 'org-wide', // 'org-wide' | 'group-based'
      activeGroupId: 'engineering',
      groups: createDefaultGroups(locale),
      managedSources: [
        {
          id: 'dsh-official',
          label: 'DSH Official Plugins',
          kind: 'git',
          url: 'https://github.com/Sivan757/dsh-agent-plugins-market.git',
          branch: 'main',
          pinCommit: '',
          sha256: '',
          locked: true,
          autoUpdate: true
        }
      ],
      required: [],
      recommended: [],
      blocked: [{ pattern: 'untrusted/*', reason: locale === 'en' ? 'Block unverified external sources' : '拦截未审阅的第三方外部源' }],
      posture: 'open-baseline',
      governance: {
        allowUserSources: true,
        allowedSourceUrlPrefixesText: '',
        allowExternalHooks: false,
        allowExternalStdioMcp: false,
        allowHttpArchives: false,
        managedSourcesBehavior: 'merge',
        useStrictKnown: false,
        strictKnownMarketplaces: [{ source: 'github', repo: 'Sivan757/*' }],
        blockedMarketplaces: [],
        strictPluginOnlyCustomization: false,
        forceRemoteRefresh: false,
        cacheMaxAgeHours: 24,
        trustMessage: '',
        managedInstructions: ''
      },
      managedPresets: []
    }
  }

  function ensureDraftV2Defaults(draft, locale) {
    if (!draft) return createBlankPolicyDraft(locale)
    if (!draft.policyScope) draft.policyScope = 'org-wide'
    if (!Array.isArray(draft.groups) || draft.groups.length === 0) draft.groups = createDefaultGroups(locale)
    if (!draft.activeGroupId) draft.activeGroupId = draft.groups[0].id
    if (!draft.governance) draft.governance = {}
    if (!draft.governance.managedSourcesBehavior) draft.governance.managedSourcesBehavior = 'merge'
    if (!Array.isArray(draft.governance.strictKnownMarketplaces)) draft.governance.strictKnownMarketplaces = []
    if (!Array.isArray(draft.governance.blockedMarketplaces)) draft.governance.blockedMarketplaces = []
    if (draft.governance.useStrictKnown === undefined) draft.governance.useStrictKnown = draft.governance.strictKnownMarketplaces.length > 0
    if (draft.governance.strictPluginOnlyCustomization === undefined) draft.governance.strictPluginOnlyCustomization = false
    if (draft.governance.forceRemoteRefresh === undefined) draft.governance.forceRemoteRefresh = false
    if (!draft.governance.cacheMaxAgeHours) draft.governance.cacheMaxAgeHours = 24
    if (draft.governance.trustMessage === undefined) draft.governance.trustMessage = ''
    if (draft.governance.managedInstructions === undefined) draft.governance.managedInstructions = ''
    return draft
  }

  function createPolicyDraftFromTemplate(templateId, locale, existingDraft) {
    if (!templateId || templateId === 'blank') {
      return createBlankPolicyDraft(locale)
    }
    var tpl =
      POLICY_TEMPLATES.find(function (x) {
        return x.id === templateId
      }) || POLICY_TEMPLATES[0]
    var preserveOrg = existingDraft && (state.policyOrgTouched || existingDraft.orgId || existingDraft.orgName)
    var draft = {
      orgId: preserveOrg ? existingDraft.orgId || 'dsh-team' : 'dsh-team',
      orgName: preserveOrg ? existingDraft.orgName || '' : locale === 'en' ? 'DSH Team Baseline' : 'DSH 团队基线策略',
      revision: preserveOrg && existingDraft.revision ? existingDraft.revision : todayRevision(),
      channel: existingDraft ? existingDraft.channel : 'stable',
      syncIntervalMinutes: existingDraft ? existingDraft.syncIntervalMinutes : 60,
      policyScope: (existingDraft && existingDraft.policyScope) || 'org-wide',
      activeGroupId: (existingDraft && existingDraft.activeGroupId) || 'engineering',
      groups: existingDraft && Array.isArray(existingDraft.groups) ? JSON.parse(JSON.stringify(existingDraft.groups)) : createDefaultGroups(locale),
      managedSources: [],
      required: [],
      recommended: [],
      blocked: [{ pattern: 'untrusted/*', reason: locale === 'en' ? 'Block unverified external sources' : '拦截未审阅的第三方外部源' }],
      posture: tpl.posture,
      governance: JSON.parse(JSON.stringify(tpl.governance)),
      managedPresets: []
    }
    var srcMap = {}
    var qualified = []
    ;(tpl.pluginIds || []).forEach(function (pid) {
      var entry = entries.find(function (e) {
        return e.id === pid
      })
      if (!entry) return
      var ref = resolvePluginSourceRef(entry)
      if (!srcMap[ref.sourceId]) {
        srcMap[ref.sourceId] = ref.source
        draft.managedSources.push(ref.source)
      }
      if (qualified.indexOf(ref.key) === -1) qualified.push(ref.key)
      if ((tpl.requiredIds || []).indexOf(pid) !== -1) {
        draft.required.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, enforced: true, enforcedSurfaces: ['skills'] })
      } else {
        draft.recommended.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, note: pickText(entry.summary, locale, entry.name).slice(0, 120) })
      }
    })
    ;(tpl.extraSources || []).forEach(function (extra) {
      if (!srcMap[extra.id]) {
        srcMap[extra.id] = extra
        draft.managedSources.push({
          id: extra.id,
          label: extra.label,
          kind: extra.kind,
          url: extra.url,
          branch: extra.branch || '',
          pinCommit: extra.pinCommit || '',
          sha256: extra.sha256 || '',
          locked: extra.locked !== false,
          autoUpdate: extra.autoUpdate !== false
        })
      }
      var refStr = extra.id + '/' + extra.pluginId
      if (qualified.indexOf(refStr) === -1) qualified.push(refStr)
      if (extra.role === 'required') {
        draft.required.push({ sourceId: extra.id, pluginId: extra.pluginId, enforced: true, enforcedSurfaces: ['skills'] })
      } else {
        draft.recommended.push({
          sourceId: extra.id,
          pluginId: extra.pluginId,
          note: locale === 'en' ? 'Verified internal archive package' : '经过 SHA-256 校验的内网离线扩展包'
        })
      }
    })
    draft.managedPresets.push({ id: sanitizeSafeId(tpl.id, 'team-baseline'), name: pickText(tpl.title, locale, tpl.id), plugins: qualified })
    return ensureDraftV2Defaults(draft, locale)
  }

  function seedPolicyFromPluginIds(pluginIds, currentDraft, presetName, locale) {
    var draft = ensureDraftV2Defaults(JSON.parse(JSON.stringify(currentDraft || createBlankPolicyDraft(locale))), locale)
    var srcMap = {}
    ;(draft.managedSources || []).forEach(function (s) {
      srcMap[s.id] = s
    })
    var reqMap = {}
    ;(draft.required || []).forEach(function (r) {
      reqMap[r.sourceId + '/' + r.pluginId] = r
    })
    var recMap = {}
    ;(draft.recommended || []).forEach(function (r) {
      recMap[r.sourceId + '/' + r.pluginId] = r
    })
    var qualified = []
    ;(pluginIds || []).forEach(function (pid) {
      var entry = entries.find(function (e) {
        return e.id === pid
      })
      if (!entry) return
      var ref = resolvePluginSourceRef(entry)
      if (!srcMap[ref.sourceId]) {
        srcMap[ref.sourceId] = ref.source
        draft.managedSources.push(ref.source)
      }
      if (qualified.indexOf(ref.key) === -1) qualified.push(ref.key)
      if (entry.firstParty) {
        if (!reqMap[ref.key]) {
          var reqItem = { sourceId: ref.sourceId, pluginId: ref.pluginId, enforced: true, enforcedSurfaces: ['skills'] }
          draft.required.push(reqItem)
          reqMap[ref.key] = reqItem
        }
        draft.recommended = draft.recommended.filter(function (r) {
          return r.sourceId + '/' + r.pluginId !== ref.key
        })
      } else if (!reqMap[ref.key] && !recMap[ref.key]) {
        var recItem = { sourceId: ref.sourceId, pluginId: ref.pluginId, note: pickText(entry.summary, locale, entry.name).slice(0, 120) }
        draft.recommended.push(recItem)
        recMap[ref.key] = recItem
      }
    })
    if (qualified.length > 0) {
      var baseId = sanitizeSafeId(presetName, 'team-pack')
      var existing = (draft.managedPresets || []).filter(function (p) {
        return p.id !== baseId
      })
      draft.managedPresets = [{ id: baseId, name: presetName || (locale === 'en' ? 'Team Pack' : '团队组合基线'), plugins: qualified }].concat(existing.slice(0, 3))
    }
    return draft
  }

  function cleanMatcherForDoc(m) {
    if (!m || !m.source) return null
    if (m.source === 'skills-dir') return { source: 'skills-dir' }
    if (m.source === 'github') return { source: 'github', repo: String(m.repo || '').trim() }
    if (m.source === 'git' || m.source === 'url' || m.source === 'archive') return { source: m.source, url: String(m.url || '').trim() }
    if (m.source === 'file' || m.source === 'directory') return { source: m.source, path: String(m.path || '').trim() }
    if (m.source === 'hostPattern') return { source: 'hostPattern', hostPattern: String(m.hostPattern || '').trim() }
    if (m.source === 'pathPattern') return { source: 'pathPattern', pathPattern: String(m.pathPattern || '').trim() }
    return null
  }

  function buildEnterprisePolicyDocument(draft, groupOverrideId) {
    var d = ensureDraftV2Defaults(draft, state.locale)
    var grp =
      d.policyScope === 'group-based' && groupOverrideId
        ? (d.groups || []).find(function (g) {
            return g.id === groupOverrideId
          }) || null
        : null

    var prefixes = String((d.governance && d.governance.allowedSourceUrlPrefixesText) || '')
      .split(/\r?\n|,/)
      .map(function (x) {
        return x.trim()
      })
      .filter(Boolean)
    var rawInterval = Number(d.syncIntervalMinutes)
    var interval = Number.isFinite(rawInterval) ? Math.min(1440, Math.max(5, Math.round(rawInterval))) : 60

    var srcMap = {}
    var sources = (d.managedSources || []).map(function (s) {
      var obj = normalizeManagedSourceObj(s)
      srcMap[obj.id] = true
      return obj
    })

    var reqList = (d.required || []).map(function (r) {
      var item = { sourceId: String(r.sourceId || '').trim(), pluginId: String(r.pluginId || '').trim(), enforced: r.enforced !== false }
      if (Array.isArray(r.enforcedSurfaces) && r.enforcedSurfaces.length > 0) item.enforcedSurfaces = r.enforcedSurfaces.slice()
      return item
    })
    var recList = (d.recommended || []).map(function (r) {
      var item = { sourceId: String(r.sourceId || '').trim(), pluginId: String(r.pluginId || '').trim() }
      var note = String(r.note || '').trim()
      if (note) item.note = note
      return item
    })

    if (grp) {
      var reqKeys = {}
      reqList.forEach(function (r) {
        reqKeys[r.sourceId + '/' + r.pluginId] = true
      })
      ;(grp.requiredIds || []).forEach(function (pid) {
        var ent = findEntry(pid)
        if (!ent) return
        var ref = resolvePluginSourceRef(ent)
        if (!srcMap[ref.sourceId]) {
          srcMap[ref.sourceId] = true
          sources.push(ref.source)
        }
        if (!reqKeys[ref.key]) {
          reqKeys[ref.key] = true
          reqList.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, enforced: true, enforcedSurfaces: ['skills'] })
        }
      })
      ;(grp.recommendedIds || []).forEach(function (pid) {
        var ent = findEntry(pid)
        if (!ent) return
        var ref = resolvePluginSourceRef(ent)
        if (!srcMap[ref.sourceId]) {
          srcMap[ref.sourceId] = true
          sources.push(ref.source)
        }
        if (
          !reqKeys[ref.key] &&
          !recList.some(function (x) {
            return x.sourceId + '/' + x.pluginId === ref.key
          })
        ) {
          recList.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, note: pickText(ent.summary, state.locale, ent.name).slice(0, 120) })
        }
      })
    }

    var gov = d.governance || {}
    var governance = {
      allowUserSources: grp ? !!grp.allowUserSources : !!gov.allowUserSources,
      allowExternalHooks: grp ? !!grp.allowExternalHooks : !!gov.allowExternalHooks,
      allowExternalStdioMcp: grp ? !!grp.allowExternalStdioMcp : !!gov.allowExternalStdioMcp,
      allowHttpArchives: !!gov.allowHttpArchives
    }
    if (prefixes.length > 0) {
      governance.allowedSourceUrlPrefixes = prefixes
    }
    if (gov.managedSourcesBehavior === 'first-wins' || gov.managedSourcesBehavior === 'merge') {
      governance.managedSourcesBehavior = gov.managedSourcesBehavior
    }
    if (gov.useStrictKnown) {
      governance.strictKnownMarketplaces = (gov.strictKnownMarketplaces || []).map(cleanMatcherForDoc).filter(Boolean)
    }
    var blockedM = (gov.blockedMarketplaces || []).map(cleanMatcherForDoc).filter(Boolean)
    if (blockedM.length > 0) {
      governance.blockedMarketplaces = blockedM
    }
    var strictCust = grp && grp.strictPluginOnlyCustomization !== undefined ? grp.strictPluginOnlyCustomization : gov.strictPluginOnlyCustomization
    if (strictCust === true || (Array.isArray(strictCust) && strictCust.length > 0)) {
      governance.strictPluginOnlyCustomization = Array.isArray(strictCust) ? strictCust.slice() : true
    }
    if (gov.forceRemoteRefresh === true) {
      governance.forceRemoteRefresh = true
    }
    if (gov.cacheMaxAgeHours !== undefined && gov.cacheMaxAgeHours !== '') {
      var rawAge = Number(gov.cacheMaxAgeHours)
      if (Number.isFinite(rawAge)) {
        governance.cacheMaxAgeHours = Math.min(720, Math.max(1, Math.round(rawAge)))
      }
    }
    var trustMsg = String(gov.trustMessage || '').trim()
    if (trustMsg) governance.trustMessage = trustMsg
    var managedInstr = String(gov.managedInstructions || '').trim()
    if (managedInstr) governance.managedInstructions = managedInstr

    return {
      schemaVersion: '2.0.0',
      orgId: String(d.orgId || '').trim(),
      orgName: String(d.orgName || '').trim(),
      revision: String(d.revision || '').trim(),
      channel: (grp ? grp.channel : d.channel) === 'canary' ? 'canary' : 'stable',
      syncIntervalMinutes: interval,
      managedSources: sources,
      extensions: {
        required: reqList,
        recommended: recList,
        blocked: (d.blocked || []).map(function (b) {
          var item = { pattern: String(b.pattern || '').trim() }
          var reason = String(b.reason || '').trim()
          if (reason) item.reason = reason
          return item
        })
      },
      governance: governance,
      managedPresets: (d.managedPresets || []).map(function (p) {
        return { id: String(p.id || '').trim(), name: String(p.name || '').trim(), plugins: Array.isArray(p.plugins) ? p.plugins.slice() : [] }
      })
    }
  }

  function validateHostedPolicyUrl(rawUrl) {
    var trimmed = String(rawUrl || '').trim()
    if (!trimmed) return { ok: true, empty: true, url: '' }
    var rawPath = trimmed.split('?')[0].split('#')[0]
    if (trimmed.length > 2048 || hasControlChars(trimmed) || hasTraversalSeg(rawPath) || /["'`\\$\s<>]/.test(trimmed) || !isSafeHttpUrl(trimmed)) {
      return { ok: false, empty: false, url: '' }
    }
    try {
      var parsed = new URL(trimmed)
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname || parsed.username || parsed.password) {
        return { ok: false, empty: false, url: '' }
      }
      if (hasTraversalSeg(parsed.pathname)) {
        return { ok: false, empty: false, url: '' }
      }
      return { ok: true, empty: false, url: parsed.href }
    } catch (_err) {
      return { ok: false, empty: false, url: '' }
    }
  }

  function validateMatcherItem(m, label, isZh) {
    if (!m || typeof m !== 'object') return label + (isZh ? ' 必须是对象' : ' must be an object')
    var s = m.source
    if (s === 'skills-dir') return ''
    if (s === 'github') {
      var repo = String(m.repo || '')
        .trim()
        .replace(/^\/+|\/+$/g, '')
        .replace(/\.git$/i, '')
      if (!repo || repo.indexOf('..') !== -1 || !/^[A-Za-z0-9._*-]+\/[A-Za-z0-9._*-]+$/.test(repo)) {
        return label + (isZh ? ' github repo 须为 owner/repo 或 owner/*' : ' github repo must be owner/repo or owner/*')
      }
      return ''
    }
    if (s === 'git') {
      var gurl = String(m.url || '').trim()
      var gRawPath = gurl.split('?')[0].split('#')[0]
      var isValidGitProto = /^(?:https?|ssh|git):\/\//i.test(gurl) || /^[A-Za-z0-9._-]+@[^:/\\]+:.+$/.test(gurl)
      if (!gurl || gurl.charAt(0) === '-' || hasControlChars(gurl) || hasTraversalSeg(gRawPath) || /^https?:\/\/[^/]*:[^/]*@/i.test(gurl) || !isValidGitProto) {
        return label + (isZh ? ' git url 不合法、含 .. 或包含凭据' : ' invalid git url')
      }
      return ''
    }
    if (s === 'url' || s === 'archive') {
      var ustr = String(m.url || '').trim()
      if (!isSafeHttpUrl(ustr) || hasTraversalSeg(ustr.split('?')[0])) {
        return label + (isZh ? ' url 须为安全 http(s) 地址' : ' url must be clean http(s)')
      }
      return ''
    }
    if (s === 'file' || s === 'directory') {
      var pstr = String(m.path || '').trim()
      if (!pstr || hasControlChars(pstr) || hasTraversalSeg(pstr)) {
        return label + (isZh ? ' path 不能为空或包含 ..' : ' invalid path')
      }
      return ''
    }
    if (s === 'hostPattern') {
      var hp = String(m.hostPattern || '').trim()
      if (!hp) return label + (isZh ? ' hostPattern 不能为空' : ' empty hostPattern')
      try {
        new RegExp(hp, 'i')
      } catch (_e) {
        return label + (isZh ? ' hostPattern 正则语法错误' : ' invalid hostPattern regex')
      }
      return ''
    }
    if (s === 'pathPattern') {
      var pp = String(m.pathPattern || '').trim()
      if (!pp) return label + (isZh ? ' pathPattern 不能为空' : ' empty pathPattern')
      try {
        new RegExp(pp)
      } catch (_e2) {
        return label + (isZh ? ' pathPattern 正则语法错误' : ' invalid pathPattern regex')
      }
      return ''
    }
    return label + (isZh ? ' 不支持的 matcher source 类型：' : ' unsupported matcher source: ') + s
  }

  function validatePolicyDocument(doc, draft, locale) {
    var isZh = locale !== 'en'
    var errs = []
    var warnings = []
    var SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
    var SAFE_PLUGIN_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/
    var SAFE_BRANCH_RE = /^[A-Za-z0-9._/@-]+$/
    var SAFE_HEX_SHA_RE = /^[0-9a-f]{64}$/i

    if (!doc || typeof doc !== 'object' || (doc.schemaVersion !== '1.0.0' && doc.schemaVersion !== '2.0.0')) {
      errs.push(isZh ? '仅支持 schemaVersion "1.0.0" 或 "2.0.0"' : 'Unsupported schemaVersion (expected 1.0.0 or 2.0.0)')
      return { ok: false, errors: errs, warnings: warnings }
    }

    if (!doc.orgId || doc.orgId.length > 128 || !SAFE_ID_RE.test(doc.orgId) || doc.orgId.indexOf('..') !== -1) {
      errs.push(isZh ? 'orgId 格式不合法（仅允许字母、数字、._-）' : 'Invalid orgId (letters, digits, ._- only)')
    }
    if (!doc.orgName || doc.orgName.length > 128 || hasControlChars(doc.orgName)) {
      errs.push(isZh ? '组织名称不能为空' : 'orgName is required')
    }
    if (!doc.revision || doc.revision.length > 128 || hasControlChars(doc.revision)) {
      errs.push(isZh ? '版本号（revision）不能为空' : 'revision is required')
    }

    var rawSync = draft && draft.syncIntervalMinutes !== undefined ? Number(draft.syncIntervalMinutes) : doc.syncIntervalMinutes
    if (!Number.isInteger(rawSync) || rawSync < 5 || rawSync > 1440) {
      errs.push(isZh ? '同步周期必须是 5 到 1440 之间的整数' : 'syncIntervalMinutes must be an integer between 5 and 1440')
    }

    var sourcesList = Array.isArray(doc.managedSources) ? doc.managedSources : []
    if (sourcesList.length > 256) {
      errs.push(isZh ? 'managedSources 数量不能超过 256' : 'managedSources exceeds max 256 entries')
    }

    var seenSrc = {}
    sourcesList.forEach(function (s, idx) {
      var label = (s && s.id) || '#' + (idx + 1)
      if (!s || !s.id || s.id.length > 64 || !SAFE_ID_RE.test(s.id) || s.id.indexOf('..') !== -1) {
        errs.push((isZh ? '来源 ID 不合法：' : 'Invalid source ID: ') + label)
      }
      if (s && s.id && seenSrc[s.id]) {
        errs.push((isZh ? '存在重复来源 ID：' : 'Duplicate source ID: ') + s.id)
      }
      if (s && s.id) seenSrc[s.id] = true
      if (s && s.label !== undefined && (String(s.label).length > 128 || hasControlChars(String(s.label)))) {
        errs.push((isZh ? '来源显示名称过长或含非法控制字符：' : 'Invalid source label: ') + label)
      }

      var sUrl = (s && s.url) || ''
      var sUrlPathPart = String(sUrl).split('?')[0].split('#')[0]
      if (!sUrl || sUrl.length > 2048 || hasControlChars(sUrl) || hasTraversalSeg(sUrlPathPart)) {
        errs.push((isZh ? '来源 URL 不合法：' : 'Invalid source URL: ') + label)
      } else if (s.kind === 'archive') {
        var allowHttp = doc.governance && doc.governance.allowHttpArchives
        var archiveParsed = null
        try {
          archiveParsed = new URL(sUrl)
        } catch (_e) {
          archiveParsed = null
        }
        var protoOk =
          archiveParsed &&
          (archiveParsed.protocol === 'https:' || (allowHttp && archiveParsed.protocol === 'http:')) &&
          !!archiveParsed.hostname &&
          !archiveParsed.username &&
          !archiveParsed.password &&
          !hasTraversalSeg(archiveParsed.pathname)
        var extOk = archiveParsed && /\.(zip|tar\.gz|tgz|tar)$/i.test(archiveParsed.pathname)
        if (!protoOk || !extOk) {
          errs.push((isZh ? '压缩包来源需要无凭据的 .zip/.tar.gz URL：' : 'Archive source needs credential-free .zip/.tar.gz URL: ') + label)
        }
        if (!s.sha256 || !SAFE_HEX_SHA_RE.test(s.sha256)) {
          errs.push((isZh ? '压缩包来源必须填写 64 位 SHA-256 校验值：' : 'Archive source requires 64-hex SHA-256: ') + label)
        }
      } else if (s.kind === 'local') {
        var isAbsOrHome = sUrl.charAt(0) === '/' || sUrl.indexOf('~/') === 0 || sUrl === '~' || /^[A-Za-z]:[\\/]/.test(sUrl)
        if (!isAbsOrHome) {
          errs.push((isZh ? '本地来源路径必须为绝对路径或 ~/ 开头：' : 'Local source path must be absolute or start with ~/: ') + label)
        }
      } else {
        var gitOk = false
        if (/^https:\/\//i.test(sUrl)) {
          try {
            var gu = new URL(sUrl)
            gitOk = gu.protocol === 'https:' && !!gu.hostname && !gu.username && !gu.password && !hasTraversalSeg(gu.pathname)
          } catch (_e2) {
            gitOk = false
          }
        } else if (/^ssh:\/\//i.test(sUrl)) {
          try {
            var su = new URL(sUrl)
            gitOk = su.protocol === 'ssh:' && !!su.hostname && !su.password && !hasTraversalSeg(su.pathname)
          } catch (_e3) {
            gitOk = false
          }
        } else if (/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/.test(sUrl) && !hasTraversalSeg(sUrl)) {
          gitOk = true
        }
        if (!gitOk) {
          errs.push((isZh ? 'Git 来源 URL 无效或内嵌了密码凭据：' : 'Invalid Git URL or embedded credentials: ') + label)
        }
        if (s.branch && (s.branch.length > 128 || s.branch.indexOf('..') !== -1 || s.branch.charAt(0) === '/' || s.branch.indexOf('\\') !== -1 || !SAFE_BRANCH_RE.test(s.branch))) {
          errs.push((isZh ? '分支名不合法：' : 'Invalid branch name: ') + label)
        }
        if (s.pinCommit && !/^[0-9a-f]{7,64}$/i.test(s.pinCommit)) {
          errs.push((isZh ? 'pinCommit 需为 7–64 位十六进制 SHA：' : 'pinCommit must be 7-64 hex chars: ') + label)
        }
      }
      if (/example\.com/i.test(sUrl)) {
        warnings.push(isZh ? '来源中包含 example.com 示例地址：' + label : 'Source uses example.com placeholder: ' + label)
      }
    })

    var gov = doc.governance || {}
    if (gov.allowedSourceUrlPrefixes !== undefined) {
      var prefixes = Array.isArray(gov.allowedSourceUrlPrefixes) ? gov.allowedSourceUrlPrefixes : null
      if (!prefixes || prefixes.length > 256) {
        errs.push(isZh ? 'URL 前缀白名单必须是数组且不超过 256 项' : 'allowedSourceUrlPrefixes must be an array of at most 256 items')
      } else {
        prefixes.forEach(function (pref, idx) {
          var pStr = typeof pref === 'string' ? pref.trim() : ''
          if (!pStr || pStr.length > 512 || hasControlChars(pStr)) {
            errs.push((isZh ? 'URL 前缀白名单格式不合法：#' : 'Invalid allowedSourceUrlPrefix: #') + (idx + 1))
            return
          }
          if (/^https?:\/\/[^/]*:[^/]*@/i.test(pStr)) {
            errs.push((isZh ? 'URL 前缀白名单禁止包含凭据：' : 'allowedSourceUrlPrefixes must not contain credentials: ') + pStr)
            return
          }
          try {
            var pu = new URL(pStr)
            if ((pu.protocol !== 'https:' && pu.protocol !== 'http:') || pu.username || pu.password || hasTraversalSeg(pu.pathname)) {
              errs.push((isZh ? 'URL 前缀白名单包含无效路径或凭据：' : 'Invalid allowedSourceUrlPrefix: ') + pStr)
            }
          } catch (_e4) {
            errs.push((isZh ? 'URL 前缀白名单须为合法 http(s) URL 前缀：' : 'allowedSourceUrlPrefix must be a valid http(s) URL: ') + pStr)
          }
        })
      }
    }

    if (gov.strictKnownMarketplaces !== undefined) {
      if (!Array.isArray(gov.strictKnownMarketplaces)) {
        errs.push(isZh ? 'strictKnownMarketplaces 必须是数组' : 'strictKnownMarketplaces must be an array')
      } else {
        gov.strictKnownMarketplaces.forEach(function (m, i) {
          var me = validateMatcherItem(m, 'strictKnownMarketplaces[' + i + ']', isZh)
          if (me) errs.push(me)
        })
      }
    }
    if (gov.blockedMarketplaces !== undefined) {
      if (!Array.isArray(gov.blockedMarketplaces)) {
        errs.push(isZh ? 'blockedMarketplaces 必须是数组' : 'blockedMarketplaces must be an array')
      } else {
        gov.blockedMarketplaces.forEach(function (m, i) {
          var me = validateMatcherItem(m, 'blockedMarketplaces[' + i + ']', isZh)
          if (me) errs.push(me)
        })
      }
    }
    if (gov.cacheMaxAgeHours !== undefined && (typeof gov.cacheMaxAgeHours !== 'number' || gov.cacheMaxAgeHours < 1 || gov.cacheMaxAgeHours > 720)) {
      errs.push(isZh ? 'cacheMaxAgeHours 必须在 1 到 720 小时之间' : 'cacheMaxAgeHours must be between 1 and 720')
    }
    if (gov.trustMessage !== undefined && (String(gov.trustMessage).length > 2048 || hasControlChars(String(gov.trustMessage)))) {
      errs.push(isZh ? 'trustMessage 不能超过 2048 字符或包含控制字符' : 'trustMessage invalid or exceeds 2048 chars')
    }
    if (gov.managedInstructions !== undefined && (String(gov.managedInstructions).length > 8192 || hasControlChars(String(gov.managedInstructions), true))) {
      errs.push(isZh ? 'managedInstructions 不能超过 8192 字符或包含非法控制字符' : 'managedInstructions invalid or exceeds 8192 chars')
    }

    var reqList = (doc.extensions && Array.isArray(doc.extensions.required) && doc.extensions.required) || []
    var recList = (doc.extensions && Array.isArray(doc.extensions.recommended) && doc.extensions.recommended) || []
    var blkList = (doc.extensions && Array.isArray(doc.extensions.blocked) && doc.extensions.blocked) || []
    if (reqList.length > 512 || recList.length > 512 || blkList.length > 512) {
      errs.push(isZh ? '扩展规则列表超出最大条目限制' : 'Extension rule list exceeds cap')
    }

    reqList.concat(recList).forEach(function (ext) {
      if (!ext || !ext.sourceId || ext.sourceId.length > 64 || !SAFE_ID_RE.test(ext.sourceId) || ext.sourceId.indexOf('..') !== -1) {
        errs.push((isZh ? '扩展引用的 sourceId 不合法：' : 'Invalid sourceId: ') + (ext && ext.sourceId))
      }
      if (
        !ext ||
        !ext.pluginId ||
        ext.pluginId.length > 128 ||
        !SAFE_PLUGIN_RE.test(ext.pluginId) ||
        ext.pluginId.indexOf('..') !== -1 ||
        ext.pluginId.indexOf('/') !== -1 ||
        ext.pluginId.indexOf('\\') !== -1
      ) {
        errs.push((isZh ? '扩展 pluginId 不能包含斜杠或非法字符：' : 'Invalid pluginId (no slashes allowed): ') + (ext && ext.pluginId))
      }
      if (ext && ext.note !== undefined && (String(ext.note).length > 512 || hasControlChars(String(ext.note)))) {
        errs.push((isZh ? '扩展备注过长或含非法控制字符：' : 'Invalid note: ') + ext.pluginId)
      }
    })

    blkList.forEach(function (b, idx) {
      if (!b || !b.pattern || b.pattern.length > 256 || hasControlChars(b.pattern)) {
        errs.push((isZh ? '拦截规则不合法（空或超长）：#' : 'Invalid block pattern: #') + (idx + 1))
      }
      if (b && b.reason !== undefined && (String(b.reason).length > 512 || hasControlChars(String(b.reason)))) {
        errs.push((isZh ? '拦截原因过长或含控制字符：#' : 'Invalid block reason: #') + (idx + 1))
      }
    })

    var presetsList = Array.isArray(doc.managedPresets) ? doc.managedPresets : []
    if (presetsList.length > 128) {
      errs.push(isZh ? 'managedPresets 数量不能超过 128' : 'managedPresets exceeds max 128 entries')
    }
    var seenPreset = {}
    presetsList.forEach(function (p, idx) {
      if (!p || !p.id || p.id.length > 64 || !SAFE_ID_RE.test(p.id) || p.id.indexOf('..') !== -1) {
        errs.push((isZh ? '预设 ID 不合法：' : 'Invalid preset ID: ') + ((p && p.id) || '#' + (idx + 1)))
      }
      if (p && p.id && seenPreset[p.id]) {
        errs.push((isZh ? '存在重复预设 ID：' : 'Duplicate preset ID: ') + p.id)
      }
      if (p && p.id) seenPreset[p.id] = true
      if (!p || !p.name || p.name.length > 80 || hasControlChars(p.name)) {
        errs.push((isZh ? '预设名称不能为空或超过 80 字符：' : 'Invalid preset name: ') + ((p && p.id) || '#' + (idx + 1)))
      }
      var pPlugins = (p && Array.isArray(p.plugins) && p.plugins) || []
      if (pPlugins.length > 512) {
        errs.push((isZh ? '预设包含的插件过多：' : 'Preset plugins exceed max 512: ') + ((p && p.id) || '#' + (idx + 1)))
      }
      pPlugins.forEach(function (ref) {
        var slash = typeof ref === 'string' ? ref.indexOf('/') : -1
        if (slash <= 0 || slash !== ref.lastIndexOf('/') || ref.length > 256 || hasControlChars(ref)) {
          errs.push((isZh ? '预设插件引用必须为 "sourceId/pluginId"：' : 'Preset plugin must be "sourceId/pluginId": ') + ref)
        } else {
          var sid = ref.slice(0, slash)
          var pid = ref.slice(slash + 1)
          if (sid.length > 64 || pid.length > 128 || !SAFE_ID_RE.test(sid) || !SAFE_PLUGIN_RE.test(pid) || sid.indexOf('..') !== -1 || pid.indexOf('..') !== -1) {
            errs.push((isZh ? '预设插件引用包含非法字符：' : 'Invalid preset plugin ref: ') + ref)
          }
        }
      })
    })

    if (/example\.com/i.test(state.policyLinkUrl || '')) {
      warnings.push(t('polExampleWarn'))
    }

    return { ok: errs.length === 0, errors: errs, warnings: warnings }
  }

  function computePolicyHighRiskFlag(doc) {
    var gov = (doc && doc.governance) || {}
    var items = []
    if (gov.allowExternalHooks) items.push('allowExternalHooks: true')
    if (gov.allowExternalStdioMcp) items.push('allowExternalStdioMcp: true')
    return {
      highRisk: items.length > 0,
      items: items
    }
  }

  function simulatePolicyForMember(draft, sim) {
    var d = ensureDraftV2Defaults(draft, state.locale)
    var selectedGroupId = (sim && sim.groupId) || ''
    var winningGroup = null
    if (d.policyScope === 'group-based') {
      winningGroup =
        (d.groups || []).find(function (g) {
          return g.id === selectedGroupId
        }) ||
        (d.groups || []).find(function (g) {
          return g.isFallback
        }) ||
        d.groups[0] ||
        null
    }
    var doc = buildEnterprisePolicyDocument(d, winningGroup ? winningGroup.id : null)
    var gov = doc.governance || {}
    var testUrl = String((sim && sim.testUrl) || '').trim()
    var testPlugin = String((sim && sim.testPlugin) || '').trim()

    var sourceVerdict = null
    if (testUrl) {
      var blockedByMatcher = (gov.blockedMarketplaces || []).some(function (m) {
        return matchesMarketplaceMatcher(m, testUrl)
      })
      var allowedByStrict =
        gov.strictKnownMarketplaces === undefined
          ? true
          : gov.strictKnownMarketplaces.length > 0 &&
            gov.strictKnownMarketplaces.some(function (m) {
              return matchesMarketplaceMatcher(m, testUrl)
            })
      var allowedByPrefix =
        gov.allowedSourceUrlPrefixes === undefined ||
        gov.allowedSourceUrlPrefixes.some(function (p) {
          return testUrl.indexOf(p) === 0
        })
      var allowed = !blockedByMatcher && allowedByStrict && allowedByPrefix && !!gov.allowUserSources
      var reason = blockedByMatcher
        ? 'blockedMarketplaces'
        : !allowedByStrict
          ? 'strictKnownMarketplaces'
          : !allowedByPrefix
            ? 'allowedSourceUrlPrefixes'
            : !gov.allowUserSources
              ? 'allowUserSources=false'
              : 'allowed'
      sourceVerdict = { url: testUrl, normalized: normalizeGitLikeUrl(testUrl), allowed: allowed, reason: reason }
    }

    var pluginVerdict = null
    if (testPlugin) {
      var slash = testPlugin.indexOf('/')
      var sid = slash > 0 ? testPlugin.slice(0, slash) : 'community'
      var pid = slash > 0 ? testPlugin.slice(slash + 1) : testPlugin
      var blkHit = (doc.extensions.blocked || []).find(function (r) {
        return matchesBlockPattern(r.pattern, sid, pid)
      })
      var reqHit = (doc.extensions.required || []).some(function (r) {
        return r.sourceId === sid && r.pluginId === pid
      })
      pluginVerdict = {
        ref: sid + '/' + pid,
        blocked: Boolean(blkHit),
        reason: blkHit ? blkHit.reason || blkHit.pattern : reqHit ? 'required' : 'allowed'
      }
    }

    return {
      winningGroup: winningGroup,
      doc: doc,
      sourceVerdict: sourceVerdict,
      pluginVerdict: pluginVerdict
    }
  }

  function computeLineDiff(oldStr, newStr) {
    var a = String(oldStr || '').split('\n')
    var b = String(newStr || '').split('\n')
    var out = []
    var max = Math.max(a.length, b.length)
    var i = 0
    var j = 0
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        out.push({ type: 'ctx', text: '  ' + a[i] })
        i += 1
        j += 1
      } else if (j < b.length && (i >= a.length || a.indexOf(b[j], i) === -1 || b.indexOf(a[i], j) > j)) {
        out.push({ type: 'add', text: '+ ' + b[j] })
        j += 1
      } else if (i < a.length) {
        out.push({ type: 'del', text: '- ' + a[i] })
        i += 1
      }
      if (out.length > 400 && max > 400) break
    }
    return out
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  }

  function buildMacOsMobileConfig(doc, hostedUrl) {
    var orgId = sanitizeSafeId(doc.orgId || 'dsh-team', 'dsh-team')
    var orgName = escapeXml(doc.orgName || 'DSH Team Policy')
    var targetUrl = escapeXml(hostedUrl || 'https://YOUR-HOST.example.com/dsh/managed-policy.json')
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0">',
      '<dict>',
      '  <key>PayloadContent</key>',
      '  <array>',
      '    <dict>',
      '      <key>PayloadType</key><string>com.deepseek.harness.agent-plugins</string>',
      '      <key>PayloadIdentifier</key><string>com.deepseek.harness.policy.' + escapeXml(orgId) + '</string>',
      '      <key>PayloadUUID</key><string>A1B2C3D4-0001-4000-8000-000000000001</string>',
      '      <key>PayloadVersion</key><integer>1</integer>',
      '      <key>ManagedPolicyPath</key><string>/Library/Application Support/dsh-agent-plugins/managed-policy.json</string>',
      '      <key>ManagedPolicyUrl</key><string>' + targetUrl + '</string>',
      '    </dict>',
      '  </array>',
      '  <key>PayloadDisplayName</key><string>' + orgName + ' (DSH Agent Plugins)</string>',
      '  <key>PayloadIdentifier</key><string>com.deepseek.harness.profile.' + escapeXml(orgId) + '</string>',
      '  <key>PayloadType</key><string>Configuration</string>',
      '  <key>PayloadUUID</key><string>A1B2C3D4-0001-4000-8000-000000000000</string>',
      '  <key>PayloadVersion</key><integer>1</integer>',
      '</dict>',
      '</plist>'
    ].join('\n')
  }

  function buildMdmCommands(doc, hostedUrl) {
    var raw = String(hostedUrl || '').trim()
    var check = validateHostedPolicyUrl(raw)
    var isSpaPage = /[?&]policy=/i.test(raw)
    if (!check.ok) {
      var errComment = '# Invalid managed-policy.json URL (must be clean https:// URL without quotes, spaces, or shell metacharacters)'
      return {
        valid: false,
        usingPlaceholder: false,
        macos: errComment,
        windows: errComment,
        linux: errComment,
        dropin: errComment,
        mobileconfig: errComment,
        workspace: [
          '# Commit to repository root so teammates inherit automatically',
          'mkdir -p .dsh',
          '# Save exported JSON as .dsh/workspace-policy.json (orgId: ' + (doc.orgId || 'team') + ', rev: ' + (doc.revision || '1.0') + ')'
        ].join('\n')
      }
    }
    var usingPlaceholder = check.empty || isSpaPage
    var srcUrl = usingPlaceholder ? 'https://YOUR-HOST.example.com/dsh/managed-policy.json' : check.url
    return {
      valid: true,
      usingPlaceholder: usingPlaceholder,
      macos: [
        'sudo mkdir -p "/Library/Application Support/dsh-agent-plugins/managed-policy.d"',
        'sudo curl -fsSL "' + srcUrl + '" -o "/Library/Application Support/dsh-agent-plugins/managed-policy.json"',
        'sudo chmod 644 "/Library/Application Support/dsh-agent-plugins/managed-policy.json"'
      ].join('\n'),
      windows: [
        '# Run as Administrator (Program Files is protected against non-admin writes)',
        '$dir = "$env:ProgramFiles\\dsh-agent-plugins"',
        'New-Item -ItemType Directory -Force -Path "$dir\\managed-policy.d" | Out-Null',
        'Invoke-WebRequest -Uri "' + srcUrl + '" -OutFile "$dir\\managed-policy.json"'
      ].join('\n'),
      linux: [
        'sudo install -d -m 755 /etc/dsh-agent-plugins/managed-policy.d',
        'sudo curl -fsSL "' + srcUrl + '" -o /etc/dsh-agent-plugins/managed-policy.json',
        'sudo chmod 644 /etc/dsh-agent-plugins/managed-policy.json'
      ].join('\n'),
      dropin: [
        '# Drop-in fragments under managed-policy.d/*.json merge alphabetically into the OS layer:',
        '#   macOS:   /Library/Application Support/dsh-agent-plugins/managed-policy.d/10-security.json',
        '#   Windows: C:\\Program Files\\dsh-agent-plugins\\managed-policy.d\\10-security.json',
        '#   Linux:   /etc/dsh-agent-plugins/managed-policy.d/10-security.json',
        '# Offline seed plugins dir (colon/semicolon separated):',
        'export DSH_PLUGINS_SEED_DIR="/opt/dsh-seed-plugins:/usr/local/share/dsh-plugins"'
      ].join('\n'),
      mobileconfig: buildMacOsMobileConfig(doc, srcUrl),
      workspace: [
        '# Commit to repository root so teammates inherit automatically',
        'mkdir -p .dsh',
        '# Save exported JSON as .dsh/workspace-policy.json (orgId: ' + (doc.orgId || 'team') + ', rev: ' + (doc.revision || '1.0') + ')'
      ].join('\n')
    }
  }

  function buildTeamAnnouncement(doc, deepLink, locale) {
    var reqNames = doc.extensions.required.map(function (r) {
      return r.pluginId
    })
    if (locale === 'en') {
      return (
        '[' + doc.orgName + '] DSH Team Plugin Policy v' + doc.revision + ':\n' + (reqNames.length > 0 ? 'Required: ' + reqNames.join(', ') + '\n' : '') + 'Sync via:\n' + deepLink
      )
    }
    return (
      '【' +
      doc.orgName +
      '】DSH 团队插件策略 v' +
      doc.revision +
      ' 已上线：\n' +
      (reqNames.length > 0 ? '必装锁定：' + reqNames.join('、') + '\n' : '') +
      '请点击订阅链接或复制 dsh:// 链接在 DSH 中一键同步：\n' +
      deepLink
    )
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
      entryType: 'plugin',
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
      capabilities: { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 },
      updatedAt: String(pkg.updated || latestRel.released_at || '').slice(0, 10),
      featured: false,
      firstParty: false,
      versions: pkg.versions.map(function (v) {
        return { version: v.version, archiveUrl: v.url, sha256: v.sha256 || '', releasedAt: String(v.released_at || '').slice(0, 10), changelog: v.changelog || '' }
      }),
      summary: { zh: desc, en: desc },
      description: { zh: desc, en: desc },
      highlights: { zh: [], en: [] }
    }
  }

  function resolveInitialNavAndView() {
    if (initPolicySlug) return { view: 'policy', nav: 'policy' }
    if (initPackSlug) return { view: 'share', nav: 'custom-markets' }
    if (initNavParam) {
      if (initNavParam === 'marketplaces' || initNavParam === 'plugins' || initNavParam.indexOf('comp:') === 0) {
        return { view: 'market', nav: initNavParam }
      }
      if (initNavParam === 'custom-markets' || initNavParam === 'custom-plugin' || initNavParam === 'author-publish') {
        return { view: 'share', nav: initNavParam }
      }
      if (initNavParam === 'policy') return { view: 'policy', nav: 'policy' }
    }
    if (initViewParam === 'share') return { view: 'share', nav: 'custom-markets' }
    if (initViewParam === 'policy') return { view: 'policy', nav: 'policy' }
    return { view: 'market', nav: 'plugins' }
  }

  /* Application State */
  var initPack = decodePackHash()
  var initRoute = resolveInitialNavAndView()
  var hasToolBayAtBoot = typeof window !== 'undefined' && !!window.ToolBay
  var state = {
    locale: detectLocale(),
    theme: resolveInitialTheme(),
    dshWebUrl: readStorage('dsh_market_web_url', 'http://localhost:3721'),
    view: initRoute.view, // 'market' | 'share' | 'policy' | 'admin'
    nav: initRoute.nav, // 'marketplaces' | 'plugins' | 'comp:<kind>' | 'custom-markets' | 'custom-plugin' | 'author-publish' | 'policy' | 'admin'
    navDrawerOpen: false,
    pendingReturnView: initViewParam === 'share' || initViewParam === 'policy' || initViewParam === 'admin' ? initViewParam : '',
    viewMode: 'grid', // 'grid' | 'list'
    domainTab: 'all',
    stackId: '',
    riskFilter: 'all',
    capFilters: [],
    entryTypeFilter: 'all',
    inLoadoutOnly: false,
    facetsOpen: false,
    packMenuOpen: false,
    isComposingSearch: false,
    sort: 'featured',
    query: '',
    compQuery: '',
    compPluginFilter: '',
    compSort: 'stars',
    componentsIndex: (catalog && catalog.componentsIndex) || { schemaVersion: '1.0.0', counts: {}, items: [] },
    detailTranslateMode: readStorage('dsh_market_mt', '') === 'orig' ? 'orig' : 'zh',
    loadoutIds: initPack.slice(),
    customMarketIds: initPack.slice(),
    customPluginBasket: [],
    zipBuilderDraft: {
      pluginId: 'my-custom-plugin',
      version: '1.0.0',
      description: 'Custom assembled DSH plugin',
      author: 'dsh-team',
      changelog: 'Initial release',
      built: null,
      building: false,
      uploading: false,
      error: ''
    },
    pendingPackIds: hasToolBayAtBoot ? initPack.slice() : [],
    bootHydrating: hasToolBayAtBoot,
    openedSharedPack: initPack.length > 0,
    sharedPackMeta: null,
    sharedPackSlugLoading: Boolean(initPackSlug && hasToolBayAtBoot),
    sharedPackTitle: '',
    sharedPackDesc: '',
    sharedPackOwner: 'DSH Team',
    editingPackRowId: '',
    editingPackSlug: '',
    savingPack: false,
    drawerOpen: false,
    selectedId: null,
    selectedCompId: null,
    selectedVer: '',
    detailOpenRow: '',
    detailCompTab: 'all',
    detailCompSearch: '',
    subPluginSearch: '',
    dataSource: hasToolBayAtBoot ? 'hydrating' : 'bundled',
    marketConfig: {
      adminUserIds: DEFAULT_ADMIN_USER_IDS.slice(),
      adminEmails: DEFAULT_ADMIN_EMAILS.slice(),
      lastUpstreamSyncAt: '',
      sourceOfTruth: 'bundled'
    },
    user: null,
    authChecked: false,
    allCatalogRows: [],
    upstreamSourceRows: [],
    stackRows: [],
    sharedPacks: [],
    teamPolicies: [],
    submissions: [],
    searchMisses: [],
    shareMode: initRoute.nav === 'custom-plugin' ? 'builder' : initRoute.nav === 'author-publish' ? 'author' : 'pack',
    sharePackQuery: '',
    shareOnlySelected: false,
    gitUrl: '',
    gitReason: '',
    gitContact: '',
    gitSubmitting: false,
    gitLookupState: { status: 'idle', messageKey: '', rawMessage: '', stars: 0, desc: '', fullName: '' },
    creatorUploading: false,
    hostedPackages: [],
    creatorDraft: {
      file: null,
      isSample: false,
      inspection: null,
      inspectError: '',
      inspectErrorKey: '',
      packageId: '',
      packageIdManuallyEdited: false,
      version: '1.0.0',
      description: '',
      changelog: ''
    },
    govTab: 'groups', // 'groups' | 'guardrails' | 'simulator' | 'deploy'
    policyMode: 'editor', // 'list' | 'editor'
    policyDeepSlug: initPolicySlug,
    policyDeepLoading: Boolean(initPolicySlug && hasToolBayAtBoot),
    policyDeepRecord: null,
    editingPolicyRowId: '',
    editingPolicySlug: '',
    editingPolicyStatus: 'draft',
    policySnapshots: [],
    selectedDiffVersionId: '',
    savingPolicy: false,
    activeTemplateId: 'blank',
    policyOrgTouched: false,
    policyTouched: false,
    policyDraft: null,
    policySearch: '',
    policyOpenSurfaces: {},
    policyNewBlockPattern: '',
    policyNewBlockReason: '',
    policyNewPresetName: '',
    policyNewMatcherKind: 'github',
    policyNewMatcherVal: '',
    policyNewMatcherTarget: 'strictKnownMarketplaces',
    policyNewGroupName: '',
    policyLinkUrl: '',
    policyPubkey: '',
    policyBearerToken: '',
    simGroupId: 'engineering',
    simTestUrl: 'https://github.com/obra/superpowers',
    simTestPlugin: 'untrusted/random-hook',
    mdmOs: 'macos',
    adminTab: 'entries',
    adminSearch: '',
    adminSubFilter: 'all',
    adminBusyKey: '',
    adminModal: null
  }
  rebuildComponentsIndex(state.componentsIndex)
  if (!state.bootHydrating) pruneLoadoutIds()

  var docCache = {}
  var docFetchInFlight = {}
  var rawFileCache = {}
  var readmeCache = {}
  var mtCache = {}
  var onDeviceTranslatorPromise = null

  function isAdmin() {
    if (!state.user) return false
    if (state.user.is_admin === true) return true
    var cfg = state.marketConfig || {}
    var adminIds = Array.isArray(cfg.adminUserIds) && cfg.adminUserIds.length > 0 ? cfg.adminUserIds : DEFAULT_ADMIN_USER_IDS
    var adminEmails = (Array.isArray(cfg.adminEmails) && cfg.adminEmails.length > 0 ? cfg.adminEmails : DEFAULT_ADMIN_EMAILS).map(function (e) {
      return String(e || '').toLowerCase()
    })
    if (state.user.id && adminIds.indexOf(String(state.user.id)) !== -1) return true
    var email = String(state.user.email || '').toLowerCase()
    if (email && adminEmails.indexOf(email) !== -1) return true
    return false
  }

  function hasToolBayAuth() {
    return typeof window !== 'undefined' && window.ToolBay && window.ToolBay.auth && typeof window.ToolBay.auth.getUser === 'function'
  }

  function hasToolBayTable() {
    return typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function'
  }

  function hasToolBayProxy() {
    return typeof window !== 'undefined' && window.ToolBay && window.ToolBay.proxy && typeof window.ToolBay.proxy.githubRepo === 'function'
  }

  function t(key, vars) {
    var dict = I18N[state.locale] || I18N.zh
    var str = dict[key] || I18N.zh[key] || key
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]))
      })
    }
    return str
  }

  function scrollPageTop() {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0)
    }
  }

  var toastTimer = null
  function clearToast() {
    if (toastTimer) {
      clearTimeout(toastTimer)
      toastTimer = null
    }
    var el = document.getElementById('toast')
    if (el) {
      el.classList.remove('is-open')
      el.textContent = ''
    }
  }

  function showToast(msg) {
    var el = document.getElementById('toast')
    if (!el) return
    el.textContent = msg
    el.classList.add('is-open')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(function () {
      el.classList.remove('is-open')
    }, 2400)
  }

  var missTimer = null
  var searchTrackTimer = null
  var ghTimer = null
  var lastFocusedEl = null
  var detailRowBodies = {}
  var detailComponentMeta = {}

  function findEntry(id) {
    return (
      entries.find(function (e) {
        return e.id === id
      }) || null
    )
  }

  function ensurePolicyDraft() {
    if (!state.policyDraft) {
      state.policyDraft = createBlankPolicyDraft(state.locale)
    }
    return ensureDraftV2Defaults(state.policyDraft, state.locale)
  }

  function applyTheme() {
    var root = document.documentElement
    document.title = t('pageTitle')
    root.lang = state.locale === 'en' ? 'en' : 'zh-CN'
    if (isEmbedDsh) root.setAttribute('data-embed', 'dsh')
    else root.removeAttribute('data-embed')
    if (state.theme === 'dark' || state.theme === 'light') root.setAttribute('data-theme', state.theme)
    else root.removeAttribute('data-theme')
  }

  function syncOverlayLock() {
    var open = Boolean(state.selectedId || state.selectedCompId || state.drawerOpen || state.adminModal)
    document.body.style.overflow = open ? 'hidden' : ''
    if (!open && lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      var target = lastFocusedEl
      lastFocusedEl = null
      try {
        target.focus()
      } catch (_err) {}
    }
  }

  function trapDialogFocus(ev, dialogSelector) {
    if (ev.key !== 'Tab') return
    var dialog = document.querySelector(dialogSelector)
    if (!dialog) return
    var focusables = Array.prototype.slice.call(
      dialog.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')
    )
    if (focusables.length === 0) return
    var first = focusables[0]
    var last = focusables[focusables.length - 1]
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault()
      last.focus()
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault()
      first.focus()
    }
  }

  function triggerInstall(entry, releaseVer) {
    if (!entry) return
    if (entry.entryType === 'directory') {
      if (isSafeHttpUrl(entry.repoUrl)) {
        window.open(entry.repoUrl, '_blank', 'noopener,noreferrer')
      } else {
        showToast(t('gitLookupInvalidUrl'))
      }
      return
    }
    var cmds = setupCommandsFor(entry, state.locale, releaseVer)
    if (isEmbedDsh && hasParentWindow) {
      window.parent.postMessage(
        {
          type: 'dsh-market:import',
          url: cmds.url,
          kind: cmds.kind,
          plugin: entry.pluginSelector || undefined,
          branch: cmds.branch || undefined,
          sha256: cmds.sha256 || undefined,
          version: cmds.version || undefined
        },
        '*'
      )
      safeTrack('one_click_import', { plugin: entry.id, mode: 'embed', kind: cmds.kind })
      showToast(t('embedSentToast'))
      return
    }
    safeTrack('one_click_import', { plugin: entry.id, mode: 'chat_quick', kind: cmds.kind })
    copyText(cmds.chat).then(function (ok) {
      showToast(ok ? t('copiedInstallToast') : t('copyFailedToast'))
    })
  }

  function assignPolicyStatus(entry, role) {
    var d = ensurePolicyDraft()
    state.policyTouched = true
    var ref = resolvePluginSourceRef(entry)
    if (
      !(d.managedSources || []).some(function (s) {
        return s.id === ref.sourceId
      })
    ) {
      d.managedSources.push(ref.source)
    }
    d.required = (d.required || []).filter(function (r) {
      return r.sourceId + '/' + r.pluginId !== ref.key
    })
    d.recommended = (d.recommended || []).filter(function (r) {
      return r.sourceId + '/' + r.pluginId !== ref.key
    })
    if (role === 'required') {
      d.required.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, enforced: true, enforcedSurfaces: ['skills'] })
    } else if (role === 'recommended') {
      d.recommended.push({ sourceId: ref.sourceId, pluginId: ref.pluginId, note: pickText(entry.summary, state.locale, entry.name).slice(0, 120) })
    }
  }

  function toggleLoadout(id) {
    var idx = state.loadoutIds.indexOf(id)
    if (idx === -1) state.loadoutIds.push(id)
    else state.loadoutIds.splice(idx, 1)
    if (state.view === 'market' && (state.nav === 'plugins' || state.nav === 'marketplaces')) {
      updateLoadoutBadge()
      updateMarketResultsInPlace()
    } else if (state.view === 'share' && state.nav === 'custom-markets') {
      updateLoadoutBadge()
      updateSharePackInPlace()
    } else {
      renderApp()
    }
    if (state.selectedId) renderDetailModal(false)
    if (state.drawerOpen) renderLoadoutDrawer(false)
  }

  function toggleCustomMarketItem(id) {
    var idx = state.customMarketIds.indexOf(id)
    if (idx === -1) {
      state.customMarketIds.push(id)
      if (state.loadoutIds.indexOf(id) === -1) state.loadoutIds.push(id)
      showToast(state.locale === 'en' ? 'Added to Custom Market' : '已加入自定义市场')
    } else {
      state.customMarketIds.splice(idx, 1)
    }
    updateLoadoutBadge()
    if (state.selectedId) renderDetailModal(false)
    if (state.nav === 'custom-markets') renderApp()
  }

  function isComponentInBasket(kind, name, pluginId) {
    return state.customPluginBasket.some(function (b) {
      return b.kind === kind && b.name === name && (!pluginId || b.pluginId === pluginId)
    })
  }

  function toggleComponentInBasket(itemObj) {
    var idx = state.customPluginBasket.findIndex(function (b) {
      return b.kind === itemObj.kind && b.name === itemObj.name && b.pluginId === (itemObj.pluginId || b.pluginId)
    })
    if (idx === -1) {
      state.customPluginBasket.push({
        id: itemObj.id || itemObj.kind + ':' + itemObj.name,
        kind: itemObj.kind,
        name: itemObj.name,
        pluginId: itemObj.pluginId || itemObj.primaryPluginId || '',
        pluginName: itemObj.pluginName || itemObj.primaryPluginName || '',
        sourcePath: itemObj.sourcePath || '',
        description: itemObj.description || '',
        bodyMarkdown: itemObj.bodyMarkdown || '',
        command: itemObj.command || '',
        args: itemObj.args || null,
        event: itemObj.event || ''
      })
      state.zipBuilderDraft.built = null
      showToast(state.locale === 'en' ? 'Added to Custom Plugin Basket' : '已加入自定义插件打包篮')
    } else {
      state.customPluginBasket.splice(idx, 1)
      state.zipBuilderDraft.built = null
    }
    if (state.nav.indexOf('comp:') === 0) {
      updateComponentDirectoryInPlace(state.nav.slice(5))
    } else if (state.nav === 'custom-plugin') {
      renderApp()
    }
    if (state.selectedCompId || state.selectedId) {
      renderDetailModal(false)
    }
  }

  function updateLoadoutBadge() {
    var m = computeLoadoutMetrics(state.loadoutIds)
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('has-loadout-bar', m.count > 0)
    }
    var btn = document.getElementById('btnOpenLoadout')
    if (!btn) return
    var span = btn.querySelector('.loadout-label-txt')
    if (span) span.textContent = m.count > 0 ? t('loadoutCount', { count: m.count }) : t('loadoutEmpty')
    var badge = btn.querySelector('.loadout-count-badge')
    if (badge) badge.textContent = m.count > 0 ? String(m.count) : ''
  }

  function renderViewIconSvg(mode) {
    if (mode === 'grid') {
      return '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M3 4h10M3 8h10M3 12h10"/></svg>'
    }
    return '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><rect x="3" y="3" width="4" height="4" rx="1"/><rect x="9" y="3" width="4" height="4" rx="1"/><rect x="3" y="9" width="4" height="4" rx="1"/><rect x="9" y="9" width="4" height="4" rx="1"/></svg>'
  }

  function renderSelectWrap(selectHtml, isFull) {
    return '<span class="select-wrap' + (isFull ? ' is-full' : '') + '">' + selectHtml + '<span class="select-chevron" aria-hidden="true">' + ICONS.chevronDown + '</span></span>'
  }

  /* Discover: De-cluttered Cards (ClaudePluginHub-inspired) */
  function renderMarketCardHtml(e) {
    var inLo = state.loadoutIds.indexOf(e.id) !== -1
    var tier = entryRiskTier(e)
    var rm = riskMeta(tier, state.locale)
    var isZip = entryDistribution(e) === 'archive'
    var isZh = state.locale !== 'en'

    var originTag = ''
    if (e.firstParty) originTag = '<span class="tag">' + esc(t('tagOfficial')) + '</span>'
    else if (isZip) originTag = '<span class="tag">' + esc(t('tagZip')) + '</span>'
    else if (e.entryType === 'marketplace') originTag = '<span class="tag">' + esc(t('tagMarketplace')) + '</span>'
    else if (e.entryType === 'directory') originTag = '<span class="tag">' + esc(t('tagDirectory')) + '</span>'

    var subCount = Array.isArray(e.subPlugins) && e.subPlugins.length > 0 ? e.subPlugins.length : Number(e.subPluginsCount) || 0
    var subPill = subCount > 0 ? '<span class="dedup-pill">' + subCount + (isZh ? ' 个插件' : ' plugins') + '</span>' : ''
    var verHtml = e.version ? '<span class="rc-ver">v' + esc(e.version) + '</span>' : ''
    var authorStr = e.author || e.dialect || 'community'
    var starsLabel = formatStars(e.stars)
    var starsHtml = starsLabel ? '<span class="rc-stars">★ ' + esc(starsLabel) + '</span>' : ''
    var freshTxt = e.updatedAt || e.dialect || 'git'

    var riskHtml =
      '<span class="rc-risk-pill"><span class="dot dot-' +
      esc(tier) +
      '" aria-hidden="true"></span><span>' +
      esc(tier === 'remote-mcp' ? t('riskMcpShort') : rm.label) +
      '</span></span>'

    return (
      '<article class="rc-card' +
      (inLo ? ' is-in-loadout' : '') +
      '" data-entry-id="' +
      esc(e.id) +
      '">' +
      '<div class="rc-author-row">' +
      '<span class="rc-author-name" title="' +
      esc(authorStr) +
      '">' +
      esc(authorStr) +
      '</span>' +
      '<span class="rc-author-tags">' +
      subPill +
      originTag +
      '</span></div>' +
      '<div class="rc-title-row">' +
      '<button type="button" class="rc-name-btn" data-open-id="' +
      esc(e.id) +
      '" title="' +
      esc(e.name) +
      '"><span>' +
      esc(e.name) +
      '</span></button>' +
      verHtml +
      '</div>' +
      '<div class="rc-body"><p class="rc-desc">' +
      formatInlineCode(pickText(e.summary, state.locale, '')) +
      '</p></div>' +
      '<div class="rc-comp-block">' +
      renderSemanticCompBarHtml(e) +
      '<div class="rc-comp-summary">' +
      renderTopCapSummaryHtml(e, state.locale) +
      '</div></div>' +
      '<div class="rc-foot">' +
      starsHtml +
      '<span class="rc-meta-txt">' +
      (starsHtml ? '· ' : '') +
      esc(freshTxt) +
      '</span>' +
      riskHtml +
      '</div></article>'
    )
  }

  function domainTabLabel(dk) {
    if (dk === 'official') return t('tabOfficial')
    if (dk === 'eng') return t('tabEng')
    if (dk === 'mcp') return t('tabMcp')
    if (dk === 'design') return t('tabDesign')
    if (dk === 'quality') return t('tabQuality')
    if (dk === 'knowledge') return t('tabKnowledge')
    return t('tabAll')
  }

  function entryTypeLabel(et) {
    if (et === 'plugin') return t('typePlugin')
    if (et === 'marketplace') return t('typeMarketplace')
    if (et === 'directory') return t('typeDirectory')
    if (et === 'archive') return t('typeArchive')
    return t('typeAll')
  }

  function currentMarketScope() {
    return state.nav === 'marketplaces' ? 'marketplaces' : 'plugins'
  }

  function computeMarketViewData() {
    var scope = currentMarketScope()
    var domainCounts = {}
    var domainBase = filterEntries({
      scope: scope,
      query: state.query,
      stackId: state.stackId,
      riskFilter: state.riskFilter,
      capFilters: state.capFilters,
      entryTypeFilter: state.entryTypeFilter,
      inLoadoutOnly: state.inLoadoutOnly
    })
    DOMAIN_TABS.forEach(function (dk) {
      domainCounts[dk] = domainBase.filter(function (e) {
        return matchesDomainTab(e, dk)
      }).length
    })

    var riskBase = filterEntries({
      scope: scope,
      query: state.query,
      stackId: state.stackId,
      domainTab: state.domainTab,
      capFilters: state.capFilters,
      entryTypeFilter: state.entryTypeFilter,
      inLoadoutOnly: state.inLoadoutOnly
    })
    var riskCounts = { all: riskBase.length, 'prompt-only': 0, 'remote-mcp': 0, 'local-code': 0 }
    riskBase.forEach(function (e) {
      var rt = entryRiskTier(e)
      riskCounts[rt] = (riskCounts[rt] || 0) + 1
    })

    var capBase = filterEntries({
      scope: scope,
      query: state.query,
      stackId: state.stackId,
      domainTab: state.domainTab,
      riskFilter: state.riskFilter,
      entryTypeFilter: state.entryTypeFilter,
      inLoadoutOnly: state.inLoadoutOnly
    })
    var capCounts = {}
    FACET_CAP_KEYS.forEach(function (cap) {
      var nextCaps = state.capFilters.indexOf(cap) !== -1 ? state.capFilters : state.capFilters.concat([cap])
      capCounts[cap] = capBase.filter(function (e) {
        return matchesCapabilityFilters(e, nextCaps)
      }).length
    })

    var typeBase = filterEntries({
      scope: scope,
      query: state.query,
      stackId: state.stackId,
      domainTab: state.domainTab,
      riskFilter: state.riskFilter,
      capFilters: state.capFilters,
      inLoadoutOnly: state.inLoadoutOnly
    })
    var typeCounts = {}
    ENTRY_TYPE_FILTERS.forEach(function (et) {
      typeCounts[et] = typeBase.filter(function (e) {
        return matchesEntryTypeFilter(e, et)
      }).length
    })

    var filtered = filterEntries({
      scope: scope,
      query: state.query,
      stackId: state.stackId,
      domainTab: state.domainTab,
      riskFilter: state.riskFilter,
      capFilters: state.capFilters,
      entryTypeFilter: state.entryTypeFilter,
      inLoadoutOnly: state.inLoadoutOnly,
      sort: state.sort
    })
    return { scope: scope, domainCounts: domainCounts, riskCounts: riskCounts, capCounts: capCounts, typeCounts: typeCounts, filtered: filtered }
  }

  function renderMarketBannerHtml() {
    var isZh = state.locale !== 'en'
    var metrics = computeLoadoutMetrics(state.loadoutIds)
    var activeStack = state.stackId
      ? stacks.find(function (s) {
          return s.id === state.stackId
        }) || null
      : null
    if (activeStack) {
      return (
        '<div class="suggestion-banner">' +
        '<span><strong>' +
        esc(pickText(activeStack.name, state.locale, '')) +
        '</strong> · ' +
        esc(pickText(activeStack.tagline, state.locale, '')) +
        ' · ~' +
        formatTokens(activeStack.totalTokens) +
        ' tok</span>' +
        '<div class="suggestion-actions">' +
        '<button type="button" class="banner-link" id="btnBannerAddPack">' +
        esc(t('addPack')) +
        '</button>' +
        '<button type="button" class="banner-link" id="btnBannerToPolicy">' +
        esc(t('toTeamBtn')) +
        '</button>' +
        '<button type="button" class="banner-link muted" id="btnBannerClear">' +
        esc(t('clearBtn')) +
        '</button>' +
        '</div></div>'
      )
    }
    if (state.openedSharedPack && metrics.count > 0) {
      var sp = state.sharedPackMeta
      var spTitle = sp && sp.title ? sp.title : t('sharedPackTitle')
      var spBy = sp && sp.ownerName ? (isZh ? ' · 来自 ' : ' · by ') + sp.ownerName : ''
      var spDesc = sp && sp.description ? ' — ' + sp.description : ''
      return (
        '<div class="suggestion-banner">' +
        '<span><strong>' +
        esc(spTitle) +
        '</strong>' +
        esc(spBy + spDesc) +
        ' · ' +
        metrics.count +
        (isZh ? ' 项 · ~' : metrics.count === 1 ? ' item · ~' : ' items · ~') +
        formatTokens(metrics.totalTokens) +
        ' tok</span>' +
        '<div class="suggestion-actions">' +
        '<button type="button" class="banner-link" id="btnSharedOpenDrawer">' +
        esc(t('loadoutEmpty')) +
        '</button>' +
        '<button type="button" class="banner-link muted" id="btnSharedDismiss">' +
        esc(t('clearBtn')) +
        '</button>' +
        '</div></div>'
      )
    }
    return ''
  }

  function renderRiskSegHtml(riskCounts) {
    return ['all', 'prompt-only', 'remote-mcp', 'local-code']
      .map(function (rk) {
        var lbl = rk === 'all' ? t('riskAll') : rk === 'prompt-only' ? t('riskPrompt') : rk === 'remote-mcp' ? t('riskMcp') : t('riskCode')
        var explain = rk === 'all' ? t('riskAllExplain') : rk === 'prompt-only' ? t('riskExplainPrompt') : rk === 'remote-mcp' ? t('riskExplainMcp') : t('riskExplainCode')
        return (
          '<button type="button" class="risk-seg-btn' +
          (state.riskFilter === rk ? ' is-active' : '') +
          '" data-risk="' +
          rk +
          '" title="' +
          esc(explain) +
          '">' +
          esc(lbl) +
          ' ' +
          (riskCounts[rk] || 0) +
          '</button>'
        )
      })
      .join('')
  }

  function renderMarketCardsListHtml(filtered) {
    if (filtered.length === 0) {
      return '<div class="empty-state"><p>' + esc(t('emptyMarket')) + '</p><button type="button" class="btn btn-sm" id="btnMarketReset">' + esc(t('resetBtn')) + '</button></div>'
    }
    return filtered.map(renderMarketCardHtml).join('')
  }

  function renderMarketPillsHtml(domainCounts) {
    return DOMAIN_TABS.map(function (dk) {
      var label = domainTabLabel(dk)
      var cnt = domainCounts && domainCounts[dk] !== undefined ? domainCounts[dk] : 0
      var active = state.domainTab === dk ? ' is-active' : ''
      return (
        '<button type="button" class="src-pill' +
        active +
        '" data-pill="' +
        esc(dk) +
        '" title="' +
        esc(label) +
        '">' +
        '<span>' +
        esc(label) +
        '</span>' +
        '<span class="src-pill-count">' +
        cnt +
        '</span></button>'
      )
    }).join('')
  }

  function renderPackButtonInnerHtml() {
    var activeStack = state.stackId
      ? stacks.find(function (s) {
          return s.id === state.stackId
        }) || null
      : null
    var label = activeStack ? pickText(activeStack.name, state.locale, activeStack.id) : t('starterPackLabel')
    return '<span class="pack-btn-label">' + esc(label) + '</span>' + ICONS.chevronDown
  }

  function renderPackMenuPopoverHtml() {
    var isZh = state.locale !== 'en'
    var allActive = !state.stackId
    var rows = [
      '<button type="button" class="pack-pop-item' +
        (allActive ? ' is-active' : '') +
        '" data-pack-opt="" role="menuitem">' +
        '<span class="pack-pop-check">' +
        (allActive ? ICONS.check : '') +
        '</span>' +
        '<span class="pack-pop-main">' +
        '<span class="pack-pop-title">' +
        esc(t('starterPackAll')) +
        '</span>' +
        '</span></button>'
    ]
    stacks.forEach(function (st) {
      var active = state.stackId === st.id
      var cnt = Array.isArray(st.pluginIds) ? st.pluginIds.length : 0
      var meta = cnt + (isZh ? ' 项 · ~' : cnt === 1 ? ' item · ~' : ' items · ~') + formatTokens(st.totalTokens || 0) + ' tok'
      rows.push(
        '<button type="button" class="pack-pop-item' +
          (active ? ' is-active' : '') +
          '" data-pack-opt="' +
          esc(st.id) +
          '" role="menuitem">' +
          '<span class="pack-pop-check">' +
          (active ? ICONS.check : '') +
          '</span>' +
          '<span class="pack-pop-main">' +
          '<span class="pack-pop-head">' +
          '<span class="pack-pop-title">' +
          esc(pickText(st.name, state.locale, st.id)) +
          '</span>' +
          '<span class="pack-pop-meta">' +
          esc(meta) +
          '</span></span>' +
          '<span class="pack-pop-tag">' +
          esc(pickText(st.tagline, state.locale, '')) +
          '</span></span></button>'
      )
    })
    return rows.join('')
  }

  function countActiveFacets(includeRisk) {
    return state.capFilters.length + (state.entryTypeFilter !== 'all' ? 1 : 0) + (state.inLoadoutOnly ? 1 : 0) + (includeRisk && state.riskFilter !== 'all' ? 1 : 0)
  }

  function renderFacetsBtnInnerHtml() {
    var nDesktop = countActiveFacets(false)
    var nMobile = countActiveFacets(true)
    return (
      '<span>' +
      esc(t('facetsBtn')) +
      '</span>' +
      (nDesktop > 0 ? '<span class="facets-badge facets-badge-desktop">· ' + nDesktop + '</span>' : '') +
      (nMobile > 0 ? '<span class="facets-badge facets-badge-mobile">· ' + nMobile + '</span>' : '')
    )
  }

  function renderMarketFacetsHtml(data) {
    var dict = I18N[state.locale] || I18N.zh
    var hasArchive = entries.some(isArchiveEntry)
    var typeKeys = hasArchive ? ENTRY_TYPE_FILTERS : ENTRY_TYPE_FILTERS.slice(0, 4)
    var capPills = FACET_CAP_KEYS.map(function (cap) {
      var active = state.capFilters.indexOf(cap) !== -1
      var lbl = (dict.capFacetLabel && dict.capFacetLabel[cap]) || cap
      var cnt = data && data.capCounts ? data.capCounts[cap] || 0 : 0
      return (
        '<button type="button" class="facet-pill' +
        (active ? ' is-active' : '') +
        '" data-cap-filter="' +
        esc(cap) +
        '" aria-pressed="' +
        (active ? 'true' : 'false') +
        '">' +
        '<span class="comp-dot comp-dot-' +
        esc(cap) +
        '" aria-hidden="true"></span><span>' +
        esc(lbl) +
        '</span><span class="src-pill-count">' +
        cnt +
        '</span></button>'
      )
    }).join('')

    var typePills = typeKeys
      .map(function (et) {
        var active = state.entryTypeFilter === et
        var lbl = entryTypeLabel(et)
        var cnt = data && data.typeCounts ? data.typeCounts[et] || 0 : 0
        return (
          '<button type="button" class="facet-pill' +
          (active ? ' is-active' : '') +
          '" data-etype="' +
          esc(et) +
          '" aria-pressed="' +
          (active ? 'true' : 'false') +
          '">' +
          '<span>' +
          esc(lbl) +
          '</span><span class="src-pill-count">' +
          cnt +
          '</span></button>'
        )
      })
      .join('')

    return (
      '<div class="facets-grid">' +
      '<div class="facets-group facets-risk-section">' +
      '<span class="facets-group-label">' +
      esc(t('riskTierLabel')) +
      '</span>' +
      '<div class="risk-seg" id="marketRiskSegMobile" role="tablist" aria-label="' +
      esc(t('riskTierLabel')) +
      '">' +
      renderRiskSegHtml(data.riskCounts) +
      '</div></div>' +
      '<div class="facets-group">' +
      '<span class="facets-group-label">' +
      esc(t('facetsCapTitle')) +
      '</span>' +
      '<div class="facets-pills">' +
      capPills +
      '</div></div>' +
      '<div class="facets-group">' +
      '<span class="facets-group-label">' +
      esc(t('facetsTypeTitle')) +
      '</span>' +
      '<div class="facets-pills">' +
      typePills +
      '</div></div>' +
      '<div class="facets-group facets-quick-group">' +
      '<span class="facets-group-label">' +
      esc(t('facetsQuickTitle')) +
      '</span>' +
      '<label class="facet-switch">' +
      '<input type="checkbox" id="chkInLoadoutOnly"' +
      (state.inLoadoutOnly ? ' checked' : '') +
      ' />' +
      '<span>' +
      esc(t('inLoadoutOnly')) +
      ' (' +
      state.loadoutIds.length +
      ')</span></label></div></div>'
    )
  }

  function buildActiveFilterChips() {
    var dict = I18N[state.locale] || I18N.zh
    var chips = []
    if (state.domainTab !== 'all') {
      chips.push({ kind: 'domain', val: state.domainTab, label: domainTabLabel(state.domainTab) })
    }
    if (state.riskFilter !== 'all') {
      chips.push({ kind: 'risk', val: state.riskFilter, label: riskMeta(state.riskFilter, state.locale).label })
    }
    state.capFilters.forEach(function (cap) {
      var cLbl = (dict.capUnit && dict.capUnit[cap]) || cap
      chips.push({ kind: 'cap', val: cap, label: t('chipCapPrefix') + cLbl })
    })
    if (state.entryTypeFilter !== 'all') {
      chips.push({ kind: 'etype', val: state.entryTypeFilter, label: entryTypeLabel(state.entryTypeFilter) })
    }
    if (state.stackId) {
      var st = stacks.find(function (s) {
        return s.id === state.stackId
      })
      chips.push({ kind: 'stack', val: state.stackId, label: t('chipStackPrefix') + (st ? pickText(st.name, state.locale, st.id) : state.stackId) })
    }
    if (state.query.trim()) {
      chips.push({ kind: 'query', val: state.query.trim(), label: t('chipQueryPrefix') + state.query.trim() })
    }
    if (state.inLoadoutOnly) {
      chips.push({ kind: 'loadout', val: '1', label: t('chipLoadout') })
    }
    return chips
  }

  function renderActiveFilterBarHtml(shownCount, totalCount) {
    var chips = buildActiveFilterChips()
    if (chips.length === 0) return ''
    return (
      '<span class="filter-count-txt">' +
      esc(t('filterCountFmt', { shown: shownCount, total: totalCount })) +
      '</span>' +
      '<div class="filter-chips-list">' +
      chips
        .map(function (c) {
          return (
            '<button type="button" class="filter-chip" data-clear-filter="' +
            esc(c.kind) +
            '" data-clear-val="' +
            esc(c.val) +
            '"><span>' +
            esc(c.label) +
            '</span><span aria-hidden="true">×</span></button>'
          )
        })
        .join('') +
      '</div>' +
      '<button type="button" class="banner-link muted filter-reset-btn" id="btnResetAllFilters">' +
      esc(t('resetAllBtn')) +
      '</button>'
    )
  }

  function renderComponentCardHtml(comp) {
    var isZh = state.locale !== 'en'
    var desc = (isZh && comp.descriptionZh) || comp.description || comp.name
    var added = isComponentInBasket(comp.kind, comp.name, comp.primaryPluginId)
    var pCount = Number(comp.pluginsCount) || (Array.isArray(comp.alternatives) ? comp.alternatives.length : 1)
    var starsLabel = formatStars(comp.stars)
    return (
      '<article class="comp-card" data-comp-id="' +
      esc(comp.id) +
      '">' +
      '<div class="comp-card-head">' +
      '<span class="comp-dot comp-dot-' +
      esc(comp.kind) +
      '" aria-hidden="true"></span>' +
      '<span class="comp-card-title" title="' +
      esc(comp.name) +
      '">' +
      esc(comp.name) +
      '</span>' +
      '<span class="dedup-pill">' +
      pCount +
      (isZh ? ' 个插件' : pCount === 1 ? ' plugin' : ' plugins') +
      '</span></div>' +
      '<p class="rc-desc">' +
      formatInlineCode(desc) +
      '</p>' +
      '<div class="comp-token-line">' +
      '<span>' +
      esc(t('stageAlwaysLabel')) +
      ' ~' +
      formatTokens(comp.alwaysTokens || 0) +
      ' tok</span>' +
      '<span>· ' +
      esc(t('stageInvokeLabel')) +
      ' ~' +
      formatTokens(comp.invokeTokens || 0) +
      ' tok</span>' +
      (comp.extraFilesCount > 0 ? '<span>· +' + comp.extraFilesCount + (isZh ? ' 附件' : ' files') + '</span>' : '') +
      '</div>' +
      '<div class="comp-card-foot">' +
      '<span class="rc-meta-txt">' +
      esc(comp.primaryPluginName || comp.primaryPluginId || '-') +
      (starsLabel ? ' · ★ ' + starsLabel : '') +
      '</span>' +
      '<button type="button" class="btn btn-sm btn-comp-add' +
      (added ? ' is-added' : '') +
      '" data-add-comp="' +
      esc(comp.id) +
      '">' +
      esc(added ? t('inCustomPlugin') + ' ✓' : t('addToCustomPlugin')) +
      '</button></div></article>'
    )
  }

  function renderComponentDirectoryView(kind) {
    var isZh = state.locale !== 'en'
    var list = filterComponentsDirectory(kind)
    var totalInKind = (componentsByKind[kind] || []).length
    var titleLabel = (I18N[state.locale].capFacetLabel && I18N[state.locale].capFacetLabel[kind]) || kind

    var pluginOpts = {}
    ;(componentsByKind[kind] || []).forEach(function (it) {
      ;(it.alternatives || []).forEach(function (a) {
        if (a && a.pluginId) pluginOpts[a.pluginId] = a.pluginName || a.pluginId
      })
    })
    var pluginKeys = Object.keys(pluginOpts).sort(function (a, b) {
      return pluginOpts[a].localeCompare(pluginOpts[b])
    })

    return (
      '<div class="panel-header">' +
      '<div class="row-gap">' +
      '<span class="comp-dot comp-dot-' +
      esc(kind) +
      '" aria-hidden="true"></span>' +
      '<strong>' +
      esc(titleLabel) +
      '</strong>' +
      '<span class="dedup-pill" id="compDirCount">' +
      list.length +
      ' / ' +
      totalInKind +
      (isZh ? ' 去重组件' : ' deduplicated') +
      '</span></div>' +
      '<button type="button" class="btn btn-sm" id="btnCompGoBuilder">' +
      esc(t('navCustomPlugin')) +
      ' (' +
      state.customPluginBasket.length +
      ')</button></div>' +
      '<div class="market-toolbar">' +
      '<div class="toolbar-primary">' +
      '<div class="search-wrap">' +
      '<span class="search-icon">' +
      ICONS.search +
      '</span>' +
      '<input type="search" id="compSearch" class="search-input" value="' +
      esc(state.compQuery) +
      '" placeholder="' +
      esc(t('compSearchPlaceholder')) +
      '" autocomplete="off" />' +
      '</div>' +
      '<div class="sort-select-wrap">' +
      renderSelectWrap(
        '<select id="compPluginFilter" class="sort-select" aria-label="Source Plugin">' +
          '<option value="">' +
          esc(isZh ? '全部来源插件' : 'All source plugins') +
          '</option>' +
          pluginKeys
            .map(function (pid) {
              return '<option value="' + esc(pid) + '"' + (state.compPluginFilter === pid ? ' selected' : '') + '>' + esc(pluginOpts[pid]) + '</option>'
            })
            .join('') +
          '</select>',
        true
      ) +
      '</div>' +
      '<div class="sort-select-wrap">' +
      renderSelectWrap(
        '<select id="compSort" class="sort-select" aria-label="Sort Components">' +
          '<option value="stars"' +
          (state.compSort === 'stars' ? ' selected' : '') +
          '>' +
          esc(t('sortStars')) +
          '</option>' +
          '<option value="plugins"' +
          (state.compSort === 'plugins' ? ' selected' : '') +
          '>' +
          esc(isZh ? '跨仓出现最多' : 'Most plugins') +
          '</option>' +
          '<option value="tokens"' +
          (state.compSort === 'tokens' ? ' selected' : '') +
          '>' +
          esc(t('sortLightest')) +
          '</option>' +
          '<option value="name"' +
          (state.compSort === 'name' ? ' selected' : '') +
          '>' +
          esc(isZh ? '名称排序' : 'Name A–Z') +
          '</option></select>',
        true
      ) +
      '</div></div></div>' +
      '<div class="comp-grid" id="compDirectoryGrid">' +
      renderComponentGridBodyHtml(kind, list, totalInKind, isZh) +
      '</div>'
    )
  }

  function renderComponentGridBodyHtml(kind, list, totalInKind, isZh) {
    if (list.length > 0) return list.map(renderComponentCardHtml).join('')
    if (totalInKind === 0) {
      var matchingRepos = entries
        .filter(function (e) {
          return e && e.capabilities && Number(e.capabilities[kind]) > 0
        })
        .sort(function (a, b) {
          return (Number(b.capabilities[kind]) || 0) - (Number(a.capabilities[kind]) || 0)
        })
      if (matchingRepos.length > 0) {
        return (
          '<div class="notice-box" style="grid-column:1 / -1;">' +
          esc(
            isZh
              ? '当前离线切片暂未展开该类型的逐项清单，以下仓库包含 ' + kind + ' 能力（联网后将自动同步明细）：'
              : 'Per-item details for this capability are synced online via ToolBay KV; repositories shipping ' + kind + ':'
          ) +
          '</div>' +
          matchingRepos.slice(0, 12).map(renderMarketCardHtml).join('')
        )
      }
    }
    return '<div class="empty-state" style="grid-column:1 / -1;"><p>' + esc(t('emptyMarket')) + '</p></div>'
  }

  function updateComponentDirectoryInPlace(kind) {
    var list = filterComponentsDirectory(kind)
    var totalInKind = (componentsByKind[kind] || []).length
    var isZh = state.locale !== 'en'
    var grid = document.getElementById('compDirectoryGrid')
    if (grid) {
      grid.innerHTML = renderComponentGridBodyHtml(kind, list, totalInKind, isZh)
    }
    var cnt = document.getElementById('compDirCount')
    if (cnt) cnt.textContent = list.length + ' / ' + totalInKind + (isZh ? ' 去重组件' : ' deduplicated')
    var bBtn = document.getElementById('btnCompGoBuilder')
    if (bBtn) bBtn.textContent = t('navCustomPlugin') + ' (' + state.customPluginBasket.length + ')'
  }

  function renderMarketView() {
    if (state.nav && state.nav.indexOf('comp:') === 0) {
      return renderComponentDirectoryView(state.nav.slice(5))
    }
    var data = computeMarketViewData()
    var scopeTotal = entries.filter(function (e) {
      return data.scope === 'marketplaces' ? isMarketplaceOrDirectory(e) : !isMarketplaceOrDirectory(e)
    }).length
    var activeChips = buildActiveFilterChips()
    var facetsDesktopActive = countActiveFacets(false) > 0
    var facetsMobileActive = countActiveFacets(true) > 0
    var subtitle = data.scope === 'marketplaces' ? t('marketplacesSubtitle') : t('marketSubtitle')

    return (
      '<div class="panel-header is-market-header">' +
      '<p class="panel-subtitle">' +
      esc(subtitle) +
      '</p></div>' +
      '<div class="market-toolbar">' +
      '<div class="toolbar-primary">' +
      '<div class="search-wrap">' +
      '<span class="search-icon">' +
      ICONS.search +
      '</span>' +
      '<input type="search" id="marketSearch" class="search-input" value="' +
      esc(state.query) +
      '" placeholder="' +
      esc(t('searchPlaceholder')) +
      '" autocomplete="off" />' +
      '<span id="marketSearchActionSlot">' +
      (state.query
        ? '<button type="button" class="search-clear" id="btnClearSearch" aria-label="' + esc(t('clearSearch')) + '">' + ICONS.close + '</button>'
        : '<span class="search-kbd" aria-hidden="true">/</span>') +
      '</span></div>' +
      '<div class="pack-menu-wrap">' +
      '<button type="button" class="toolbar-btn' +
      (state.stackId ? ' is-active' : '') +
      '" id="btnPackMenu" aria-haspopup="true" aria-expanded="' +
      (state.packMenuOpen ? 'true' : 'false') +
      '">' +
      renderPackButtonInnerHtml() +
      '</button>' +
      '<div class="pack-popover' +
      (state.packMenuOpen ? '' : ' hidden') +
      '" id="packMenuPopover" role="menu">' +
      renderPackMenuPopoverHtml() +
      '</div></div>' +
      '<div class="sort-select-wrap">' +
      renderSelectWrap(
        '<select id="marketSort" class="sort-select" aria-label="Sort">' +
          '<option value="featured"' +
          (state.sort === 'featured' ? ' selected' : '') +
          '>' +
          esc(t('sortFeatured')) +
          '</option>' +
          '<option value="stars"' +
          (state.sort === 'stars' ? ' selected' : '') +
          '>' +
          esc(t('sortStars')) +
          '</option>' +
          '<option value="lightest"' +
          (state.sort === 'lightest' ? ' selected' : '') +
          '>' +
          esc(t('sortLightest')) +
          '</option>' +
          '<option value="recent"' +
          (state.sort === 'recent' ? ' selected' : '') +
          '>' +
          esc(t('sortRecent')) +
          '</option>' +
          '<option value="caps"' +
          (state.sort === 'caps' || state.sort === 'capabilities' ? ' selected' : '') +
          '>' +
          esc(t('sortCaps')) +
          '</option></select>',
        true
      ) +
      '</div>' +
      '<button type="button" class="view-switch-btn" id="btnViewSwitch" data-mode="' +
      esc(state.viewMode) +
      '" title="' +
      esc(state.viewMode === 'grid' ? t('toList') : t('toGrid')) +
      '" aria-label="' +
      esc(state.viewMode === 'grid' ? t('toList') : t('toGrid')) +
      '">' +
      renderViewIconSvg(state.viewMode) +
      '</button></div>' +
      '<div class="toolbar-secondary">' +
      '<div class="source-tabs-box" id="sourceTabsBox">' +
      '<div class="source-tabs-row" id="sourceTabsRow">' +
      renderMarketPillsHtml(data.domainCounts) +
      '</div>' +
      '<button type="button" class="tabs-scroll-cue" id="tabsScrollCue" aria-label="' +
      esc(t('scrollCatsAria')) +
      '">' +
      ICONS.chevronRight +
      '</button></div>' +
      '<div class="filter-bar-right">' +
      '<div class="risk-seg risk-seg-inline" id="marketRiskSeg" role="tablist" aria-label="Risk filters">' +
      renderRiskSegHtml(data.riskCounts) +
      '</div>' +
      '<button type="button" class="toolbar-btn facets-toggle-btn' +
      (state.facetsOpen ? ' is-open' : '') +
      (facetsDesktopActive ? ' has-active-desktop' : '') +
      (facetsMobileActive ? ' has-active-mobile' : '') +
      '" id="btnToggleFacets" aria-expanded="' +
      (state.facetsOpen ? 'true' : 'false') +
      '">' +
      renderFacetsBtnInnerHtml() +
      '</button></div></div></div>' +
      '<div class="facets-panel' +
      (state.facetsOpen ? '' : ' hidden') +
      '" id="marketFacetsPanel">' +
      renderMarketFacetsHtml(data) +
      '</div>' +
      '<div class="active-filter-bar' +
      (activeChips.length === 0 ? ' hidden' : '') +
      '" id="activeFilterBar">' +
      renderActiveFilterBarHtml(data.filtered.length, scopeTotal) +
      '</div>' +
      '<div id="marketPackBar">' +
      renderMarketBannerHtml() +
      '</div>' +
      '<div class="collection" id="marketCollection" data-view="' +
      state.viewMode +
      '">' +
      renderMarketCardsListHtml(data.filtered) +
      '</div>'
    )
  }

  function updateTabsOverflowCue() {
    var box = document.getElementById('sourceTabsBox')
    var row = document.getElementById('sourceTabsRow')
    if (!box || !row) return
    var hasLeft = row.scrollLeft > 8
    var hasMore = row.scrollWidth - row.clientWidth - row.scrollLeft > 12
    box.classList.toggle('has-overflow-left', hasLeft)
    box.classList.toggle('has-overflow-right', hasMore)
  }

  function updateMarketResultsInPlace() {
    var data = computeMarketViewData()
    var scopeTotal = entries.filter(function (e) {
      return data.scope === 'marketplaces' ? isMarketplaceOrDirectory(e) : !isMarketplaceOrDirectory(e)
    }).length
    var col = document.getElementById('marketCollection')
    if (col) {
      col.setAttribute('data-view', state.viewMode)
      col.innerHTML = renderMarketCardsListHtml(data.filtered)
    }

    var tabsRow = document.getElementById('sourceTabsRow')
    if (tabsRow) {
      var prevTabsScroll = tabsRow.scrollLeft
      tabsRow.innerHTML = renderMarketPillsHtml(data.domainCounts)
      tabsRow.scrollLeft = prevTabsScroll
      bindDomainTabButtons()
      updateTabsOverflowCue()
    }

    var rseg = document.getElementById('marketRiskSeg')
    if (rseg) rseg.innerHTML = renderRiskSegHtml(data.riskCounts)
    var rsegMob = document.getElementById('marketRiskSegMobile')
    if (rsegMob) rsegMob.innerHTML = renderRiskSegHtml(data.riskCounts)

    var facetsPanel = document.getElementById('marketFacetsPanel')
    if (facetsPanel) {
      facetsPanel.classList.toggle('hidden', !state.facetsOpen)
      facetsPanel.innerHTML = renderMarketFacetsHtml(data)
      bindFacetsPanelEvents()
    }

    bindRiskSegButtons()

    var facetsBtn = document.getElementById('btnToggleFacets')
    if (facetsBtn) {
      facetsBtn.setAttribute('aria-expanded', state.facetsOpen ? 'true' : 'false')
      facetsBtn.classList.toggle('is-open', state.facetsOpen)
      facetsBtn.classList.toggle('has-active-desktop', countActiveFacets(false) > 0)
      facetsBtn.classList.toggle('has-active-mobile', countActiveFacets(true) > 0)
      facetsBtn.innerHTML = renderFacetsBtnInnerHtml()
    }

    var packBtn = document.getElementById('btnPackMenu')
    if (packBtn) {
      packBtn.classList.toggle('is-active', Boolean(state.stackId))
      packBtn.setAttribute('aria-expanded', state.packMenuOpen ? 'true' : 'false')
      packBtn.innerHTML = renderPackButtonInnerHtml()
    }

    var packPop = document.getElementById('packMenuPopover')
    if (packPop) {
      packPop.classList.toggle('hidden', !state.packMenuOpen)
      packPop.innerHTML = renderPackMenuPopoverHtml()
      bindPackPopoverItems()
    }

    var afb = document.getElementById('activeFilterBar')
    if (afb) {
      var chipsHtml = renderActiveFilterBarHtml(data.filtered.length, scopeTotal)
      afb.classList.toggle('hidden', !chipsHtml)
      afb.innerHTML = chipsHtml
      bindActiveFilterBarEvents()
    }

    var packBar = document.getElementById('marketPackBar')
    if (packBar) {
      packBar.innerHTML = renderMarketBannerHtml()
      bindMarketBannerEvents()
    }

    var slot = document.getElementById('marketSearchActionSlot')
    if (slot) {
      slot.innerHTML = state.query
        ? '<button type="button" class="search-clear" id="btnClearSearch" aria-label="' + esc(t('clearSearch')) + '">' + ICONS.close + '</button>'
        : '<span class="search-kbd" aria-hidden="true">/</span>'
      var clr = document.getElementById('btnClearSearch')
      if (clr) clr.onclick = clearMarketSearch
    }

    var rstBtn = document.getElementById('btnMarketReset')
    if (rstBtn) rstBtn.onclick = resetMarketFilters
  }

  /* Detail Modal 4.0 (Plugins, Marketplaces, & Component Directory Details) */
  function renderDetailRowHtml(rowId, name, summaryHtml, bodyHtml) {
    var isOpen = state.detailOpenRow === rowId
    detailRowBodies[rowId] = bodyHtml
    return (
      '<div class="drow-group" data-row-wrap="' +
      esc(rowId) +
      '">' +
      '<button type="button" class="drow-btn" data-detail-row="' +
      esc(rowId) +
      '" aria-expanded="' +
      (isOpen ? 'true' : 'false') +
      '">' +
      '<span class="drow-name" title="' +
      esc(name) +
      '">' +
      esc(name) +
      '</span>' +
      '<span class="drow-summary">' +
      summaryHtml +
      '</span>' +
      '<span class="drow-chev">' +
      (isOpen ? ICONS.chevronDown : ICONS.chevronRight) +
      '</span></button>' +
      (isOpen ? '<div class="drow-body">' + bodyHtml + '</div>' : '') +
      '</div>'
    )
  }

  function getMergedEntryDoc(entry) {
    if (!entry) return {}
    var kvDoc = docCache[entry.id] || null
    var bundled = bundledEntriesById[entry.id] || null
    var rm = readmeCache[entry.id]
    var readmeMarkdown = (kvDoc && kvDoc.readmeMarkdown) || (rm && rm.markdown) || entry.readmeMarkdown || (bundled && bundled.readmeMarkdown) || ''
    var readmeMarkdownZh = (kvDoc && kvDoc.readmeMarkdownZh) || entry.readmeMarkdownZh || (bundled && bundled.readmeMarkdownZh) || ''
    var readmeUrl = (kvDoc && kvDoc.readmeUrl) || (rm && rm.url) || entry.readmeUrl || ''
    var readmeTruncated = Boolean(kvDoc && kvDoc.readmeTruncated)
    var subPlugins = (kvDoc && Array.isArray(kvDoc.subPlugins) && kvDoc.subPlugins) || (Array.isArray(entry.subPlugins) && entry.subPlugins) || []
    var components = {}
    SURFACE_KEYS.forEach(function (sk) {
      var fromDoc = kvDoc && kvDoc.components && Array.isArray(kvDoc.components[sk]) && kvDoc.components[sk].length > 0 ? kvDoc.components[sk] : null
      var fromEntry = entry.components && Array.isArray(entry.components[sk]) && entry.components[sk].length > 0 ? entry.components[sk] : null
      var fromBundled = bundled && bundled.components && Array.isArray(bundled.components[sk]) && bundled.components[sk].length > 0 ? bundled.components[sk] : null
      components[sk] = fromDoc || fromEntry || fromBundled || []
    })
    return {
      readmeMarkdown: readmeMarkdown,
      readmeMarkdownZh: readmeMarkdownZh,
      readmeUrl: readmeUrl,
      readmeTruncated: readmeTruncated,
      subPlugins: subPlugins,
      components: components
    }
  }

  function isDetailMtZh() {
    return state.locale === 'zh' && state.detailTranslateMode !== 'orig'
  }

  function hasChromeTranslator() {
    return typeof window !== 'undefined' && typeof window.Translator !== 'undefined' && window.Translator !== null && typeof window.Translator.create === 'function'
  }

  function hasDetailTranslation(entry, doc) {
    if (!entry) return false
    if (hasChromeTranslator()) return true
    if ((doc && doc.readmeMarkdownZh) || entry.readmeMarkdownZh) return true
    var subPlugins = (doc && Array.isArray(doc.subPlugins) && doc.subPlugins) || entry.subPlugins || []
    if (
      subPlugins.some(function (sp) {
        return sp && typeof sp.descriptionZh === 'string' && sp.descriptionZh.trim() !== ''
      })
    ) {
      return true
    }
    var comps = (doc && doc.components) || entry.components || {}
    return SURFACE_KEYS.some(function (sk) {
      var list = comps[sk]
      if (!Array.isArray(list)) return false
      return list.some(function (c) {
        return (
          c &&
          typeof c === 'object' &&
          ((typeof c.descriptionZh === 'string' && c.descriptionZh.trim() !== '') || (typeof c.bodyMarkdownZh === 'string' && c.bodyMarkdownZh.trim() !== ''))
        )
      })
    })
  }

  function getOnDeviceTranslator() {
    if (!hasChromeTranslator()) return Promise.reject(new Error('Translator unavailable'))
    if (!onDeviceTranslatorPromise) {
      onDeviceTranslatorPromise = Promise.resolve(window.Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh' })).catch(function (err) {
        onDeviceTranslatorPromise = null
        throw err
      })
    }
    return onDeviceTranslatorPromise
  }

  function translateMarkdownOnDevice(markdown, cacheKey, onDone) {
    var src = String(markdown || '').trim()
    if (!src || !cacheKey || !hasChromeTranslator()) return
    if (mtCache[cacheKey] && (mtCache[cacheKey].loading || mtCache[cacheKey].markdownZh)) return
    mtCache[cacheKey] = { loading: true, markdownZh: '', error: '' }

    var fencedTokens = []
    var inlineTokens = []
    var masked = src.replace(/(^|\r?\n)(`{3,}|~{3,})[\s\S]*?\r?\n\2(?=\r?\n|$)/g, function (full) {
      var idx = fencedTokens.length
      fencedTokens.push(full)
      return '\n[[DSH_CB_' + idx + ']]\n'
    })
    masked = masked.replace(/(`+)([^\n`]+)\1/g, function (full) {
      var idx = inlineTokens.length
      inlineTokens.push(full)
      return '[[DSH_IC_' + idx + ']]'
    })

    var blocks = masked.split(/\n{2,}/)
    getOnDeviceTranslator()
      .then(function (translator) {
        var idx = 0
        var outBlocks = []
        function nextBlock() {
          if (idx >= blocks.length) return Promise.resolve(outBlocks.join('\n\n'))
          var blk = blocks[idx]
          idx += 1
          var trimmed = blk.trim()
          if (!trimmed || /^\[\[DSH_CB_\d+\]\]$/.test(trimmed)) {
            outBlocks.push(blk)
            return nextBlock()
          }
          return Promise.resolve(translator.translate(blk))
            .then(function (zh) {
              outBlocks.push(typeof zh === 'string' && zh.trim() ? zh : blk)
            })
            .catch(function () {
              outBlocks.push(blk)
            })
            .then(nextBlock)
        }
        return nextBlock()
      })
      .then(function (joined) {
        var restored = joined
          .replace(/\[\[DSH_IC_(\d+)\]\]/g, function (m, i) {
            return inlineTokens[Number(i)] !== undefined ? inlineTokens[Number(i)] : m
          })
          .replace(/\[\[DSH_CB_(\d+)\]\]/g, function (m, i) {
            return fencedTokens[Number(i)] !== undefined ? fencedTokens[Number(i)] : m
          })
        mtCache[cacheKey] = { loading: false, markdownZh: restored, error: '' }
        if (typeof onDone === 'function') onDone()
      })
      .catch(function (err) {
        mtCache[cacheKey] = { loading: false, markdownZh: '', error: (err && err.message) || 'error' }
        if (typeof onDone === 'function') onDone()
      })
  }

  function fetchEntryDocIfNeeded(entryId) {
    if (!entryId || docCache[entryId] || docFetchInFlight[entryId]) return
    if (!(typeof window !== 'undefined' && window.ToolBay && window.ToolBay.kv && typeof window.ToolBay.kv.get === 'function')) return
    docFetchInFlight[entryId] = true
    Promise.resolve(window.ToolBay.kv.get('doc_' + entryId))
      .then(function (doc) {
        if (doc && typeof doc === 'object') {
          docCache[entryId] = doc
        }
      })
      .catch(function () {
        // fallback cleanly
      })
      .finally(function () {
        delete docFetchInFlight[entryId]
        if (state.selectedId === entryId || state.selectedCompId) {
          var active = document.activeElement
          var typingInDetail = active && active.closest && active.closest('#detail-modal') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)
          if (typingInDetail) {
            var spBox = document.getElementById('subPluginsListBox')
            if (spBox && state.selectedId === entryId) {
              var curEntry = findEntry(entryId)
              if (curEntry) spBox.innerHTML = renderSubPluginsListHtml(getMergedEntryDoc(curEntry).subPlugins || [], state.subPluginSearch)
            }
          } else {
            renderDetailModal(false)
          }
        }
      })
  }

  function pickCompDescription(comp, effectiveMtZh) {
    if (!comp) return ''
    var normName = String(comp.name || '')
      .trim()
      .toLowerCase()
    var origDesc = String(comp.description || '').trim()
    if (!origDesc || origDesc.toLowerCase() === normName) return ''
    if (effectiveMtZh && typeof comp.descriptionZh === 'string' && comp.descriptionZh.trim()) {
      var zhDesc = comp.descriptionZh.trim()
      return zhDesc.toLowerCase() === normName ? '' : zhDesc
    }
    return origDesc
  }

  function buildComponentBodyHtml(entry, comp, rawKey, rowId) {
    var effectiveMtZh = isDetailMtZh()
    var metaBits = []
    if (comp.argumentHint) metaBits.push('argument-hint: ' + comp.argumentHint)
    if (comp.model) metaBits.push('model: ' + comp.model)
    if (typeof comp.alwaysTokens === 'number') metaBits.push('always ~' + comp.alwaysTokens + ' tok')
    if (typeof comp.invokeTokens === 'number') metaBits.push('invoke ~' + comp.invokeTokens + ' tok')
    if (comp.sourcePath) metaBits.push(comp.sourcePath)

    var fileUrl = isSafeHttpUrl(comp.fileUrl) ? comp.fileUrl : ''
    var metaHtml =
      metaBits.length > 0 || fileUrl
        ? '<div class="comp-meta-row">' +
          '<span class="comp-meta-line">' +
          esc(metaBits.join(' · ')) +
          '</span>' +
          (fileUrl
            ? '<a class="inline-link comp-src-link" href="' +
              esc(fileUrl) +
              '" target="_blank" rel="noopener noreferrer">' +
              esc(t('viewSourceFile')) +
              ' ' +
              ICONS.external +
              '</a>'
            : '') +
          '</div>'
        : ''

    var fullDesc = pickCompDescription(comp, effectiveMtZh)
    var descLeadHtml = fullDesc ? '<div class="comp-desc-lead">' + renderMarkdownInline(fullDesc) + '</div>' : ''

    var cachedRaw = rawFileCache[rawKey]
    var origBodyMd = String(comp.bodyMarkdown || '').trim() || (cachedRaw && cachedRaw.markdown) || ''
    var zhBodyMd = String(comp.bodyMarkdownZh || '').trim()
    var bodyHtml = ''
    if (effectiveMtZh && zhBodyMd) {
      bodyHtml = renderMarkdown(zhBodyMd)
    } else if (origBodyMd) {
      var mtEntry = mtCache[rawKey]
      var isExpandedRow = Boolean(rowId && state.detailOpenRow === rowId)
      var showLazyNote =
        (effectiveMtZh || (state.locale === 'zh' && entry && !hasDetailTranslation(entry, getMergedEntryDoc(entry)))) && ((cachedRaw && cachedRaw.markdown) || comp.lazyBody)
      if (effectiveMtZh && mtEntry && mtEntry.markdownZh) {
        bodyHtml = renderMarkdown(mtEntry.markdownZh)
      } else if (effectiveMtZh && hasChromeTranslator() && !(mtEntry && mtEntry.error)) {
        if (!mtEntry && isExpandedRow) {
          translateMarkdownOnDevice(origBodyMd, rawKey, function () {
            if (state.selectedId && state.detailOpenRow === rowId) {
              patchOpenDetailRowBody(rowId, buildComponentBodyHtml(entry, comp, rawKey, rowId))
            }
          })
          mtEntry = mtCache[rawKey]
        }
        bodyHtml = (mtEntry && mtEntry.loading ? '<div class="mt-inline-note">' + esc(t('mtTranslatingNote')) + '</div>' : '') + renderMarkdown(origBodyMd)
      } else if (showLazyNote) {
        bodyHtml = '<div class="mt-inline-note">' + esc(t('lazyBodyNoMtNote')) + '</div>' + renderMarkdown(origBodyMd)
      } else {
        bodyHtml = renderMarkdown(origBodyMd)
      }
    } else if (cachedRaw && cachedRaw.loading) {
      bodyHtml = '<p class="detail-prose">' + esc(t('loadingComponentBody')) + '</p>'
    } else if (cachedRaw && cachedRaw.error) {
      bodyHtml = '<div class="notice-box">' + esc(t('proxyFetchError')) + '</div>'
    } else if (comp.preview) {
      bodyHtml = renderMarkdown(comp.preview)
    } else if (comp.command || comp.event || comp.url) {
      bodyHtml = '<pre class="mono-block">' + esc(JSON.stringify(comp, null, 2)) + '</pre>'
    } else if (comp.sourcePath && hasToolBayProxy()) {
      bodyHtml = '<p class="detail-prose">' + esc(t('loadingComponentBody')) + '</p>'
    }

    return metaHtml + descLeadHtml + bodyHtml
  }

  function buildReadmeBodyHtml(entry, doc) {
    var effectiveMtZh = isDetailMtZh()
    var rm = readmeCache[entry.id]
    var origMd = (doc && doc.readmeMarkdown) || (rm && rm.markdown) || ''
    var zhMd = (doc && doc.readmeMarkdownZh) || ''
    var safeDocUrl = doc && isSafeHttpUrl(doc.readmeUrl) ? doc.readmeUrl : ''
    var safeRmUrl = rm && isSafeHttpUrl(rm.url) ? rm.url : ''
    var safeRepoUrl = isSafeHttpUrl(entry.repoUrl) ? entry.repoUrl : ''
    var linkUrl = safeDocUrl || safeRmUrl || safeRepoUrl
    var linkFooterHtml = linkUrl
      ? '<div><a class="inline-link" href="' + esc(linkUrl) + '" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;">' + esc(t('viewSourceFile')) + ' ↗</a></div>'
      : ''

    if (effectiveMtZh && zhMd) {
      return (doc && doc.readmeTruncated ? '<div class="notice-box is-warn">' + esc(t('readmeTruncatedNote')) + '</div>' : '') + renderMarkdown(zhMd) + linkFooterHtml
    }
    if (origMd) {
      var rmMtKey = 'readme::' + entry.id
      var rmMt = mtCache[rmMtKey]
      var isExpandedReadme = state.detailOpenRow === 'sys:readme'
      var prefixHtml = doc && doc.readmeTruncated ? '<div class="notice-box is-warn">' + esc(t('readmeTruncatedNote')) + '</div>' : ''
      var renderedMd = origMd
      if (effectiveMtZh && rmMt && rmMt.markdownZh) {
        renderedMd = rmMt.markdownZh
      } else if (effectiveMtZh && hasChromeTranslator() && !(rmMt && rmMt.error)) {
        if (!rmMt && isExpandedReadme) {
          translateMarkdownOnDevice(origMd, rmMtKey, function () {
            if (state.selectedId === entry.id && state.detailOpenRow === 'sys:readme') {
              patchOpenDetailRowBody('sys:readme', buildReadmeBodyHtml(entry, getMergedEntryDoc(entry)))
            }
          })
          rmMt = mtCache[rmMtKey]
        }
        if (rmMt && rmMt.loading) {
          prefixHtml += '<div class="mt-inline-note">' + esc(t('mtTranslatingNote')) + '</div>'
        }
      } else if ((effectiveMtZh || (state.locale === 'zh' && !hasDetailTranslation(entry, doc))) && rm && rm.markdown && !zhMd) {
        prefixHtml += '<div class="mt-inline-note">' + esc(t('lazyBodyNoMtNote')) + '</div>'
      }
      return prefixHtml + renderMarkdown(renderedMd) + linkFooterHtml
    }
    if (rm && rm.loading) {
      return '<p class="detail-prose">' + esc(t('loadingComponentBody')) + '</p>'
    }
    if (rm && rm.error) {
      return (
        '<div class="notice-box">' +
        esc(t('proxyFetchError')) +
        '</div>' +
        (linkUrl
          ? '<div><a class="btn btn-sm" href="' + esc(linkUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('openSourceRepo')) + ' ' + ICONS.external + '</a></div>'
          : '')
      )
    }
    return linkUrl
      ? '<p class="detail-prose">' +
          esc(t('loadingComponentBody')) +
          '</p><div><a class="btn btn-sm" href="' +
          esc(linkUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(t('openSourceRepo')) +
          ' ' +
          ICONS.external +
          '</a></div>'
      : '<p class="detail-prose">-</p>'
  }

  function patchOpenDetailRowBody(rowId, html) {
    detailRowBodies[rowId] = html
    var modal = document.getElementById('detail-modal')
    if (!modal || state.detailOpenRow !== rowId) return
    var scrollEl = modal.querySelector('.modal-scroll')
    var prevScroll = scrollEl ? scrollEl.scrollTop : 0
    var wrap = modal.querySelector('[data-row-wrap="' + CSS.escape(rowId) + '"]')
    if (!wrap) return
    var bodyEl = wrap.querySelector('.drow-body')
    if (bodyEl) {
      bodyEl.innerHTML = html
      if (scrollEl && prevScroll > 0) scrollEl.scrollTop = prevScroll
    }
  }

  function maybeFetchLazyDetailRow(entry, rowId) {
    if (!entry || !rowId) return
    var parsed = parseRepoUrl(entry.repoUrl || entry.sourceUrl || '')
    var isGithub = parsed.valid && !parsed.isArchive && /github\.com$/i.test(parsed.host)

    if (rowId === 'sys:readme') {
      var doc = getMergedEntryDoc(entry)
      if (doc.readmeMarkdown) return
      var rm = readmeCache[entry.id]
      if (rm && (rm.loading || rm.markdown || rm.error)) return
      if (!isGithub || !hasToolBayProxy()) {
        readmeCache[entry.id] = { markdown: '', url: entry.repoUrl || '', error: 'offline' }
        patchOpenDetailRowBody(rowId, buildReadmeBodyHtml(entry, doc))
        return
      }
      readmeCache[entry.id] = { loading: true, markdown: '', url: '', error: '' }
      patchOpenDetailRowBody(rowId, buildReadmeBodyHtml(entry, doc))
      Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo, 'readme'))
        .then(function (resp) {
          var content = ''
          if (resp && typeof resp.content === 'string') {
            content = decodeBase64Utf8(resp.content).trim()
          } else if (typeof resp === 'string') {
            content = resp.trim()
          }
          var safeHtmlUrl = resp && isSafeHttpUrl(resp.html_url) ? resp.html_url : isSafeHttpUrl(entry.repoUrl) ? entry.repoUrl : ''
          readmeCache[entry.id] = {
            loading: false,
            markdown: content,
            url: safeHtmlUrl,
            error: content ? '' : 'empty'
          }
          if (state.selectedId === entry.id) {
            patchOpenDetailRowBody(rowId, buildReadmeBodyHtml(entry, getMergedEntryDoc(entry)))
          }
        })
        .catch(function (err) {
          readmeCache[entry.id] = { loading: false, markdown: '', url: entry.repoUrl || '', error: (err && err.message) || 'error' }
          if (state.selectedId === entry.id) {
            patchOpenDetailRowBody(rowId, buildReadmeBodyHtml(entry, getMergedEntryDoc(entry)))
          }
        })
      return
    }

    if (rowId.indexOf('comp:') === 0) {
      var meta = detailComponentMeta[rowId]
      if (!meta || meta.comp.bodyMarkdown || !meta.comp.sourcePath) return
      var rawKey = meta.rawKey
      var cached = rawFileCache[rawKey]
      if (cached && (cached.loading || cached.markdown || cached.error)) return
      if (!isGithub || !hasToolBayProxy()) {
        rawFileCache[rawKey] = { markdown: '', error: 'offline' }
        patchOpenDetailRowBody(rowId, buildComponentBodyHtml(entry, meta.comp, rawKey, rowId))
        return
      }
      rawFileCache[rawKey] = { loading: true, markdown: '', error: '' }
      patchOpenDetailRowBody(rowId, buildComponentBodyHtml(entry, meta.comp, rawKey, rowId))
      var apiPath =
        'contents/' +
        String(meta.comp.sourcePath || '')
          .split('/')
          .filter(Boolean)
          .map(encodeURIComponent)
          .join('/')
      Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo, apiPath))
        .then(function (resp) {
          var content = ''
          if (resp && typeof resp.content === 'string') {
            content = stripYamlFrontmatter(decodeBase64Utf8(resp.content)).trim()
          } else if (typeof resp === 'string') {
            content = stripYamlFrontmatter(resp).trim()
          }
          rawFileCache[rawKey] = { loading: false, markdown: content, error: content ? '' : 'empty' }
          if (state.selectedId === entry.id) {
            patchOpenDetailRowBody(rowId, buildComponentBodyHtml(entry, meta.comp, rawKey, rowId))
          }
        })
        .catch(function (err) {
          rawFileCache[rawKey] = { loading: false, markdown: '', error: (err && err.message) || 'error' }
          if (state.selectedId === entry.id) {
            patchOpenDetailRowBody(rowId, buildComponentBodyHtml(entry, meta.comp, rawKey, rowId))
          }
        })
    }
  }

  function openDetail(id) {
    if (!state.selectedId && !state.selectedCompId && !state.drawerOpen && !state.adminModal) lastFocusedEl = document.activeElement
    state.selectedCompId = null
    state.selectedId = id
    state.selectedVer = ''
    state.detailOpenRow = ''
    state.detailCompTab = 'all'
    state.detailCompSearch = ''
    state.subPluginSearch = ''
    safeTrack('open_detail', { plugin: id })
    fetchEntryDocIfNeeded(id)
    renderDetailModal(true)
  }

  function openComponentDetail(compId) {
    if (!state.selectedId && !state.selectedCompId && !state.drawerOpen && !state.adminModal) lastFocusedEl = document.activeElement
    state.selectedId = null
    state.selectedCompId = compId
    state.detailOpenRow = ''
    var comp = componentsById[compId]
    if (comp && comp.primaryPluginId) fetchEntryDocIfNeeded(comp.primaryPluginId)
    safeTrack('open_component_detail', { component: compId })
    renderDetailModal(true)
  }

  function closeDetail() {
    state.selectedId = null
    state.selectedCompId = null
    var modal = document.getElementById('detail-modal')
    if (modal) {
      modal.classList.add('hidden')
      modal.innerHTML = ''
    }
    syncOverlayLock()
  }

  function renderSubPluginsListHtml(subPlugins, query) {
    var effectiveMtZh = isDetailMtZh()
    var q = String(query || '')
      .trim()
      .toLowerCase()
    var list = subPlugins.filter(function (sp) {
      if (!q) return true
      return (String(sp.name || '') + ' ' + String(sp.description || '') + ' ' + String(sp.descriptionZh || '') + ' ' + String(sp.category || '')).toLowerCase().indexOf(q) !== -1
    })
    if (list.length === 0) {
      return '<div class="empty-state" style="padding:18px 10px;">' + esc(t('emptyMarket')) + '</div>'
    }
    return list
      .map(function (sp) {
        var metaTag = sp.version ? '<span class="tag">v' + esc(sp.version) + '</span>' : sp.category ? '<span class="tag">' + esc(sp.category) + '</span>' : ''
        var spDesc = effectiveMtZh && sp.descriptionZh ? sp.descriptionZh : sp.description || ''
        return (
          '<div class="drow-group" style="padding:9px 12px;display:flex;flex-direction:column;gap:4px;">' +
          '<div class="row-between"><span class="drow-name">' +
          esc(sp.name || '-') +
          '</span>' +
          metaTag +
          '</div>' +
          (spDesc ? '<div style="font-size:12.5px;color:var(--text-secondary);">' + formatInlineCode(spDesc) + '</div>' : '') +
          '</div>'
        )
      })
      .join('')
  }

  function renderWhatsInsideRowsHtml(entry, doc, activeTab, query) {
    var effectiveMtZh = isDetailMtZh()
    var comps = (doc && doc.components) || entry.components || {}
    var q = String(query || '')
      .trim()
      .toLowerCase()
    var specs = [
      { key: 'skills', title: I18N[state.locale].skillsSection },
      { key: 'agents', title: I18N[state.locale].agentsSection },
      { key: 'commands', title: I18N[state.locale].commandsSection },
      { key: 'hooks', title: I18N[state.locale].hooksSection },
      { key: 'mcp', title: I18N[state.locale].mcpSection },
      { key: 'lsp', title: I18N[state.locale].lspSection },
      { key: 'outputStyles', title: I18N[state.locale].outputStylesSection }
    ]

    var rows = []
    specs.forEach(function (sb) {
      if (activeTab !== 'all' && activeTab !== sb.key) return
      var list = (Array.isArray(comps[sb.key]) && comps[sb.key]) || []
      if (list.length === 0 || typeof list[0] !== 'object' || list[0] === null) return
      list.forEach(function (comp, idx) {
        var cname = String(comp.name || '')
        var summaryTxt = pickCompDescription(comp, effectiveMtZh)
        if (q) {
          var hay = (cname + ' ' + summaryTxt + ' ' + (comp.description || '') + ' ' + (comp.sourcePath || '')).toLowerCase()
          if (hay.indexOf(q) === -1) return
        }
        var rowId = 'comp:' + sb.key + ':' + idx + ':' + cname
        var rawKey = entry.id + '::' + (comp.sourcePath || sb.key + ':' + cname)
        detailComponentMeta[rowId] = { comp: comp, rawKey: rawKey, kind: sb.key }
        var body = buildComponentBodyHtml(entry, comp, rawKey, rowId)
        var tokNote = typeof comp.invokeTokens === 'number' && comp.invokeTokens > 0 ? ' (~' + formatTokens(comp.invokeTokens) + ' tok)' : ''
        rows.push(renderDetailRowHtml(rowId, cname, (summaryTxt ? formatInlineCode(summaryTxt) : esc(sb.title)) + esc(tokNote), body))
      })
    })
    if (rows.length === 0) {
      return '<div class="empty-state" style="padding:18px 10px;">' + esc(t('emptyMarket')) + '</div>'
    }
    return '<div class="drows">' + rows.join('') + '</div>'
  }

  function renderDetailComponents(entry, doc, isZh) {
    var effectiveMtZh = isDetailMtZh()
    var specs = [
      { key: 'skills', title: I18N[state.locale].skillsSection },
      { key: 'agents', title: I18N[state.locale].agentsSection },
      { key: 'commands', title: I18N[state.locale].commandsSection },
      { key: 'hooks', title: I18N[state.locale].hooksSection },
      { key: 'mcp', title: I18N[state.locale].mcpSection },
      { key: 'lsp', title: I18N[state.locale].lspSection },
      { key: 'outputStyles', title: I18N[state.locale].outputStylesSection }
    ]

    var comps = (doc && doc.components) || entry.components || {}
    var presentSpecs = specs.filter(function (sb) {
      var list = comps[sb.key]
      return Array.isArray(list) && list.length > 0 && typeof list[0] === 'object' && list[0] !== null
    })

    var sectionsHtml = ''
    if (presentSpecs.length > 0) {
      var totalItems = presentSpecs.reduce(function (s, sb) {
        return s + comps[sb.key].length
      }, 0)
      var tabsHtml =
        '<button type="button" class="whats-inside-tab' +
        (state.detailCompTab === 'all' ? ' is-active' : '') +
        '" data-wi-tab="all">' +
        esc(t('tabAll')) +
        ' (' +
        totalItems +
        ')</button>' +
        presentSpecs
          .map(function (sb) {
            var act = state.detailCompTab === sb.key
            return (
              '<button type="button" class="whats-inside-tab' +
              (act ? ' is-active' : '') +
              '" data-wi-tab="' +
              sb.key +
              '" style="--tab-color:' +
              (COMP_COLOR_VAR[sb.key] || 'var(--primary-fill)') +
              ';">' +
              '<span class="comp-dot comp-dot-' +
              sb.key +
              '" aria-hidden="true"></span><span>' +
              esc(sb.title) +
              ' (' +
              comps[sb.key].length +
              ')</span></button>'
            )
          })
          .join('')

      sectionsHtml =
        '<div class="detail-block">' +
        '<h4 class="block-head">' +
        esc(t('whatsInsideTitle')) +
        '</h4>' +
        '<div class="whats-inside-bar">' +
        '<div class="whats-inside-tabs">' +
        tabsHtml +
        '</div>' +
        '<div class="whats-inside-search">' +
        '<span class="search-icon">' +
        ICONS.search +
        '</span>' +
        '<input type="search" id="whatsInsideSearch" class="search-input is-compact" value="' +
        esc(state.detailCompSearch) +
        '" placeholder="' +
        esc(t('whatsInsideSearchPh')) +
        '" /></div></div>' +
        '<div id="whatsInsideRowsBox">' +
        renderWhatsInsideRowsHtml(entry, doc, state.detailCompTab, state.detailCompSearch) +
        '</div></div>'
    } else {
      var caps = entry.capabilities || {}
      var capPills = CAP_KEYS.map(function (k) {
        var val = Number(caps[k]) || 0
        if (val <= 0) return ''
        return '<span class="tag"><span class="comp-dot comp-dot-' + k + '" style="margin-right:4px;"></span>' + esc(formatCapLabel(k, val, state.locale)) + '</span>'
      })
        .filter(Boolean)
        .join('')
      if (capPills) {
        var safeCapRepoUrl = isSafeHttpUrl(entry.repoUrl) ? entry.repoUrl : ''
        sectionsHtml =
          '<div class="detail-block">' +
          '<h4 class="block-head">' +
          esc(t('capabilitiesOverview')) +
          '</h4>' +
          '<div class="cap-overview-box">' +
          '<div class="cap-pills-row">' +
          capPills +
          '</div>' +
          '<p class="detail-prose">' +
          esc(t('capabilitiesHonestNote')) +
          '</p>' +
          (safeCapRepoUrl
            ? '<div><a class="btn-ghost inline-link" href="' +
              esc(safeCapRepoUrl) +
              '" target="_blank" rel="noopener noreferrer">' +
              esc(t('browseRepoCta')) +
              ' ' +
              ICONS.external +
              '</a></div>'
            : '') +
          '</div></div>'
      }
    }

    var subPlugins = (doc && Array.isArray(doc.subPlugins) && doc.subPlugins) || []
    if (subPlugins.length > 0) {
      sectionsHtml +=
        '<div class="detail-block">' +
        '<div class="row-between" style="margin-bottom:8px;">' +
        '<h4 class="block-head" style="margin:0;">' +
        esc(t('subPluginsSection')) +
        ' (' +
        subPlugins.length +
        ')</h4>' +
        '<input type="search" id="subPluginSearchIn" class="input" style="max-width:240px;height:28px;" value="' +
        esc(state.subPluginSearch) +
        '" placeholder="' +
        esc(isZh ? '筛选子插件…' : 'Filter sub-plugins…') +
        '" /></div>' +
        '<div class="drows" id="subPluginsListBox" style="max-height:280px;overflow-y:auto;">' +
        renderSubPluginsListHtml(subPlugins, state.subPluginSearch) +
        '</div></div>'
    }

    var parsedRepo = parseRepoUrl(entry.repoUrl || entry.sourceUrl || '')
    var canShowReadme = Boolean(doc.readmeMarkdown || entry.hasReadme || (parsedRepo.valid && !parsedRepo.isArchive && /github\.com$/i.test(parsedRepo.host)))
    if (canShowReadme) {
      var readmeSummary = doc.readmeMarkdown ? (isZh ? '点击展开完整 README 文档' : 'Expand full README.md') : isZh ? '点击加载仓库 README.md' : 'Load repository README.md'
      var readmeHasMt = effectiveMtZh && Boolean(doc.readmeMarkdownZh || (mtCache['readme::' + entry.id] && mtCache['readme::' + entry.id].markdownZh))
      sectionsHtml +=
        '<div class="detail-block"><h4 class="block-head">' +
        esc(t('readmeSection')) +
        (readmeHasMt ? ' <span class="mt-pill">' + esc(t('detailMtBadge')) + '</span>' : '') +
        '</h4><div class="drows">' +
        renderDetailRowHtml('sys:readme', 'README.md', esc(readmeSummary), buildReadmeBodyHtml(entry, doc)) +
        '</div></div>'
    }

    return sectionsHtml
  }

  function bindDetailRowBodyControls(container, cmds) {
    if (!container) return
    container.querySelectorAll('[data-copy-txt]').forEach(function (btn) {
      btn.onclick = function () {
        copyText(btn.getAttribute('data-copy-txt')).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    })
    var webIn = container.querySelector('#dshWebBaseIn')
    if (webIn) {
      webIn.oninput = function () {
        state.dshWebUrl = webIn.value
        writeStorage('dsh_market_web_url', state.dshWebUrl)
        var linkEl = document.getElementById('dshWebOpenLink')
        if (linkEl) linkEl.href = buildDshWebImportUrl(state.dshWebUrl, cmds.hashPart)
      }
    }
  }

  function renderComponentDetailModal(modal, comp, focusInitial) {
    var prevScrollEl = modal.querySelector('.modal-scroll')
    var prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0
    modal.classList.remove('hidden')
    var isZh = state.locale !== 'en'
    var primaryEntry = comp.primaryPluginId ? findEntry(comp.primaryPluginId) : null
    var primaryDoc = primaryEntry ? getMergedEntryDoc(primaryEntry) : null

    // Try hydrating full bodyMarkdown from primaryEntry doc if omitted in slim index
    var resolvedComp = Object.assign({}, comp)
    if (!resolvedComp.bodyMarkdown && primaryDoc && primaryDoc.components && Array.isArray(primaryDoc.components[comp.kind])) {
      var found = primaryDoc.components[comp.kind].find(function (c) {
        return c && c.name === comp.name
      })
      if (found) {
        resolvedComp.bodyMarkdown = found.bodyMarkdown || resolvedComp.bodyMarkdown
        resolvedComp.bodyMarkdownZh = found.bodyMarkdownZh || resolvedComp.bodyMarkdownZh
        resolvedComp.descriptionZh = found.descriptionZh || resolvedComp.descriptionZh
        resolvedComp.sourcePath = found.sourcePath || resolvedComp.sourcePath
        resolvedComp.fileUrl = found.fileUrl || resolvedComp.fileUrl
      }
    }

    var effectiveMtZh = isDetailMtZh()
    var showMt = state.locale === 'zh' && (Boolean(resolvedComp.bodyMarkdownZh || resolvedComp.descriptionZh) || hasChromeTranslator())
    var mtToggleHtml = showMt
      ? '<div class="mt-seg" id="detailMtToggle" role="group" aria-label="' +
        esc(t('detailMtAria')) +
        '">' +
        '<button type="button" class="mt-seg-btn' +
        (effectiveMtZh ? ' is-active' : '') +
        '" data-mt="zh"><span>' +
        esc(t('detailMtZh')) +
        '</span></button>' +
        '<button type="button" class="mt-seg-btn' +
        (!effectiveMtZh ? ' is-active' : '') +
        '" data-mt="orig"><span>' +
        esc(t('detailMtOrig')) +
        '</span></button></div>'
      : ''

    var triggerTxt =
      comp.kind === 'commands'
        ? '/' + String(comp.name || '').replace(/^\//, '')
        : comp.kind === 'skills'
          ? 'Use skill "' + comp.name + '"'
          : comp.kind === 'agents'
            ? 'Delegate to agent "' + comp.name + '"'
            : comp.name
    var added = isComponentInBasket(comp.kind, comp.name, comp.primaryPluginId)
    var alts = Array.isArray(comp.alternatives) ? comp.alternatives : []
    var bodyContentHtml = buildComponentBodyHtml(primaryEntry, resolvedComp, 'compdir::' + comp.id, '')

    modal.innerHTML =
      '<div class="modal-dialog is-wide" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<div class="modal-head">' +
      '<div class="row-gap" style="min-width:0;"><span class="comp-dot comp-dot-' +
      esc(comp.kind) +
      '"></span><h2 class="modal-title" id="detail-title">' +
      esc(comp.name) +
      '</h2><span class="dedup-pill">' +
      alts.length +
      (isZh ? ' 个插件实现' : ' implementations') +
      '</span></div>' +
      '<div class="modal-head-actions">' +
      mtToggleHtml +
      '<button type="button" class="icon-btn" id="detailCloseBtn" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div></div>' +
      '<div class="modal-scroll">' +
      '<div class="stage-cost-card">' +
      '<div class="stage-cost-head"><h4 class="block-head" style="margin:0;">' +
      esc(t('stageCostTitle')) +
      '</h4><span class="hero-meta-txt">' +
      esc((I18N[state.locale].capFacetLabel && I18N[state.locale].capFacetLabel[comp.kind]) || comp.kind) +
      '</span></div>' +
      '<div class="stage-cost-grid">' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageAlwaysLabel')) +
      '</span><span class="stage-cost-tok">~' +
      formatTokens(comp.alwaysTokens || 0) +
      ' tok</span><span class="stage-cost-note">' +
      esc(t('stageAlwaysNote')) +
      '</span></div>' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageInvokeLabel')) +
      '</span><span class="stage-cost-tok">~' +
      formatTokens(comp.invokeTokens || 0) +
      ' tok</span><span class="stage-cost-note">' +
      esc(t('stageInvokeNote')) +
      '</span></div>' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageExtraLabel')) +
      '</span><span class="stage-cost-tok">' +
      (comp.extraFilesCount || 0) +
      (isZh ? ' 附件' : ' files') +
      '</span><span class="stage-cost-note">' +
      esc(t('stageExtraNote', { count: comp.extraFilesCount || 0 })) +
      '</span></div></div></div>' +
      '<div class="detail-block">' +
      '<div class="field-head"><h4 class="block-head" style="margin:0;">' +
      esc(isZh ? '调用与触发方式' : 'Trigger & Usage') +
      '</h4><button type="button" class="btn btn-sm" id="btnCopyCompTrigger">' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制触发指令' : 'Copy Trigger') +
      '</span></button></div>' +
      '<pre class="mono-block">' +
      esc(triggerTxt) +
      '</pre></div>' +
      '<div class="detail-block"><h4 class="block-head">' +
      esc(isZh ? '组件正文与配置' : 'Component Body & Spec') +
      '</h4><div class="drow-body" style="border:1px solid var(--border-l2);border-radius:var(--radius-lg);">' +
      bodyContentHtml +
      '</div></div>' +
      '<div class="detail-block"><h4 class="block-head">' +
      esc(isZh ? '跨仓库多来源实现' : 'Alternative Implementations') +
      ' (' +
      alts.length +
      ')</h4>' +
      '<div class="alt-impl-list">' +
      alts
        .map(function (alt) {
          var altAdded = isComponentInBasket(comp.kind, comp.name, alt.pluginId)
          return (
            '<div class="alt-impl-row">' +
            '<div style="min-width:0;flex:1;"><div class="drow-name">' +
            esc(alt.pluginName || alt.pluginId) +
            (alt.stars ? ' · ★ ' + formatStars(alt.stars) : '') +
            '</div><div class="drow-summary">' +
            esc((alt.author || '-') + (alt.sourcePath ? ' · ' + alt.sourcePath : '')) +
            '</div></div>' +
            '<div class="row-gap">' +
            (isSafeHttpUrl(alt.fileUrl)
              ? '<a class="btn btn-sm" href="' + esc(alt.fileUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(isZh ? '源码' : 'Source') + ' ' + ICONS.external + '</a>'
              : '') +
            '<button type="button" class="btn btn-sm btn-comp-add' +
            (altAdded ? ' is-added' : '') +
            '" data-add-alt="' +
            esc(alt.pluginId) +
            '">' +
            esc(altAdded ? t('inCustomPlugin') + ' ✓' : t('addToCustomPlugin')) +
            '</button></div></div>'
          )
        })
        .join('') +
      '</div></div></div>' +
      '<div class="modal-foot">' +
      '<div class="modal-foot-group">' +
      (primaryEntry
        ? '<button type="button" class="btn-ghost" id="btnOpenPrimaryPlugin">' + esc((isZh ? '查看所属插件：' : 'Open Plugin: ') + primaryEntry.name) + '</button>'
        : '') +
      '</div>' +
      '<div class="modal-foot-group">' +
      '<button type="button" class="btn btn-primary" id="btnCompDetailAdd">' +
      esc(added ? t('inCustomPlugin') + ' ✓' : t('addToCustomPlugin')) +
      '</button></div></div></div>'

    var nextScrollEl = modal.querySelector('.modal-scroll')
    if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop
    syncOverlayLock()
    if (focusInitial) {
      var closeBtn = document.getElementById('detailCloseBtn')
      if (closeBtn) closeBtn.focus()
    }
    document.getElementById('detailCloseBtn').onclick = closeDetail
    modal.querySelectorAll('[data-mt]').forEach(function (btn) {
      btn.onclick = function () {
        var nextMode = btn.getAttribute('data-mt') === 'orig' ? 'orig' : 'zh'
        if (state.detailTranslateMode === nextMode) return
        state.detailTranslateMode = nextMode
        writeStorage('dsh_market_mt', nextMode)
        renderDetailModal(false)
      }
    })
    var copyTrig = document.getElementById('btnCopyCompTrigger')
    if (copyTrig) {
      copyTrig.onclick = function () {
        copyText(triggerTxt).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    }
    var addMain = document.getElementById('btnCompDetailAdd')
    if (addMain) {
      addMain.onclick = function () {
        toggleComponentInBasket(resolvedComp)
      }
    }
    modal.querySelectorAll('[data-add-alt]').forEach(function (btn) {
      btn.onclick = function () {
        var pid = btn.getAttribute('data-add-alt')
        var alt = alts.find(function (a) {
          return a.pluginId === pid
        })
        toggleComponentInBasket({
          id: comp.id,
          kind: comp.kind,
          name: comp.name,
          pluginId: (alt && alt.pluginId) || comp.primaryPluginId,
          pluginName: (alt && alt.pluginName) || comp.primaryPluginName,
          sourcePath: (alt && alt.sourcePath) || resolvedComp.sourcePath,
          description: (alt && alt.description) || resolvedComp.description,
          bodyMarkdown: resolvedComp.bodyMarkdown || ''
        })
      }
    })
    var openPlug = document.getElementById('btnOpenPrimaryPlugin')
    if (openPlug && primaryEntry) {
      openPlug.onclick = function () {
        openDetail(primaryEntry.id)
      }
    }
  }

  function renderDetailModal(focusInitial) {
    var modal = document.getElementById('detail-modal')
    if (modal && state.selectedCompId && componentsById[state.selectedCompId]) {
      renderComponentDetailModal(modal, componentsById[state.selectedCompId], focusInitial)
      return
    }
    var entry = state.selectedId ? findEntry(state.selectedId) : null
    if (!modal || !entry) {
      if (modal) {
        modal.classList.add('hidden')
        modal.innerHTML = ''
      }
      syncOverlayLock()
      return
    }
    var prevScrollEl = modal.querySelector('.modal-scroll')
    var prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0
    detailRowBodies = {}
    detailComponentMeta = {}
    modal.classList.remove('hidden')

    var isZh = state.locale !== 'en'
    var doc = getMergedEntryDoc(entry)
    var versions = versionsForEntry(entry)
    if (!state.selectedVer && versions[0]) state.selectedVer = versions[0].version
    var cmds = setupCommandsFor(entry, state.locale, state.selectedVer)
    var tier = entryRiskTier(entry)
    var rm = riskMeta(tier, state.locale)
    var isZip = entryDistribution(entry) === 'archive'
    var inLo = state.loadoutIds.indexOf(entry.id) !== -1
    var inCustomMarket = state.customMarketIds.indexOf(entry.id) !== -1
    var stageCost = computeEntryStageTokens(entry, doc)
    var starsVal = formatStars(entry.stars)
    var shortSha = entry.lastCommitSha ? String(entry.lastCommitSha).slice(0, 7) : ''

    var kpiStripHtml =
      '<div class="detail-kpi-strip">' +
      '<div class="detail-kpi-item"><span class="detail-kpi-label">' +
      esc(t('starsLabel')) +
      '</span><span class="detail-kpi-val">' +
      esc(starsVal ? '★ ' + starsVal : state.locale === 'en' ? '—' : '未同步') +
      '</span></div>' +
      '<div class="detail-kpi-item"><span class="detail-kpi-label">' +
      esc(t('updatedKpiLabel')) +
      '</span><span class="detail-kpi-val">' +
      esc(entry.updatedAt || '-') +
      '</span></div>' +
      '<div class="detail-kpi-item"><span class="detail-kpi-label">' +
      esc(t('shipsKpiLabel')) +
      '</span><span class="detail-kpi-val">' +
      esc(capSummaryText(entry, state.locale)) +
      '</span></div>' +
      '<div class="detail-kpi-item"><span class="detail-kpi-label">' +
      esc(t('sessionTokKpiLabel')) +
      '</span><span class="detail-kpi-val">~' +
      formatTokens(stageCost.alwaysTokens) +
      ' tok</span></div>' +
      '<div class="detail-kpi-item"><span class="detail-kpi-label">' +
      esc(t('riskKpiLabel')) +
      '</span><span class="detail-kpi-val"><span class="dot dot-' +
      esc(tier) +
      '"></span>' +
      esc(rm.label) +
      '</span></div></div>'

    var stageCardHtml =
      '<div class="stage-cost-card">' +
      '<div class="stage-cost-head"><h4 class="block-head" style="margin:0;">' +
      esc(t('stageCostTitle')) +
      '</h4>' +
      renderSemanticCompBarHtml(entry) +
      '</div>' +
      '<div class="stage-cost-grid">' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageAlwaysLabel')) +
      '</span><span class="stage-cost-tok">~' +
      formatTokens(stageCost.alwaysTokens) +
      ' tok</span><span class="stage-cost-note">' +
      esc(t('stageAlwaysNote')) +
      '</span></div>' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageInvokeLabel')) +
      '</span><span class="stage-cost-tok">~' +
      formatTokens(stageCost.invokeTokens) +
      ' tok</span><span class="stage-cost-note">' +
      esc(t('stageInvokeNote')) +
      '</span></div>' +
      '<div class="stage-cost-col"><span class="stage-cost-badge">' +
      esc(t('stageExtraLabel')) +
      '</span><span class="stage-cost-tok">' +
      stageCost.extraFilesCount +
      (isZh ? ' 附件' : ' files') +
      '</span><span class="stage-cost-note">' +
      esc(t('stageExtraNote', { count: stageCost.extraFilesCount })) +
      '</span></div></div></div>'

    var docLoadingBanner = docFetchInFlight[entry.id] ? '<div class="notice-box" style="margin-top:10px;">' + esc(t('loadingDocsNote')) + '</div>' : ''
    var desc = pickText(entry.description, state.locale, pickText(entry.summary, state.locale, ''))
    var highlights = pickList(entry.highlights, state.locale)
    var introHtml =
      '<div class="detail-block" style="margin-top:0;">' +
      '<h4 class="block-head">' +
      esc(t('introSection')) +
      '</h4>' +
      renderMarkdown(desc) +
      (highlights.length > 0
        ? '<ul class="detail-highlights">' +
          highlights
            .map(function (h) {
              return '<li>' + formatInlineCode(h) + '</li>'
            })
            .join('') +
          '</ul>'
        : '') +
      '</div>'

    var surfaceSections = renderDetailComponents(entry, doc, isZh)

    var verSelectHtml =
      versions.length > 0
        ? '<div class="row-between" style="margin-bottom:6px;"><span class="field-label">' +
          esc(isZh ? '版本切换' : 'Version') +
          '</span>' +
          renderSelectWrap(
            '<select id="detailVerSelect" class="sort-select">' +
              versions
                .map(function (v) {
                  return (
                    '<option value="' +
                    esc(v.version) +
                    '"' +
                    (v.version === state.selectedVer ? ' selected' : '') +
                    '>v' +
                    esc(v.version) +
                    ' · ' +
                    esc(v.releasedAt || '') +
                    '</option>'
                  )
                })
                .join('') +
              '</select>'
          ) +
          '</div>'
        : ''

    var dshWebUrl = buildDshWebImportUrl(state.dshWebUrl, cmds.hashPart)
    var safeDirRepoUrl = isSafeHttpUrl(entry.repoUrl) ? entry.repoUrl : ''
    var auditRowsHtml = ''
    if (entry.entryType === 'directory') {
      auditRowsHtml = renderDetailRowHtml(
        'sys:chat',
        isZh ? '参考目录说明' : 'Directory Reference',
        esc(entry.repoUrl || ''),
        '<p class="detail-prose">' +
          esc(t('directoryNotice')) +
          '</p>' +
          (safeDirRepoUrl
            ? '<div><a class="btn btn-sm" href="' +
              esc(safeDirRepoUrl) +
              '" target="_blank" rel="noopener noreferrer">' +
              esc(t('openSourceRepo')) +
              ' ' +
              ICONS.external +
              '</a></div>'
            : '')
      )
    } else {
      auditRowsHtml =
        renderDetailRowHtml(
          'sys:chat',
          isZh ? '对话一键安装指令' : 'Chat prompt install',
          esc(cmds.chat),
          '<pre class="mono-block">' +
            esc(cmds.chat) +
            '</pre><div><button type="button" class="btn btn-sm" data-copy-txt="' +
            esc(cmds.chat) +
            '">' +
            ICONS.copy +
            '<span>' +
            esc(isZh ? '复制指令' : 'Copy') +
            '</span></button></div>'
        ) +
        (!isEmbedDsh
          ? renderDetailRowHtml(
              'sys:dsh',
              'dsh://agent-plugins/import',
              esc(cmds.dshLink),
              '<pre class="mono-block">' +
                esc(cmds.dshLink) +
                '</pre><div class="row-gap">' +
                '<button type="button" class="btn btn-sm" data-copy-txt="' +
                esc(cmds.dshLink) +
                '">' +
                ICONS.copy +
                '<span>' +
                esc(isZh ? '复制 dsh:// 链接' : 'Copy dsh:// Link') +
                '</span></button>' +
                '<input type="url" id="dshWebBaseIn" class="input" style="max-width:210px;height:28px;" value="' +
                esc(state.dshWebUrl) +
                '" />' +
                '<a class="btn btn-sm" id="dshWebOpenLink" href="' +
                esc(dshWebUrl) +
                '" target="_blank" rel="noopener noreferrer">' +
                ICONS.external +
                '<span>' +
                esc(isZh ? '本地 DSH Web 打开' : 'Open DSH Web') +
                '</span></a></div>'
            )
          : '') +
        renderDetailRowHtml(
          'sys:cli',
          isZh ? 'CLI 与来源校验' : 'CLI & Checksum',
          esc(cmds.sha256 ? 'SHA-256: ' + cmds.sha256.slice(0, 16) + '...' : cmds.version ? 'v' + cmds.version : entry.dialect),
          verSelectHtml + '<pre class="mono-block">' + esc(cmds.cli) + '</pre>'
        )
    }

    var safetyCardHtml =
      '<aside class="safety-card">' +
      '<h4 class="block-head" style="margin:0;">' +
      esc(t('safetySignalsTitle')) +
      '</h4>' +
      '<div class="row-gap"><span class="dot dot-' +
      esc(tier) +
      '"></span><strong style="font-size:12.5px;">' +
      esc(rm.label) +
      '</strong></div>' +
      '<p class="detail-prose" style="font-size:12px;">' +
      esc(rm.explain) +
      '</p>' +
      '<div class="safety-signal-list">' +
      '<div><strong>' +
      esc(t('authorLabel')) +
      ':</strong> ' +
      esc(entry.author || '-') +
      '</div>' +
      '<div><strong>' +
      esc(t('distLabel')) +
      ':</strong> ' +
      esc(isZip ? '.zip Archive' : 'Git (' + (entry.dialect || 'agent-plugins') + ')') +
      '</div>' +
      (entry.license ? '<div><strong>License:</strong> ' + esc(entry.license) + '</div>' : '') +
      (shortSha ? '<div><strong>Commit:</strong> <code>' + esc(shortSha) + '</code></div>' : '') +
      (cmds.sha256 ? '<div><strong>SHA-256:</strong> <code>' + esc(cmds.sha256.slice(0, 14) + '...') + '</code></div>' : '') +
      '</div>' +
      (isSafeHttpUrl(entry.repoUrl)
        ? '<a class="btn btn-sm" href="' + esc(entry.repoUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('openSourceRepo')) + ' ' + ICONS.external + '</a>'
        : '') +
      '</aside>'

    var auditBlock = '<div class="detail-block">' + '<h4 class="block-head">' + esc(t('installAuditSection')) + '</h4>' + '<div class="drows">' + auditRowsHtml + '</div></div>'

    var footPrimaryHtml = ''
    if (entry.entryType === 'directory') {
      footPrimaryHtml = safeDirRepoUrl
        ? '<a class="btn btn-primary" href="' + esc(safeDirRepoUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('openSourceRepo')) + ' ' + ICONS.external + '</a>'
        : ''
    } else if (entry.entryType === 'marketplace') {
      footPrimaryHtml =
        '<button type="button" class="btn btn-primary" id="detailFootInstall">' + esc(isEmbedDsh ? t('detailAddSourceEmbed') : t('detailAddSourceCopy')) + '</button>'
    } else {
      footPrimaryHtml = '<button type="button" class="btn btn-primary" id="detailFootInstall">' + esc(isEmbedDsh ? t('detailInstallEmbed') : t('detailInstallCopy')) + '</button>'
    }

    var showMtToggle = state.locale === 'zh' && hasDetailTranslation(entry, doc)
    var effectiveMtZh = isDetailMtZh()
    var mtToggleHtml = showMtToggle
      ? '<div class="mt-seg" id="detailMtToggle" role="group" aria-label="' +
        esc(t('detailMtAria')) +
        '">' +
        '<button type="button" class="mt-seg-btn' +
        (effectiveMtZh ? ' is-active' : '') +
        '" data-mt="zh"><span>' +
        esc(t('detailMtZh')) +
        '</span></button>' +
        '<button type="button" class="mt-seg-btn' +
        (!effectiveMtZh ? ' is-active' : '') +
        '" data-mt="orig"><span>' +
        esc(t('detailMtOrig')) +
        '</span></button></div>'
      : ''

    modal.innerHTML =
      '<div class="modal-dialog is-wide" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<div class="modal-head">' +
      '<h2 class="modal-title" id="detail-title">' +
      esc(entry.name) +
      '</h2>' +
      '<div class="modal-head-actions">' +
      mtToggleHtml +
      '<button type="button" class="icon-btn" id="detailCloseBtn" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div></div>' +
      '<div class="modal-scroll">' +
      kpiStripHtml +
      stageCardHtml +
      docLoadingBanner +
      '<div class="detail-split">' +
      '<div class="detail-main">' +
      introHtml +
      surfaceSections +
      auditBlock +
      '</div>' +
      safetyCardHtml +
      '</div></div>' +
      '<div class="modal-foot">' +
      '<div class="modal-foot-group">' +
      '<button type="button" class="btn-ghost" id="detailBtnLoadout">' +
      esc(inLo ? t('inLoadout') + ' ✓' : t('addToLoadout')) +
      '</button>' +
      '<button type="button" class="btn-ghost" id="detailBtnCustomMarket">' +
      esc(inCustomMarket ? t('inCustomMarket') + ' ✓' : t('addToCustomMarket')) +
      '</button>' +
      '<button type="button" class="btn-ghost" id="detailBtnShare">' +
      ICONS.copy +
      '<span>' +
      esc(t('copyShareLinkBtn')) +
      '</span></button></div>' +
      '<div class="modal-foot-group">' +
      footPrimaryHtml +
      '</div></div></div>'

    var nextScrollEl = modal.querySelector('.modal-scroll')
    if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop

    syncOverlayLock()
    if (focusInitial) {
      var closeBtn = document.getElementById('detailCloseBtn')
      if (closeBtn) closeBtn.focus()
    }

    modal.querySelectorAll('[data-wi-tab]').forEach(function (tabBtn) {
      tabBtn.onclick = function () {
        state.detailCompTab = tabBtn.getAttribute('data-wi-tab') || 'all'
        modal.querySelectorAll('[data-wi-tab]').forEach(function (x) {
          x.classList.toggle('is-active', x.getAttribute('data-wi-tab') === state.detailCompTab)
        })
        var box = document.getElementById('whatsInsideRowsBox')
        if (box) {
          box.innerHTML = renderWhatsInsideRowsHtml(entry, doc, state.detailCompTab, state.detailCompSearch)
          bindModalDetailRows(modal, entry, cmds)
        }
      }
    })

    var wiSearch = document.getElementById('whatsInsideSearch')
    if (wiSearch) {
      wiSearch.addEventListener('compositionstart', function () {
        state.isComposingSearch = true
      })
      wiSearch.addEventListener('compositionend', function () {
        state.isComposingSearch = false
        state.detailCompSearch = wiSearch.value
        var box = document.getElementById('whatsInsideRowsBox')
        if (box) {
          box.innerHTML = renderWhatsInsideRowsHtml(entry, doc, state.detailCompTab, state.detailCompSearch)
          bindModalDetailRows(modal, entry, cmds)
        }
      })
      wiSearch.addEventListener('input', function (ev) {
        state.detailCompSearch = wiSearch.value
        if (state.isComposingSearch || (ev && ev.isComposing)) return
        var box = document.getElementById('whatsInsideRowsBox')
        if (box) {
          box.innerHTML = renderWhatsInsideRowsHtml(entry, doc, state.detailCompTab, state.detailCompSearch)
          bindModalDetailRows(modal, entry, cmds)
        }
      })
    }

    var spIn = document.getElementById('subPluginSearchIn')
    if (spIn) {
      spIn.oninput = function () {
        state.subPluginSearch = spIn.value
        var box = document.getElementById('subPluginsListBox')
        if (box) box.innerHTML = renderSubPluginsListHtml(doc.subPlugins || [], state.subPluginSearch)
      }
    }

    modal.querySelectorAll('[data-mt]').forEach(function (btn) {
      btn.onclick = function () {
        var nextMode = btn.getAttribute('data-mt') === 'orig' ? 'orig' : 'zh'
        if (state.detailTranslateMode === nextMode) return
        state.detailTranslateMode = nextMode
        writeStorage('dsh_market_mt', nextMode)
        renderDetailModal(false)
      }
    })

    bindModalDetailRows(modal, entry, cmds)
    bindDetailRowBodyControls(modal, cmds)

    var verSel = document.getElementById('detailVerSelect')
    if (verSel) {
      verSel.onchange = function () {
        state.selectedVer = verSel.value
        renderDetailModal(false)
      }
    }
    document.getElementById('detailCloseBtn').onclick = closeDetail
    document.getElementById('detailBtnLoadout').onclick = function () {
      toggleLoadout(entry.id)
    }
    document.getElementById('detailBtnCustomMarket').onclick = function () {
      toggleCustomMarketItem(entry.id)
    }
    document.getElementById('detailBtnShare').onclick = function () {
      var shareUrl = encodePackUrl([entry.id])
      copyText(shareUrl).then(function (ok) {
        showToast(ok ? t('copiedShareLinkToast') : t('copyFailedToast'))
      })
    }
    var footInstallBtn = document.getElementById('detailFootInstall')
    if (footInstallBtn) {
      footInstallBtn.onclick = function () {
        triggerInstall(entry, state.selectedVer)
      }
    }
  }

  function bindModalDetailRows(modal, entry, cmds) {
    modal.querySelectorAll('[data-detail-row]').forEach(function (btn) {
      btn.onclick = function () {
        var rid = btn.getAttribute('data-detail-row')
        var prevOpen = state.detailOpenRow
        var nextOpen = prevOpen === rid ? '' : rid
        state.detailOpenRow = nextOpen

        if (prevOpen && prevOpen !== rid) {
          var prevWrap = modal.querySelector('[data-row-wrap="' + CSS.escape(prevOpen) + '"]')
          if (prevWrap) {
            var pb = prevWrap.querySelector('[data-detail-row]')
            var pc = prevWrap.querySelector('.drow-chev')
            var pd = prevWrap.querySelector('.drow-body')
            if (pb) pb.setAttribute('aria-expanded', 'false')
            if (pc) pc.innerHTML = ICONS.chevronRight
            if (pd) pd.remove()
          }
        }

        var wrap = btn.closest('.drow-group')
        if (!wrap) return
        var chev = btn.querySelector('.drow-chev')
        var existingBody = wrap.querySelector('.drow-body')
        if (nextOpen === rid) {
          btn.setAttribute('aria-expanded', 'true')
          if (chev) chev.innerHTML = ICONS.chevronDown
          var freshBodyHtml =
            rid === 'sys:readme'
              ? buildReadmeBodyHtml(entry, getMergedEntryDoc(entry))
              : rid.indexOf('comp:') === 0 && detailComponentMeta[rid]
                ? buildComponentBodyHtml(entry, detailComponentMeta[rid].comp, detailComponentMeta[rid].rawKey, rid)
                : detailRowBodies[rid]
          if (freshBodyHtml !== undefined) detailRowBodies[rid] = freshBodyHtml
          if (!existingBody && freshBodyHtml !== undefined) {
            var div = document.createElement('div')
            div.className = 'drow-body'
            div.innerHTML = freshBodyHtml
            wrap.appendChild(div)
            bindDetailRowBodyControls(div, cmds)
            var verSelDynamic = div.querySelector('#detailVerSelect')
            if (verSelDynamic) {
              verSelDynamic.onchange = function () {
                state.selectedVer = verSelDynamic.value
                renderDetailModal(false)
              }
            }
          } else if (existingBody && freshBodyHtml !== undefined) {
            existingBody.innerHTML = freshBodyHtml
            bindDetailRowBodyControls(existingBody, cmds)
          }
          maybeFetchLazyDetailRow(entry, rid)
        } else {
          btn.setAttribute('aria-expanded', 'false')
          if (chev) chev.innerHTML = ICONS.chevronRight
          if (existingBody) existingBody.remove()
        }
      }
    })
  }

  /* Login Gate */
  function renderLoginGateHtml() {
    var ctx = typeof window !== 'undefined' && window.__TOOLBAY_CTX__ ? window.__TOOLBAY_CTX__ : null
    var hasAuth = hasToolBayAuth() || Boolean(ctx && ctx.studioUrl && ctx.slug)
    return (
      '<div class="studio-narrow">' +
      '<section class="studio-surface login-gate">' +
      '<div class="login-gate-head">' +
      '<span class="login-gate-mark" aria-hidden="true">' +
      ICONS.lock +
      '</span>' +
      '<div><h2 class="login-gate-title">' +
      esc(t('loginGateTitle')) +
      '</h2></div></div>' +
      '<p class="detail-prose">' +
      esc(t('loginGateDesc')) +
      '</p>' +
      '<ul class="login-gate-list">' +
      '<li>' +
      esc(t('loginGateItem1')) +
      '</li><li>' +
      esc(t('loginGateItem2')) +
      '</li><li>' +
      esc(t('loginGateItem3')) +
      '</li><li>' +
      esc(t('loginGateItem4')) +
      '</li></ul>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-primary" id="btnGateLogin">' +
      esc(t('loginGateCta')) +
      '</button></div>' +
      (!hasAuth ? '<div class="notice-box">' + esc(t('loginGateOfflineNote')) + '</div>' : '') +
      '</section></div>'
    )
  }

  /* Tier 2: Share & Assembly (Custom Marketplaces, Zero-Git .zip Builder, Author Publish) */
  function buildMarketplaceManifestJson(selectedEntries, marketTitle, ownerName, desc) {
    var slug = sanitizeSafeId(marketTitle || 'custom-marketplace', 'custom-marketplace')
    return {
      name: slug,
      owner: { name: ownerName || 'DSH Team' },
      metadata: {
        description: desc || marketTitle || 'Custom DSH plugin marketplace',
        version: '1.0.0'
      },
      plugins: selectedEntries.map(function (e) {
        var ref = resolvePluginSourceRef(e)
        return {
          name: ref.pluginId,
          source: {
            source: e.distribution === 'archive' ? 'url' : 'git',
            url: e.sourceUrl || e.repoUrl
          },
          description: pickText(e.summary, state.locale, e.name)
        }
      })
    }
  }

  function renderSharePackChecklistHtml() {
    var q = state.sharePackQuery.trim().toLowerCase()
    var list = entries.filter(function (e) {
      var checked = state.customMarketIds.indexOf(e.id) !== -1
      if (state.shareOnlySelected && !checked) return false
      if (!q) return true
      var hay = (e.name + ' ' + e.id + ' ' + pickText(e.summary, 'zh', '') + ' ' + pickText(e.summary, 'en', '')).toLowerCase()
      return hay.indexOf(q) !== -1
    })
    if (list.length === 0) {
      return '<div class="empty-state" style="padding:24px 10px;">' + esc(t('emptyMarket')) + '</div>'
    }
    return list
      .map(function (e) {
        var checked = state.customMarketIds.indexOf(e.id) !== -1
        return (
          '<label class="drow-btn" style="cursor:pointer;grid-template-columns:18px minmax(110px,min(200px,42%)) minmax(0,1fr);">' +
          '<input type="checkbox" class="share-pack-chk" value="' +
          esc(e.id) +
          '"' +
          (checked ? ' checked' : '') +
          ' />' +
          '<span class="drow-name" title="' +
          esc(e.name) +
          '">' +
          esc(e.name) +
          '</span>' +
          '<span class="drow-summary">' +
          formatInlineCode(pickText(e.summary, state.locale, '')) +
          '</span></label>'
        )
      })
      .join('')
  }

  function renderSharePackPreviewHtml() {
    var isZh = state.locale !== 'en'
    var selected = state.customMarketIds.map(findEntry).filter(Boolean)
    var packTitle = state.sharedPackTitle || (isZh ? '团队自定义插件市场' : 'Custom Team Marketplace')
    var countBadge = '<span class="tag">' + selected.length + ' ' + esc(isZh ? '项' : selected.length === 1 ? 'item' : 'items') + '</span>'

    if (selected.length === 0) {
      return (
        '<div class="row-between" style="margin-bottom:8px;">' +
        '<h3 class="block-head" style="margin:0;">' +
        esc(isZh ? '2. 排序、导出 marketplace.json 与发布 ?collection=' : '2. Reorder, Export marketplace.json & Publish ?collection=') +
        '</h3>' +
        countBadge +
        '</div>' +
        '<div class="notice-box" style="margin-bottom:12px;">' +
        esc(t('shareEmptySelect')) +
        '</div>'
      )
    }

    var basketRows = selected
      .map(function (e, idx) {
        return (
          '<div class="basket-item-row">' +
          '<div class="basket-item-main"><span class="group-priority-badge">' +
          (idx + 1) +
          '</span><span class="basket-item-name">' +
          esc(e.name) +
          '</span></div>' +
          '<div class="row-gap">' +
          '<button type="button" class="cm-order-btn" data-cm-up="' +
          idx +
          '"' +
          (idx === 0 ? ' disabled' : '') +
          ' title="Move up">↑</button>' +
          '<button type="button" class="cm-order-btn" data-cm-down="' +
          idx +
          '"' +
          (idx === selected.length - 1 ? ' disabled' : '') +
          ' title="Move down">↓</button>' +
          '<button type="button" class="cm-order-btn" data-cm-rem="' +
          esc(e.id) +
          '" title="Remove">×</button></div></div>'
        )
      })
      .join('')

    var packUrl = state.editingPackSlug
      ? encodePackSlugUrl(state.editingPackSlug, 'collection')
      : encodePackUrl(
          selected.map(function (e) {
            return e.id
          })
        )
    var mktJson = JSON.stringify(buildMarketplaceManifestJson(selected, packTitle, state.sharedPackOwner, state.sharedPackDesc), null, 2)

    return (
      '<div class="row-between" style="margin-bottom:8px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '2. 排序、导出 marketplace.json 与发布 ?collection=' : '2. Reorder, Export marketplace.json & Publish ?collection=') +
      '</h3>' +
      countBadge +
      '</div>' +
      '<div class="cm-basket-list" style="margin-bottom:10px;">' +
      basketRows +
      '</div>' +
      '<input type="text" readonly class="input mono-url-single" style="margin-bottom:10px;" value="' +
      esc(packUrl) +
      '" aria-label="Collection URL" />' +
      '<pre class="mono-block" style="max-height:180px;margin-bottom:12px;">' +
      esc(mktJson) +
      '</pre>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-primary" id="btnSaveSharePack"' +
      (state.savingPack ? ' disabled' : '') +
      '>' +
      esc(state.savingPack ? (isZh ? '发布中…' : 'Publishing…') : isZh ? '发布 ?collection= 分享包' : 'Publish ?collection= Pack') +
      '</button>' +
      '<button type="button" class="btn" id="btnExportMarketplaceJson">' +
      ICONS.download +
      '<span>marketplace.json</span></button>' +
      '<button type="button" class="btn" id="btnCopyShareMsg">' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制分享卡片' : 'Copy Card') +
      '</span></button>' +
      '<button type="button" class="btn" id="btnCustomMarketToPolicy">' +
      esc(t('toTeamBtn')) +
      '</button>' +
      (state.editingPackRowId ? '<button type="button" class="btn-ghost" id="btnCancelEditPack">' + esc(isZh ? '取消编辑' : 'Cancel') + '</button>' : '') +
      '</div>'
    )
  }

  function updateSharePackInPlace() {
    var cl = document.getElementById('sharePackChecklist')
    if (cl) {
      cl.innerHTML = renderSharePackChecklistHtml()
      bindSharePackCheckboxes()
    }
    var prev = document.getElementById('sharePackPreviewArea')
    if (prev) {
      prev.innerHTML = renderSharePackPreviewHtml()
      bindSharePackActionButtons()
    }
  }

  function renderMySharedPacksSection(isZh) {
    var uid = state.user && state.user.id
    var mine = (state.sharedPacks || []).filter(function (row) {
      return row && row.data && (!uid || row.data.ownerId === uid)
    })
    return (
      '<section class="studio-surface saved-list-section">' +
      '<div class="row-between" style="margin-bottom:10px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '已保存的自定义市场 (?collection=)' : 'Saved Custom Markets (?collection=)') +
      ' (' +
      mine.length +
      ')</h3></div>' +
      (mine.length === 0
        ? '<p class="panel-subtitle">' + esc(isZh ? '还没有保存过自定义市场，勾选左侧条目并点击「发布 ?collection= 分享包」。' : 'No saved custom markets yet.') + '</p>'
        : '<div class="drows">' +
          mine
            .map(function (row) {
              var d = row.data || {}
              var pid = d.packId || row.id
              var cnt = Array.isArray(d.pluginIds) ? d.pluginIds.length : 0
              var updated = String(d.updatedAt || row.updated || '').slice(0, 10)
              return (
                '<div class="drow-group saved-row">' +
                '<div class="saved-row-main">' +
                '<div class="saved-row-title"><span>' +
                esc(d.title || pid) +
                '</span><span class="tag">' +
                cnt +
                (isZh ? ' 项' : ' items') +
                '</span></div>' +
                '<div class="saved-row-meta">?collection=' +
                esc(pid) +
                (d.description ? ' · ' + esc(d.description) : '') +
                (updated ? ' · ' + esc(updated) : '') +
                '</div></div>' +
                '<div class="row-gap">' +
                '<button type="button" class="btn btn-sm" data-edit-pack="' +
                esc(row.id) +
                '">' +
                esc(isZh ? '编辑' : 'Edit') +
                '</button>' +
                '<button type="button" class="btn btn-sm" data-copy-pack="' +
                esc(pid) +
                '">' +
                esc(isZh ? '复制链接' : 'Copy Link') +
                '</button>' +
                '<button type="button" class="btn btn-sm btn-danger-ghost" data-del-pack="' +
                esc(row.id) +
                '">' +
                esc(isZh ? '删除' : 'Delete') +
                '</button></div></div>'
              )
            })
            .join('') +
          '</div>') +
      '</section>'
    )
  }

  function renderCustomPluginBuilderHtml(isZh) {
    var zb = state.zipBuilderDraft
    var basket = state.customPluginBasket || []
    var hasBlobs = typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.upload === 'function'

    var allIdxItems = []
    COMP_KINDS.forEach(function (k) {
      ;(componentsByKind[k] || []).slice(0, 25).forEach(function (it) {
        allIdxItems.push(it)
      })
    })

    var basketRows =
      basket.length === 0
        ? '<div class="empty-state" style="padding:24px 12px;">' +
          esc(
            isZh
              ? '篮子为空：可在左侧 7 个组件目录中点击「+ 加入自定义插件」，或下方直接快捷挑选。'
              : 'Basket is empty. Add components from the 7 Component Directories or quick-pick below.'
          ) +
          '</div>'
        : '<div class="zip-basket-list">' +
          basket
            .map(function (b, idx) {
              return (
                '<div class="basket-item-row">' +
                '<div class="basket-item-main">' +
                '<span class="comp-dot comp-dot-' +
                esc(b.kind) +
                '"></span>' +
                '<span class="basket-item-name">' +
                esc(b.name) +
                '</span>' +
                '<span class="tag">' +
                esc(b.kind) +
                '</span></div>' +
                '<button type="button" class="cm-order-btn" data-zb-rem="' +
                idx +
                '" title="Remove">×</button></div>'
              )
            })
            .join('') +
          '</div>'

    var quickPickHtml =
      allIdxItems.length > 0
        ? '<div class="row-gap" style="margin-top:12px;">' +
          renderSelectWrap(
            '<select id="zbQuickAddSel" class="select">' +
              allIdxItems
                .map(function (it) {
                  return '<option value="' + esc(it.id) + '">' + esc('[' + it.kind + '] ' + it.name + ' (' + (it.primaryPluginName || '') + ')') + '</option>'
                })
                .join('') +
              '</select>',
            true
          ) +
          '<button type="button" class="btn btn-sm" id="btnZbQuickAdd">' +
          esc(isZh ? '+ 添加组件' : '+ Add') +
          '</button></div>'
        : ''

    var builtHtml = ''
    if (zb.error) {
      builtHtml = '<div class="notice-box is-danger" style="margin-top:12px;">' + esc(zb.error) + '</div>'
    } else if (zb.built) {
      builtHtml =
        '<div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">' +
        '<div class="sha256-box"><span>SHA-256: ' +
        esc(zb.built.sha256) +
        '</span><button type="button" class="btn btn-sm" data-copy-txt="' +
        esc(zb.built.sha256) +
        '">' +
        ICONS.copy +
        '</button></div>' +
        '<div class="zip-tree-list">' +
        zb.built.files
          .map(function (f) {
            return '<div>' + esc(f.path + ' (' + f.size + ' B)') + '</div>'
          })
          .join('') +
        '</div>' +
        '<div class="row-gap">' +
        '<button type="button" class="btn btn-primary" id="btnDownloadBuiltZip">' +
        ICONS.download +
        '<span>' +
        esc(isZh ? '下载 ' + zb.built.fileName : 'Download ' + zb.built.fileName) +
        '</span></button>' +
        (hasBlobs
          ? '<button type="button" class="btn" id="btnPublishBuiltZip"' +
            (zb.uploading ? ' disabled' : '') +
            '>' +
            ICONS.upload +
            '<span>' +
            esc(zb.uploading ? (isZh ? '上传发布中…' : 'Uploading…') : isZh ? '上传并发布到 ToolBay.blobs' : 'Publish to ToolBay.blobs') +
            '</span></button>'
          : '') +
        '</div></div>'
    }

    return (
      '<div class="zip-builder-workbench">' +
      '<section class="studio-surface">' +
      '<div class="row-between" style="margin-bottom:10px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '1. 已选组件篮子' : '1. Selected Components') +
      ' (' +
      basket.length +
      ')</h3>' +
      (basket.length > 0 ? '<button type="button" class="btn btn-sm" id="btnZbClearBasket">' + esc(t('clearBtn')) + '</button>' : '') +
      '</div>' +
      basketRows +
      quickPickHtml +
      '</section>' +
      '<section class="studio-surface">' +
      '<h3 class="block-head">' +
      esc(isZh ? '2. 生成标准 .claude-plugin/plugin.json 与 PKZIP 包' : '2. Build Standard PKZIP Plugin (.claude-plugin/plugin.json)') +
      '</h3>' +
      '<div class="form-grid-2" style="margin-bottom:10px;">' +
      '<div class="field-group"><label class="field-label" for="zpPluginId">pluginId *</label><input id="zpPluginId" class="input" value="' +
      esc(zb.pluginId) +
      '" placeholder="my-custom-plugin" /></div>' +
      '<div class="field-group"><label class="field-label" for="zpVersion">' +
      esc(isZh ? '版本 *' : 'Version *') +
      '</label><input id="zpVersion" class="input" value="' +
      esc(zb.version) +
      '" placeholder="1.0.0" /></div></div>' +
      '<div class="form-grid-2" style="margin-bottom:10px;">' +
      '<div class="field-group"><label class="field-label" for="zpAuthor">' +
      esc(isZh ? '作者' : 'Author') +
      '</label><input id="zpAuthor" class="input" value="' +
      esc(zb.author) +
      '" /></div>' +
      '<div class="field-group"><label class="field-label" for="zpChangelog">' +
      esc(isZh ? '变更说明' : 'Changelog') +
      '</label><input id="zpChangelog" class="input" value="' +
      esc(zb.changelog) +
      '" /></div></div>' +
      '<div class="field-group" style="margin-bottom:12px;"><label class="field-label" for="zpDesc">' +
      esc(isZh ? '插件简介' : 'Description') +
      '</label><input id="zpDesc" class="input" value="' +
      esc(zb.description) +
      '" /></div>' +
      '<button type="button" class="btn btn-primary" id="btnBuildStandardZip"' +
      (zb.building ? ' disabled' : '') +
      '>' +
      esc(zb.building ? (isZh ? '正在打包…' : 'Building…') : isZh ? '生成标准 .zip 并计算 SHA-256' : 'Build .zip & Compute SHA-256') +
      '</button>' +
      builtHtml +
      '</section></div>'
    )
  }

  function formatReviewNoteText(rawNote, isZh) {
    if (!rawNote) return ''
    if (typeof rawNote === 'object') return pickText(rawNote, isZh ? 'zh' : 'en', '')
    var str = String(rawNote).trim()
    if (str === '已通过并同步至官方目录' && !isZh) return 'Approved and synced to catalog'
    return str
  }

  function renderMySubmissionsSection(isZh) {
    var uid = state.user && state.user.id
    var mine = (state.submissions || []).filter(function (row) {
      return row && row.data && row.data.ownerId === uid
    })
    return (
      '<section class="studio-surface saved-list-section">' +
      '<h3 class="block-head">' +
      esc(isZh ? '我的提交记录' : 'My Submissions') +
      ' (' +
      mine.length +
      ')</h3>' +
      (mine.length === 0
        ? '<p class="panel-subtitle">' + esc(isZh ? '暂无提交记录。提交后可在此实时查看审核进度。' : 'No submissions yet.') + '</p>'
        : '<div class="drows">' +
          mine
            .map(function (row) {
              var d = row.data || {}
              var st = d.status || 'pending'
              var tone = st === 'approved' ? 'tone-success' : st === 'rejected' ? 'tone-danger' : 'tone-warning'
              var stLabel = st === 'approved' ? (isZh ? '已收录' : 'Approved') : st === 'rejected' ? (isZh ? '已驳回' : 'Rejected') : isZh ? '待审核' : 'Pending'
              return (
                '<div class="drow-group saved-row">' +
                '<div class="saved-row-main">' +
                '<div class="saved-row-title"><span class="drow-name">' +
                esc(d.packageId || d.repoUrl || '-') +
                '</span><span class="tag ' +
                tone +
                '">' +
                esc(stLabel) +
                '</span></div>' +
                '<div class="saved-row-meta">' +
                esc(d.repoUrl || '') +
                (d.submittedAt ? ' · ' + esc(String(d.submittedAt).slice(0, 10)) : '') +
                '</div>' +
                (formatReviewNoteText(d.reviewNote, isZh)
                  ? '<div class="saved-row-meta">' + esc((isZh ? '审核备注：' : 'Review note: ') + formatReviewNoteText(d.reviewNote, isZh)) + '</div>'
                  : '') +
                '</div></div>'
              )
            })
            .join('') +
          '</div>') +
      '</section>'
    )
  }

  function renderGitPreviewHtml() {
    var isZh = state.locale !== 'en'
    var rawTrimmed = state.gitUrl.trim()
    if (!rawTrimmed) return ''
    var parsed = parseRepoUrl(rawTrimmed)
    if (!parsed.valid) {
      return '<div class="notice-box is-warn" style="margin-top:10px;">' + esc(t('gitLookupInvalidUrl')) + '</div>'
    }
    var rows = ''
    if (parsed.isArchive) {
      rows =
        '<dl class="kv-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:8px;">' +
        '<div><dt>ID</dt><dd class="mono">' +
        esc(parsed.pluginId) +
        '</dd></div>' +
        '<div><dt>' +
        esc(isZh ? '归档主机' : 'Archive Host') +
        '</dt><dd>' +
        esc(parsed.host) +
        '</dd></div></dl>'
    } else {
      rows =
        '<dl class="kv-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:8px;">' +
        '<div><dt>ID</dt><dd class="mono">' +
        esc(parsed.pluginId) +
        '</dd></div>' +
        '<div><dt>' +
        esc(isZh ? '维护者 / 主机' : 'Owner / Host') +
        '</dt><dd>' +
        esc(parsed.owner + ' · ' + parsed.host) +
        '</dd></div></dl>'
    }
    var warnHtml = parsed.isDeepPath ? '<div class="notice-box is-warn" style="margin-top:8px;">' + esc(t('gitLookupDeepWarn')) + '</div>' : ''
    var st = state.gitLookupState || { status: 'idle' }
    var lookupHtml = ''
    if (st.status === 'loading' || st.status === 'proxyUnavailable' || st.status === 'nonGithub') {
      lookupHtml = '<div class="notice-box" style="margin-top:8px;">' + esc(t(st.messageKey)) + '</div>'
    } else if (st.status === 'error') {
      var errTxt = st.messageKey ? t(st.messageKey) : st.rawMessage || t('gitLookupFailed')
      lookupHtml = '<div class="notice-box is-danger" style="margin-top:8px;">' + esc(errTxt) + '</div>'
    } else if (st.status === 'ok') {
      var descTxt = st.desc ? st.desc.slice(0, 90) : t('gitRepoFallbackDesc')
      lookupHtml = '<div class="notice-box" style="margin-top:8px;">' + esc('GitHub ★ ' + st.stars + ' · ' + st.fullName + ' — ' + descTxt) + '</div>'
    }
    return '<div class="cap-overview-box" style="margin-top:10px;">' + rows + '<p class="hero-mono">' + esc(parsed.cleanUrl) + '</p>' + warnHtml + lookupHtml + '</div>'
  }

  function renderAuthorPublishHtml(isZh) {
    if (!state.user) return renderLoginGateHtml()
    var hasBlobs = typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.upload === 'function'
    var cd = state.creatorDraft
    var ins = cd.inspection
    var renderedInspectErr = cd.inspectErrorKey ? t(cd.inspectErrorKey) : cd.inspectError
    var auditHtml = renderedInspectErr
      ? '<div class="notice-box is-warn" style="margin-bottom:12px;">' + esc(renderedInspectErr) + '</div>'
      : ins
        ? (cd.isSample ? '<div class="notice-box is-warn" style="margin-bottom:10px;">' + esc(t('zipSampleBanner')) + '</div>' : '') +
          '<div class="inspect-kv" style="margin-bottom:12px;">' +
          '<div class="inspect-row"><span class="inspect-key">' +
          esc(isZh ? '文件与格式' : 'File & Format') +
          '</span><span class="inspect-val">' +
          esc(ins.fileName + ' · ' + ins.format + (ins.format === 'zip' ? ' · ' + ins.fileCount + ' ' + (isZh ? '个文件' : 'files') : '')) +
          '</span></div>' +
          '<div class="inspect-row"><span class="inspect-key">' +
          esc(isZh ? '路径安全扫描' : 'Path Security Scan') +
          '</span><span class="inspect-val">' +
          esc(
            ins.format === 'targz' ? t('zipTarNotice') : ins.unsafePath ? t('inspectorUnsafe', { path: ins.unsafePath }) : isZh ? '未发现 ../ 或绝对路径遍历' : 'Passed cleanly'
          ) +
          '</span></div>' +
          '<div class="inspect-row"><div class="row-between"><span class="inspect-key">SHA-256</span>' +
          '<button type="button" class="btn-ghost" data-copy-txt="' +
          esc(ins.sha256 || '') +
          '">' +
          ICONS.copy +
          '<span>' +
          esc(t('zipCopySha')) +
          '</span></button></div><span class="inspect-val mono">' +
          esc(ins.sha256 || '-') +
          '</span></div></div>'
        : '<div class="notice-box" style="margin-bottom:12px;">' + esc(t('inspectorIdle')) + '</div>'

    var myPkgs = (state.hostedPackages || []).filter(function (p) {
      return p && p.owner_id === state.user.id
    })
    var myListHtml =
      myPkgs.length === 0
        ? '<p class="panel-subtitle">' + esc(isZh ? '暂无托管 .zip 压缩包。' : 'No hosted archives yet.') + '</p>'
        : '<div class="drows">' +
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
                    esc(t('zipDeleteVerTitle')) +
                    '">×</button></span>'
                  )
                })
                .join('')
              return (
                '<div class="drow-group" style="padding:9px 12px;display:flex;flex-direction:column;gap:6px;">' +
                '<div class="row-between"><strong class="drow-name">' +
                esc(p.package_id + ' · v' + p.latest) +
                '</strong><button type="button" class="btn btn-sm pick-pkg-btn" data-pkg="' +
                esc(p.package_id) +
                '">' +
                esc(isZh ? '发新版本' : 'New Version') +
                '</button></div><div class="row-gap">' +
                verTags +
                '</div></div>'
              )
            })
            .join('') +
          '</div>'

    var canUploadRealFile = Boolean(cd.file) && !cd.isSample && !(ins && ins.unsafePath) && !state.creatorUploading
    return (
      '<div class="studio-split">' +
      '<section class="studio-surface">' +
      '<h3 class="block-head">' +
      esc(isZh ? '提交 Git 仓库收录' : 'Submit Git Repository') +
      '</h3>' +
      '<form id="gitSubmitForm">' +
      '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="gitUrlIn">' +
      esc(isZh ? 'HTTPS 仓库或归档链接 *' : 'HTTPS Repository URL *') +
      '</label><div class="row-gap"><input type="url" id="gitUrlIn" class="input" style="flex:1;" value="' +
      esc(state.gitUrl) +
      '" placeholder="https://github.com/owner/repo" />' +
      '<button type="button" class="btn btn-sm" id="btnGitLookup">' +
      esc(t('gitLookupBtn')) +
      '</button></div>' +
      '<div id="gitPreviewBox">' +
      renderGitPreviewHtml() +
      '</div></div>' +
      '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="gitReasonIn">' +
      esc(isZh ? '一句话推荐理由 *' : 'Why recommend it? *') +
      '</label><textarea id="gitReasonIn" class="textarea" placeholder="' +
      esc(isZh ? '它帮你解决了什么问题？' : 'What workflow does it unlock?') +
      '">' +
      esc(state.gitReason) +
      '</textarea></div>' +
      '<div class="field-group" style="margin-bottom:14px;"><label class="field-label" for="gitContactIn">' +
      esc(isZh ? '联系方式（选填）' : 'Contact (optional)') +
      '</label><input type="text" id="gitContactIn" class="input" value="' +
      esc(state.gitContact) +
      '" placeholder="GitHub ID / Email" /></div>' +
      '<button type="submit" class="btn btn-primary"' +
      (state.gitSubmitting ? ' disabled' : '') +
      '>' +
      esc(state.gitSubmitting ? (isZh ? '提交中…' : 'Submitting…') : isZh ? '提交给管理员审核' : 'Submit for Admin Review') +
      '</button></form>' +
      renderMySubmissionsSection(isZh) +
      '</section>' +
      '<section class="studio-surface">' +
      '<h3 class="block-head">' +
      esc(isZh ? '零 Git .zip 多版本发布与托管' : 'Zero-Git .zip Upload & Version Management') +
      '</h3>' +
      '<div class="dropzone" id="zipDropzone" style="margin-bottom:12px;">' +
      '<span style="font-size:13px;font-weight:500;">' +
      esc(isZh ? '拖拽或选择本地 .zip / .tar.gz 插件包' : 'Drop or choose a .zip / .tar.gz archive') +
      '</span><div class="row-gap">' +
      '<label class="btn btn-sm btn-primary" style="cursor:pointer;">' +
      ICONS.upload +
      '<span>' +
      esc(t('zipChoosePrimary')) +
      '</span><input type="file" id="creatorZipFile" accept=".zip,.tar.gz,.tgz,.tar" style="display:none;" /></label>' +
      '<button type="button" class="btn-ghost" id="btnSampleZip">' +
      esc(t('zipSampleBtn')) +
      '</button></div></div>' +
      auditHtml +
      (hasBlobs
        ? '<form id="creatorUploadForm" style="margin-bottom:16px;">' +
          '<div class="form-grid-2" style="margin-bottom:10px;">' +
          '<div class="field-group"><label class="field-label" for="crPkgIn">packageId *</label><input id="crPkgIn" class="input" value="' +
          esc(cd.packageId || '') +
          '" placeholder="my-skills-pack" /></div>' +
          '<div class="field-group"><label class="field-label" for="crVerIn">' +
          esc(isZh ? '版本号 *' : 'Version *') +
          '</label><input id="crVerIn" class="input" value="' +
          esc(cd.version || '1.0.0') +
          '" /></div></div>' +
          '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="crDescIn">' +
          esc(isZh ? '一句话说明' : 'Summary') +
          '</label><input id="crDescIn" class="input" value="' +
          esc(cd.description || '') +
          '" /></div>' +
          '<div class="field-group" style="margin-bottom:12px;"><label class="field-label" for="crLogIn">Changelog</label><input id="crLogIn" class="input" value="' +
          esc(cd.changelog || '') +
          '" /></div>' +
          '<button type="submit" class="btn btn-primary"' +
          (canUploadRealFile ? '' : ' disabled') +
          '>' +
          esc(state.creatorUploading ? (isZh ? '上传发布中…' : 'Uploading…') : isZh ? '上传并发布新版本' : 'Upload & Publish') +
          '</button></form>'
        : '') +
      '<h4 class="block-head">' +
      esc(isZh ? '我托管的压缩包' : 'My Hosted Archives') +
      ' (' +
      myPkgs.length +
      ')</h4>' +
      myListHtml +
      '</section></div>'
    )
  }

  function renderShareView() {
    var isZh = state.locale !== 'en'
    var segHtml =
      '<div class="panel-header">' +
      '<div class="seg-nav share-subnav" role="tablist" aria-label="Share modes">' +
      [
        ['custom-markets', t('shareTabPack')],
        ['custom-plugin', t('shareTabZipBuilder')],
        ['author-publish', t('shareTabAuthor')]
      ]
        .map(function (p) {
          var act = state.nav === p[0]
          return (
            '<button type="button" class="seg-nav-btn' +
            (act ? ' is-active' : '') +
            '" data-shnav="' +
            p[0] +
            '" role="tab" aria-selected="' +
            (act ? 'true' : 'false') +
            '">' +
            esc(p[1]) +
            '</button>'
          )
        })
        .join('') +
      '</div>' +
      '<p class="panel-subtitle">' +
      esc(t('shareSub')) +
      '</p></div>'

    var bodyHtml = ''
    if (state.nav === 'custom-plugin') {
      bodyHtml = renderCustomPluginBuilderHtml(isZh)
    } else if (state.nav === 'author-publish') {
      bodyHtml = renderAuthorPublishHtml(isZh)
    } else {
      var packTitle = state.sharedPackTitle || (isZh ? '团队自定义插件市场' : 'Custom Team Marketplace')
      bodyHtml =
        (!state.user
          ? '<div class="notice-box" style="margin-bottom:12px;"><span>' +
            esc(
              isZh
                ? '本地组合排序与导出 marketplace.json 无需登录；如需发布云端 ?collection= 链接请先登录。'
                : 'Reorder and export marketplace.json offline; sign in to publish cloud ?collection= links.'
            ) +
            '</span><button type="button" class="btn btn-sm btn-primary" id="btnShareInlineLogin">' +
            esc(t('signInBtn')) +
            '</button></div>'
          : '') +
        '<div class="studio-split">' +
        '<section class="studio-surface">' +
        '<h3 class="block-head">' +
        esc(isZh ? '1. 命名并挑选插件或市场源' : '1. Title & Select Plugins / Marketplaces') +
        '</h3>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label" for="sharePackTitleInput">' +
        esc(isZh ? '自定义市场名称' : 'Market Name') +
        '</label><input type="text" id="sharePackTitleInput" class="input" value="' +
        esc(packTitle) +
        '" /></div>' +
        '<div class="field-group"><label class="field-label" for="sharePackOwnerInput">' +
        esc(isZh ? '维护者 / Owner' : 'Owner') +
        '</label><input type="text" id="sharePackOwnerInput" class="input" value="' +
        esc(state.sharedPackOwner) +
        '" /></div></div>' +
        '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="sharePackDescInput">' +
        esc(isZh ? '市场简介（选填）' : 'Description (optional)') +
        '</label><input type="text" id="sharePackDescInput" class="input" value="' +
        esc(state.sharedPackDesc) +
        '" placeholder="' +
        esc(isZh ? '例如：前端新人第一周推荐安装' : 'e.g. Starter pack for frontend engineers') +
        '" /></div>' +
        '<div class="row-gap" style="margin-bottom:10px;">' +
        '<input type="search" id="sharePackSearch" class="input" style="flex:1;height:30px;" value="' +
        esc(state.sharePackQuery) +
        '" placeholder="' +
        esc(t('shareSearchPh')) +
        '" />' +
        '<label style="font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;">' +
        '<input type="checkbox" id="shareOnlySelected"' +
        (state.shareOnlySelected ? ' checked' : '') +
        ' /><span>' +
        esc(t('shareOnlySelected')) +
        '</span></label></div>' +
        '<div class="drows" id="sharePackChecklist" style="max-height:360px;overflow-y:auto;">' +
        renderSharePackChecklistHtml() +
        '</div></section>' +
        '<section class="studio-surface" id="sharePackPreviewArea">' +
        renderSharePackPreviewHtml() +
        '</section></div>' +
        (state.user ? renderMySharedPacksSection(isZh) : '')
    }

    return segHtml + bodyHtml
  }

  /* Tier 3: Team Governance 4.0 (Schema v2.0.0) */
  function renderPolicyCatalogListHtml(draft) {
    var isZh = state.locale !== 'en'
    var q = state.policySearch
    var matched = filterEntries({ query: q })
    var reqSet = {}
    var recSet = {}
    draft.required.forEach(function (r) {
      reqSet[r.sourceId + '/' + r.pluginId] = true
    })
    draft.recommended.forEach(function (r) {
      recSet[r.sourceId + '/' + r.pluginId] = true
    })

    if (matched.length === 0) {
      return '<div class="empty-state" style="padding:20px 10px;">' + esc(t('emptyMarket')) + '</div>'
    }

    return matched
      .map(function (e) {
        var ref = resolvePluginSourceRef(e)
        var isR = !!reqSet[ref.key]
        var isC = !!recSet[ref.key]
        return (
          '<div class="drow-group" style="padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div style="min-width:0;flex:1;"><div class="drow-name" title="' +
          esc(ref.key) +
          '">' +
          esc(e.name) +
          '</div><div class="drow-summary">' +
          esc(ref.key + ' · ' + riskMeta(entryRiskTier(e), state.locale).label) +
          '</div></div><div class="row-gap">' +
          '<button type="button" class="btn btn-sm' +
          (isR ? ' btn-soft-active' : '') +
          '" data-pol-assign="required" data-id="' +
          esc(e.id) +
          '" aria-pressed="' +
          (isR ? 'true' : 'false') +
          '">' +
          esc(isZh ? '必装' : 'Req') +
          '</button>' +
          '<button type="button" class="btn btn-sm' +
          (isC ? ' btn-soft-active-ok' : '') +
          '" data-pol-assign="recommended" data-id="' +
          esc(e.id) +
          '" aria-pressed="' +
          (isC ? 'true' : 'false') +
          '">' +
          esc(isZh ? '推荐' : 'Rec') +
          '</button></div></div>'
        )
      })
      .join('')
  }

  function renderPolicyReceiverView(isZh) {
    if (state.policyDeepLoading) {
      return (
        '<div class="studio-narrow"><section class="studio-surface"><div class="empty-state">' + esc(isZh ? '正在加载团队策略…' : 'Loading team policy…') + '</div></section></div>'
      )
    }
    var rec = state.policyDeepRecord
    if (!rec || !rec.policyDocument) {
      return (
        '<div class="studio-narrow"><section class="studio-surface login-gate">' +
        '<h2 class="login-gate-title">' +
        esc(isZh ? '未找到该团队策略或尚未发布' : 'Team policy not found or unpublished') +
        '</h2><p class="detail-prose">' +
        esc(isZh ? '请确认订阅链接是否完整，或联系团队管理员重新发布。' : 'Check the ?policy= link or ask your team admin to publish it.') +
        '</p><div><button type="button" class="btn btn-primary" id="btnPolReceiverBack">' +
        esc(isZh ? '返回市场发现' : 'Back to Discover') +
        '</button></div></section></div>'
      )
    }
    var doc = rec.policyDocument
    var val = validatePolicyDocument(doc, rec.draft || null, state.locale)
    if (!val.ok) {
      return (
        '<div class="studio-narrow"><section class="studio-surface login-gate">' +
        '<h2 class="login-gate-title">' +
        esc(isZh ? '该团队策略未通过安全与 Schema 校验' : 'Team policy failed validation') +
        '</h2><div class="notice-box is-danger"><div><ul style="margin:0;padding-left:18px;">' +
        val.errors
          .map(function (er) {
            return '<li>' + esc(er) + '</li>'
          })
          .join('') +
        '</ul></div></div><div><button type="button" class="btn btn-primary" id="btnPolReceiverBack">' +
        esc(isZh ? '返回市场发现' : 'Back to Discover') +
        '</button></div></section></div>'
      )
    }

    var rawHosted = rec.policyLinkUrl && !/[?&]policy=/i.test(rec.policyLinkUrl) ? rec.policyLinkUrl : ''
    var deepLinkUrl = rawHosted || 'https://YOUR-HOST.example.com/dsh/managed-policy.json'
    var deepLink = buildPolicyDeepLink(deepLinkUrl, rec.pubkey || '', doc.orgName)
    var mdm = buildMdmCommands(doc, rawHosted)
    var reqs = (doc.extensions && doc.extensions.required) || []
    var recs = (doc.extensions && doc.extensions.recommended) || []
    var blks = (doc.extensions && doc.extensions.blocked) || []

    var rulesRowsHtml =
      reqs
        .map(function (r) {
          return (
            '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;">' +
            '<span class="drow-name">' +
            esc(r.sourceId + '/' + r.pluginId) +
            '</span><span class="tag tone-info">' +
            esc(isZh ? '必装锁定' : 'Required') +
            '</span></div>'
          )
        })
        .join('') +
      recs
        .map(function (r) {
          return (
            '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;">' +
            '<span class="drow-name">' +
            esc(r.sourceId + '/' + r.pluginId) +
            '</span><span class="tag tone-success">' +
            esc(isZh ? '团队推荐' : 'Recommended') +
            '</span></div>'
          )
        })
        .join('') +
      blks
        .map(function (b) {
          return (
            '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<div style="min-width:0;"><span class="drow-name">' +
            esc(b.pattern) +
            '</span>' +
            (b.reason ? ' <span class="drow-summary">— ' + esc(b.reason) + '</span>' : '') +
            '</div><span class="tag tone-danger">' +
            esc(isZh ? '已拦截' : 'Blocked') +
            '</span></div>'
          )
        })
        .join('')

    return (
      '<div class="studio-narrow">' +
      '<section class="studio-surface">' +
      '<div class="row-between" style="margin-bottom:12px;">' +
      '<div><div class="row-gap"><h2 class="login-gate-title" style="margin:0;">' +
      esc(doc.orgName || rec.orgName || 'Team Policy') +
      '</h2><span class="tag tone-success">' +
      esc(isZh ? '已发布基线' : 'Published') +
      '</span><span class="tag">' +
      esc(doc.channel || 'stable') +
      '</span><span class="tag">v' +
      esc(doc.schemaVersion || '2.0.0') +
      '</span></div>' +
      '<p class="panel-subtitle" style="margin-top:4px;">orgId: <code>' +
      esc(doc.orgId) +
      '</code> · rev ' +
      esc(doc.revision) +
      (rec.ownerName ? ' · ' + esc(rec.ownerName) : '') +
      '</p></div>' +
      '<button type="button" class="btn btn-sm" id="btnPolReceiverBack">' +
      esc(isZh ? '返回市场发现' : 'Back to Discover') +
      '</button></div>' +
      '<dl class="kv-grid" style="margin-bottom:14px;">' +
      '<div><dt>' +
      esc(isZh ? '必装锁定' : 'Required') +
      '</dt><dd>' +
      reqs.length +
      '</dd></div>' +
      '<div><dt>' +
      esc(isZh ? '团队推荐' : 'Recommended') +
      '</dt><dd>' +
      recs.length +
      '</dd></div>' +
      '<div><dt>' +
      esc(isZh ? '禁止名单' : 'Blocked') +
      '</dt><dd>' +
      blks.length +
      '</dd></div>' +
      '<div><dt>' +
      esc(isZh ? '同步周期' : 'Sync') +
      '</dt><dd>' +
      esc((doc.syncIntervalMinutes || 60) + ' min') +
      '</dd></div></dl>' +
      (rulesRowsHtml ? '<div class="drows" style="margin-bottom:14px;">' + rulesRowsHtml + '</div>' : '') +
      '<div class="row-gap" style="margin-bottom:14px;">' +
      '<button type="button" class="btn btn-primary" id="btnRecDownload">' +
      ICONS.download +
      '<span>' +
      esc(isZh ? '下载 managed-policy.json' : 'Download managed-policy.json') +
      '</span></button>' +
      '<button type="button" class="btn" id="btnRecCopyLink"' +
      (!mdm.valid || mdm.usingPlaceholder ? ' disabled' : '') +
      '>' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制 dsh:// 订阅链接' : 'Copy dsh:// Link') +
      '</span></button>' +
      (isEmbedDsh ? '<button type="button" class="btn" id="btnRecApplyHost">' + esc(isZh ? '一键应用到本机 DSH' : 'Apply to DSH Host') + '</button>' : '') +
      '</div>' +
      '<h3 class="block-head">' +
      esc(isZh ? 'MDM 系统级部署脚本' : 'MDM Deployment Script') +
      '</h3>' +
      '<div class="risk-seg" style="margin-bottom:8px;">' +
      [
        ['macos', 'macOS'],
        ['windows', 'Windows'],
        ['linux', 'Linux'],
        ['workspace', 'Workspace']
      ]
        .map(function (os) {
          return '<button type="button" class="risk-seg-btn' + (state.mdmOs === os[0] ? ' is-active' : '') + '" data-os="' + os[0] + '">' + esc(os[1]) + '</button>'
        })
        .join('') +
      '</div>' +
      '<pre class="mono-block" style="margin-bottom:10px;">' +
      esc(mdm[state.mdmOs]) +
      '</pre>' +
      '<button type="button" class="btn btn-sm" id="btnRecCopyMdm"' +
      (mdm.valid ? '' : ' disabled') +
      '>' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制 MDM 脚本' : 'Copy MDM Script') +
      '</span></button></section></div>'
    )
  }

  function renderPolicyGroupsTab(draft, isZh) {
    var loadoutCount = computeLoadoutMetrics(state.loadoutIds).count
    var activeGroup =
      (draft.groups || []).find(function (g) {
        return g.id === draft.activeGroupId
      }) ||
      (draft.groups && draft.groups[0]) ||
      null

    var templatesHtml =
      '<div class="row-between" style="margin-bottom:10px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '策略模板与组织基线 (Schema v2.0.0)' : 'Templates & Organization Baseline (Schema v2.0.0)') +
      '</h3>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm' +
      (state.activeTemplateId === 'blank' ? ' btn-soft-active' : '') +
      '" data-tpl="blank">' +
      esc(isZh ? '空白策略' : 'Blank') +
      '</button>' +
      '<button type="button" class="btn btn-sm" id="btnPolImportLoadout">' +
      esc(isZh ? '导入我的方案' : 'Import My Pack') +
      ' (' +
      loadoutCount +
      ')</button></div></div>' +
      '<div class="template-grid">' +
      POLICY_TEMPLATES.map(function (tpl) {
        return (
          '<button type="button" class="tpl-card' +
          (state.activeTemplateId === tpl.id ? ' is-active' : '') +
          '" data-tpl="' +
          esc(tpl.id) +
          '">' +
          '<strong style="font-size:13px;">' +
          esc(pickText(tpl.title, state.locale, '')) +
          '</strong><span style="font-size:12px;color:var(--text-secondary);">' +
          esc(pickText(tpl.desc, state.locale, '')) +
          '</span></button>'
        )
      }).join('') +
      '</div>'

    var orgFieldsHtml =
      '<div class="form-grid-3" style="margin-bottom:10px;">' +
      '<div class="field-group"><label class="field-label" for="polOrgName">' +
      esc(isZh ? '组织名称 *' : 'Org Name *') +
      '</label><input type="text" id="polOrgName" class="input" value="' +
      esc(draft.orgName) +
      '" /></div>' +
      '<div class="field-group"><label class="field-label" for="polOrgId">orgId *</label><input type="text" id="polOrgId" class="input" value="' +
      esc(draft.orgId) +
      '" /></div>' +
      '<div class="field-group"><label class="field-label" for="polRev">revision *</label><input type="text" id="polRev" class="input" value="' +
      esc(draft.revision) +
      '" /></div></div>' +
      '<div class="form-grid-3" style="margin-bottom:14px;">' +
      '<div class="field-group"><label class="field-label" for="polChannel">' +
      esc(isZh ? '发布通道 (Channel)' : 'Release Channel') +
      '</label>' +
      renderSelectWrap(
        '<select id="polChannel" class="select"><option value="stable"' +
          (draft.channel === 'stable' ? ' selected' : '') +
          '>stable</option><option value="canary"' +
          (draft.channel === 'canary' ? ' selected' : '') +
          '>canary</option></select>',
        true
      ) +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="polSync">' +
      esc(isZh ? '同步周期 (5–1440 分钟)' : 'Sync Interval (5–1440 min)') +
      '</label><input type="number" min="5" max="1440" id="polSync" class="input" value="' +
      esc(draft.syncIntervalMinutes) +
      '" /></div>' +
      '<div class="field-group"><label class="field-label">' +
      esc(isZh ? '生效模式' : 'Scope Mode') +
      '</label>' +
      '<div class="risk-seg" style="width:100%;"><button type="button" class="risk-seg-btn' +
      (draft.policyScope === 'org-wide' ? ' is-active' : '') +
      '" data-pscope="org-wide">' +
      esc(isZh ? '全组织统一' : 'Org-wide') +
      '</button><button type="button" class="risk-seg-btn' +
      (draft.policyScope === 'group-based' ? ' is-active' : '') +
      '" data-pscope="group-based">' +
      esc(isZh ? '按分组覆盖' : 'Group-based') +
      '</button></div></div></div>'

    var groupsHtml = ''
    if (draft.policyScope === 'group-based') {
      var rankRows = (draft.groups || [])
        .map(function (grp, idx) {
          var isAct = activeGroup && activeGroup.id === grp.id
          var isFall = !!grp.isFallback
          return (
            '<div class="group-rank-row' +
            (isAct ? ' is-active' : '') +
            '" data-sel-grp="' +
            esc(grp.id) +
            '" draggable="' +
            (isFall ? 'false' : 'true') +
            '" data-grp-idx="' +
            idx +
            '">' +
            '<span class="group-priority-badge">' +
            (isFall ? '∞' : idx + 1) +
            '</span>' +
            '<div style="min-width:0;flex:1;"><div class="drow-name">' +
            esc(grp.name) +
            '</div><div class="drow-summary">' +
            esc((grp.channel || 'stable') + (isFall ? (isZh ? ' · 兜底匹配 *' : ' · fallback *') : '')) +
            '</div></div>' +
            (!isFall
              ? '<div class="row-gap">' +
                '<button type="button" class="cm-order-btn" data-grp-up="' +
                idx +
                '"' +
                (idx === 0 ? ' disabled' : '') +
                ' title="Move up">↑</button>' +
                '<button type="button" class="cm-order-btn" data-grp-down="' +
                idx +
                '"' +
                (idx >= draft.groups.length - 2 ? ' disabled' : '') +
                ' title="Move down">↓</button>' +
                '<button type="button" class="cm-order-btn" data-grp-del="' +
                idx +
                '" title="Remove">×</button></div>'
              : '') +
            '</div>'
          )
        })
        .join('')

      var grpEditor = activeGroup
        ? '<section class="studio-surface">' +
          '<div class="row-between" style="margin-bottom:10px;"><h4 class="block-head" style="margin:0;">' +
          esc((isZh ? '编辑分组策略：' : 'Edit Group: ') + activeGroup.name) +
          '</h4><span class="tag">' +
          esc(activeGroup.channel || 'stable') +
          '</span></div>' +
          '<div class="form-grid-2" style="margin-bottom:10px;">' +
          '<div class="field-group"><label class="field-label">' +
          esc(isZh ? '分组名称' : 'Group Name') +
          '</label><input id="grpEditName" class="input" value="' +
          esc(activeGroup.name) +
          '"' +
          (activeGroup.isFallback ? ' readonly' : '') +
          ' /></div>' +
          '<div class="field-group"><label class="field-label">' +
          esc(isZh ? '分组通道' : 'Group Channel') +
          '</label>' +
          renderSelectWrap(
            '<select id="grpEditChannel" class="select"><option value="stable"' +
              (activeGroup.channel !== 'canary' ? ' selected' : '') +
              '>stable</option><option value="canary"' +
              (activeGroup.channel === 'canary' ? ' selected' : '') +
              '>canary</option></select>',
            true
          ) +
          '</div></div>' +
          '<div class="drows" style="margin-bottom:10px;">' +
          [
            ['allowUserSources', isZh ? '允许该分组自添外部源 (allowUserSources)' : 'Allow personal user sources'],
            ['allowExternalHooks', isZh ? '允许外部 Hooks (高风险)' : 'Allow external hooks (High Risk)'],
            ['allowExternalStdioMcp', isZh ? '允许外部 stdio MCP (高风险)' : 'Allow external stdio MCP (High Risk)'],
            ['strictPluginOnlyCustomization', isZh ? '仅允许通过插件定制 (strictPluginOnlyCustomization)' : 'Strict plugin-only customization']
          ]
            .map(function (pair) {
              return (
                '<label class="drow-group" style="padding:8px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;">' +
                '<input type="checkbox" class="grp-bool-chk" data-gfield="' +
                pair[0] +
                '"' +
                (activeGroup[pair[0]] ? ' checked' : '') +
                ' /><span style="font-size:12.5px;">' +
                esc(pair[1]) +
                '</span></label>'
              )
            })
            .join('') +
          '</div>' +
          '<div class="field-group"><label class="field-label">' +
          esc(isZh ? '分组必装插件 ID（逗号分隔）' : 'Group Required Plugin IDs (comma-separated)') +
          '</label><input id="grpEditReq" class="input" value="' +
          esc((activeGroup.requiredIds || []).join(', ')) +
          '" placeholder="toolkit, engineering" /></div>' +
          '</section>'
        : ''

      groupsHtml =
        '<div class="gov-groups-grid" style="margin-top:12px;">' +
        '<section class="studio-surface">' +
        '<h4 class="block-head">' +
        esc(isZh ? '分组优先级排序（拖拽或 ↑↓ 调整）' : 'Group Priority Ranking (Drag or ↑↓)') +
        '</h4>' +
        '<div class="group-rank-list" style="margin-bottom:10px;">' +
        rankRows +
        '</div>' +
        '<div class="row-gap"><input id="polNewGrpIn" class="input" style="flex:1;" value="' +
        esc(state.policyNewGroupName) +
        '" placeholder="' +
        esc(isZh ? '新建分组名，如 Security' : 'New group e.g. Security') +
        '" /><button type="button" class="btn btn-sm" id="btnPolAddGroup">' +
        esc(isZh ? '+ 添加分组' : '+ Add Group') +
        '</button></div></section>' +
        grpEditor +
        '</div>'
    }

    return '<section class="studio-surface">' + templatesHtml + orgFieldsHtml + '</section>' + groupsHtml
  }

  function renderPolicyGuardrailsTab(draft, isZh) {
    var gov = draft.governance || {}
    var matchedCount = filterEntries({ query: state.policySearch }).length

    var sourcesHtml =
      '<div class="row-between" style="margin-bottom:8px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '托管扩展来源 (managedSources + autoUpdate)' : 'Managed Sources (autoUpdate / pinCommit / sha256)') +
      ' (' +
      draft.managedSources.length +
      ')</h3>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm" id="btnPolAddGit">' +
      esc(isZh ? '+ Git 源' : '+ Git Source') +
      '</button>' +
      '<button type="button" class="btn btn-sm" id="btnPolAddZip">' +
      esc(isZh ? '+ .zip 源' : '+ .zip Source') +
      '</button></div></div>' +
      '<div class="drows" style="margin-bottom:14px;">' +
      draft.managedSources
        .map(function (s, idx) {
          var isArchive = s.kind === 'archive'
          var auVal = s.autoUpdate === true ? 'true' : s.autoUpdate === false ? 'false' : 'unset'
          return (
            '<div class="drow-group" style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;">' +
            '<div class="row-between"><strong class="drow-name">' +
            esc((s.label || s.id || 'Source') + ' · ' + s.kind) +
            '</strong><div class="row-gap">' +
            '<label style="font-size:12px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" class="pol-src-locked" data-sidx="' +
            idx +
            '"' +
            (s.locked !== false ? ' checked' : '') +
            ' /> ' +
            esc(isZh ? '锁定' : 'Locked') +
            '</label>' +
            '<select class="sort-select pol-src-autoupdate" data-sidx="' +
            idx +
            '" style="height:24px;font-size:11.5px;">' +
            '<option value="unset"' +
            (auVal === 'unset' ? ' selected' : '') +
            '>autoUpdate: unset</option>' +
            '<option value="true"' +
            (auVal === 'true' ? ' selected' : '') +
            '>autoUpdate: true</option>' +
            '<option value="false"' +
            (auVal === 'false' ? ' selected' : '') +
            '>autoUpdate: false</option></select>' +
            '<button type="button" class="btn btn-sm" data-del-src="' +
            idx +
            '">' +
            esc(isZh ? '移除' : 'Remove') +
            '</button></div></div>' +
            '<div class="pol-src-grid">' +
            '<div class="field-group"><label class="field-label-xs">sourceId</label><input class="input pol-src-in" data-sidx="' +
            idx +
            '" data-field="id" data-prev-id="' +
            esc(s.id) +
            '" value="' +
            esc(s.id) +
            '" /></div>' +
            '<div class="field-group"><label class="field-label-xs">URL</label><input class="input pol-src-in" data-sidx="' +
            idx +
            '" data-field="url" value="' +
            esc(s.url) +
            '" /></div>' +
            '<div class="field-group"><label class="field-label-xs">' +
            esc(isArchive ? 'SHA-256' : 'pinCommit / branch') +
            '</label>' +
            (isArchive
              ? '<input class="input pol-src-in" data-sidx="' + idx + '" data-field="sha256" value="' + esc(s.sha256 || '') + '" placeholder="64-hex sha256" />'
              : '<input class="input pol-src-in" data-sidx="' + idx + '" data-field="pinCommit" value="' + esc(s.pinCommit || '') + '" placeholder="commit sha (optional)" />') +
            '</div></div></div>'
          )
        })
        .join('') +
      '</div>'

    var renderMatcherList = function (list, targetKey) {
      if (!list || list.length === 0) {
        return '<div class="empty-state" style="padding:10px;">' + esc(isZh ? '暂无匹配器规则' : 'No matchers configured') + '</div>'
      }
      return list
        .map(function (m, idx) {
          var valStr = m.repo || m.url || m.path || m.hostPattern || m.pathPattern || 'skills-dir'
          return (
            '<div class="matcher-row">' +
            '<span class="tag">' +
            esc(m.source) +
            '</span>' +
            '<input class="input" readonly value="' +
            esc(valStr) +
            '" />' +
            '<button type="button" class="btn btn-sm" data-del-matcher="' +
            esc(targetKey) +
            ':' +
            idx +
            '">×</button></div>'
          )
        })
        .join('')
    }

    var strictCustArr = Array.isArray(gov.strictPluginOnlyCustomization) ? gov.strictPluginOnlyCustomization : []
    var strictCustAll = gov.strictPluginOnlyCustomization === true

    var matchersHtml =
      '<div class="matcher-editor" style="margin-bottom:14px;">' +
      '<div class="row-between"><h4 class="block-head" style="margin:0;">strictKnownMarketplaces & blockedMarketplaces</h4>' +
      '<label style="font-size:12px;display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="polUseStrictKnown"' +
      (gov.useStrictKnown ? ' checked' : '') +
      ' /><span>' +
      esc(isZh ? '启用严格白名单 (strictKnownMarketplaces)' : 'Enable strictKnownMarketplaces') +
      '</span></label></div>' +
      '<div class="field-group"><span class="field-label-xs">strictKnownMarketplaces (' +
      (gov.strictKnownMarketplaces || []).length +
      ')</span>' +
      renderMatcherList(gov.strictKnownMarketplaces || [], 'strictKnownMarketplaces') +
      '</div>' +
      '<div class="field-group"><span class="field-label-xs">blockedMarketplaces (' +
      (gov.blockedMarketplaces || []).length +
      ')</span>' +
      renderMatcherList(gov.blockedMarketplaces || [], 'blockedMarketplaces') +
      '</div>' +
      '<div class="row-gap">' +
      renderSelectWrap(
        '<select id="polMatcherTarget" class="select">' +
          '<option value="strictKnownMarketplaces"' +
          (state.policyNewMatcherTarget === 'strictKnownMarketplaces' ? ' selected' : '') +
          '>strictKnownMarketplaces</option>' +
          '<option value="blockedMarketplaces"' +
          (state.policyNewMatcherTarget === 'blockedMarketplaces' ? ' selected' : '') +
          '>blockedMarketplaces</option></select>'
      ) +
      renderSelectWrap(
        '<select id="polMatcherKind" class="select">' +
          ['github', 'git', 'url', 'archive', 'hostPattern', 'pathPattern', 'file', 'directory', 'skills-dir']
            .map(function (mk) {
              return '<option value="' + mk + '"' + (state.policyNewMatcherKind === mk ? ' selected' : '') + '>' + mk + '</option>'
            })
            .join('') +
          '</select>'
      ) +
      '<input id="polMatcherVal" class="input" style="flex:1;" value="' +
      esc(state.policyNewMatcherVal) +
      '" placeholder="owner/* | https://... | ^git\\.internal$" />' +
      '<button type="button" class="btn btn-sm" id="btnPolAddMatcher">' +
      esc(isZh ? '+ 添加规则' : '+ Add Matcher') +
      '</button></div></div>'

    var v2GuardrailsHtml =
      '<div class="drows" style="margin-bottom:12px;">' +
      [
        ['allowUserSources', isZh ? '允许用户自添外部源 (allowUserSources)' : 'Allow personal user sources (allowUserSources)'],
        ['allowExternalHooks', isZh ? '允许外部执行钩子脚本 (allowExternalHooks · 高风险)' : 'Allow external hook scripts (allowExternalHooks · High Risk)'],
        ['allowExternalStdioMcp', isZh ? '允许外部 stdio MCP (allowExternalStdioMcp · 高风险)' : 'Allow external stdio MCP (allowExternalStdioMcp · High Risk)'],
        ['allowHttpArchives', isZh ? '允许内网 HTTP 压缩包 (allowHttpArchives)' : 'Allow HTTP .zip archives (allowHttpArchives)'],
        ['forceRemoteRefresh', isZh ? '强制远端刷新与过期阻断 (forceRemoteRefresh)' : 'Fail-closed on expired remote cache (forceRemoteRefresh)']
      ]
        .map(function (g) {
          return (
            '<label class="drow-group" style="padding:8px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;">' +
            '<input type="checkbox" class="pol-gov-chk" data-gkey="' +
            g[0] +
            '"' +
            (gov[g[0]] ? ' checked' : '') +
            ' /><span style="font-size:12.5px;">' +
            esc(g[1]) +
            '</span></label>'
          )
        })
        .join('') +
      '</div>' +
      '<div class="form-grid-2" style="margin-bottom:12px;">' +
      '<div class="field-group"><label class="field-label" for="polBehaviorSel">managedSourcesBehavior</label>' +
      renderSelectWrap(
        '<select id="polBehaviorSel" class="select"><option value="merge"' +
          (gov.managedSourcesBehavior !== 'first-wins' ? ' selected' : '') +
          '>merge</option><option value="first-wins"' +
          (gov.managedSourcesBehavior === 'first-wins' ? ' selected' : '') +
          '>first-wins</option></select>',
        true
      ) +
      '</div>' +
      '<div class="field-group"><label class="field-label" for="polCacheAge">cacheMaxAgeHours (1–720)</label><input type="number" min="1" max="720" id="polCacheAge" class="input" value="' +
      esc(gov.cacheMaxAgeHours || 24) +
      '" /></div></div>' +
      '<div class="field-group" style="margin-bottom:12px;"><label class="field-label">strictPluginOnlyCustomization</label>' +
      '<div class="row-gap">' +
      '<label style="font-size:12px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="polStrictCustAll"' +
      (strictCustAll ? ' checked' : '') +
      ' /><span>' +
      esc(isZh ? '全部表面 (true)' : 'All surfaces (true)') +
      '</span></label>' +
      STRICT_CUSTOMIZATION_SURFACES.map(function (sf) {
        var chked = strictCustAll || strictCustArr.indexOf(sf) !== -1
        return (
          '<label style="font-size:12px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" class="pol-strict-surf" value="' +
          sf +
          '"' +
          (chked ? ' checked' : '') +
          (strictCustAll ? ' disabled' : '') +
          ' /><span>' +
          sf +
          '</span></label>'
        )
      }).join('') +
      '</div></div>' +
      '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="polTrustMsg">trustMessage</label><input id="polTrustMsg" class="input" value="' +
      esc(gov.trustMessage || '') +
      '" placeholder="' +
      esc(isZh ? '安装非托管插件时展示的信任提示语' : 'Warning banner shown when installing non-managed plugins') +
      '" /></div>' +
      '<div class="field-group"><label class="field-label" for="polManagedInstr">managedInstructions (<= 8192 chars)</label><textarea id="polManagedInstr" class="textarea" placeholder="' +
      esc(isZh ? '注入系统提示词的企业合规指引…' : 'Enterprise system prompt instructions...') +
      '">' +
      esc(gov.managedInstructions || '') +
      '</textarea></div>'

    var reqRowsHtml =
      draft.required.length === 0
        ? '<div class="empty-state" style="padding:12px;">' + esc(isZh ? '暂无强制必装插件' : 'No required plugins') + '</div>'
        : draft.required
            .map(function (r, idx) {
              var surfKey = r.sourceId + '/' + r.pluginId
              return (
                '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                '<span class="drow-name">' +
                esc(surfKey) +
                '</span><div class="row-gap">' +
                '<label style="font-size:12px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" class="pol-req-enf" data-ridx="' +
                idx +
                '"' +
                (r.enforced !== false ? ' checked' : '') +
                ' /><span>' +
                esc(isZh ? '强制' : 'Enforced') +
                '</span></label>' +
                '<button type="button" class="btn btn-sm" data-del-req="' +
                idx +
                '">×</button></div></div>'
              )
            })
            .join('')

    var blkRowsHtml = (draft.blocked || [])
      .map(function (b, idx) {
        return (
          '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div><code class="drow-name">' +
          esc(b.pattern) +
          '</code> <span class="drow-summary">' +
          esc(b.reason || '') +
          '</span></div><button type="button" class="btn btn-sm" data-del-blk="' +
          idx +
          '">×</button></div>'
        )
      })
      .join('')

    return (
      '<section class="studio-surface" style="margin-bottom:14px;">' +
      sourcesHtml +
      '</section>' +
      '<div class="studio-split">' +
      '<section class="studio-surface">' +
      '<div class="row-between" style="margin-bottom:8px;"><h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '挑选必装 / 推荐插件' : 'Assign Required / Recommended') +
      '</h3><span class="hero-meta-txt" id="polCatalogCount">' +
      esc(t('polShowCount', { shown: matchedCount, total: entries.length })) +
      '</span></div>' +
      '<input type="search" id="polSearchIn" class="input" style="margin-bottom:10px;" value="' +
      esc(state.policySearch) +
      '" placeholder="' +
      esc(isZh ? '过滤插件名...' : 'Filter plugins...') +
      '" />' +
      '<div class="drows" id="polCatalogList" style="margin-bottom:14px;max-height:240px;overflow-y:auto;">' +
      renderPolicyCatalogListHtml(draft) +
      '</div>' +
      '<h4 class="block-head">' +
      esc(isZh ? '强制必装 (Required)' : 'Required') +
      '</h4><div class="drows" style="margin-bottom:12px;">' +
      reqRowsHtml +
      '</div>' +
      '<h4 class="block-head">' +
      esc(isZh ? '插件拦截规则 (extensions.blocked)' : 'Blocked Plugins') +
      '</h4><div class="drows" style="margin-bottom:8px;">' +
      blkRowsHtml +
      '</div><div class="row-gap">' +
      '<input id="polNewBlkPat" class="input" style="flex:1;" value="' +
      esc(state.policyNewBlockPattern) +
      '" placeholder="untrusted/*" />' +
      '<input id="polNewBlkReason" class="input" style="flex:1;" value="' +
      esc(state.policyNewBlockReason) +
      '" placeholder="' +
      esc(isZh ? '原因' : 'Reason') +
      '" />' +
      '<button type="button" class="btn btn-sm" id="btnPolAddBlk">' +
      esc(isZh ? '+ 拦截' : '+ Block') +
      '</button></div></section>' +
      '<section class="studio-surface">' +
      matchersHtml +
      v2GuardrailsHtml +
      '</section></div>'
    )
  }

  function renderSimResultCardHtml(draft, isZh) {
    var sim = simulatePolicyForMember(draft, {
      groupId: state.simGroupId,
      testUrl: state.simTestUrl,
      testPlugin: state.simTestPlugin
    })
    var simDoc = sim.doc
    var gov = simDoc.governance || {}
    return (
      '<div class="sim-result-card">' +
      '<div class="row-between"><strong>' +
      esc(isZh ? '模拟结果' : 'Effective Result') +
      '</strong><span class="tag">' +
      esc(draft.policyScope === 'group-based' && sim.winningGroup ? sim.winningGroup.name : isZh ? '全组织策略' : 'Org-wide') +
      ' · ' +
      esc(simDoc.channel) +
      '</span></div>' +
      (sim.sourceVerdict
        ? '<div class="notice-box ' +
          (sim.sourceVerdict.allowed ? '' : 'is-danger') +
          '"><span><strong>URL:</strong> <code>' +
          esc(sim.sourceVerdict.normalized) +
          '</code> → ' +
          esc(sim.sourceVerdict.allowed ? (isZh ? '允许添加' : 'ALLOWED') : (isZh ? '已拦截：' : 'BLOCKED: ') + sim.sourceVerdict.reason) +
          '</span></div>'
        : '') +
      (sim.pluginVerdict
        ? '<div class="notice-box ' +
          (sim.pluginVerdict.blocked ? 'is-danger' : '') +
          '"><span><strong>Plugin:</strong> <code>' +
          esc(sim.pluginVerdict.ref) +
          '</code> → ' +
          esc(sim.pluginVerdict.blocked ? (isZh ? '已拦截：' : 'BLOCKED: ') + sim.pluginVerdict.reason : sim.pluginVerdict.reason) +
          '</span></div>'
        : '') +
      '<div class="safety-signal-list">' +
      '<div><strong>allowUserSources:</strong> ' +
      String(gov.allowUserSources) +
      ' · <strong>managedSourcesBehavior:</strong> ' +
      esc(gov.managedSourcesBehavior || 'merge') +
      '</div>' +
      '<div><strong>allowExternalHooks:</strong> ' +
      String(gov.allowExternalHooks) +
      ' · <strong>allowExternalStdioMcp:</strong> ' +
      String(gov.allowExternalStdioMcp) +
      '</div>' +
      '<div><strong>strictPluginOnlyCustomization:</strong> ' +
      esc(JSON.stringify(gov.strictPluginOnlyCustomization || false)) +
      '</div>' +
      (gov.trustMessage ? '<div><strong>trustMessage:</strong> ' + esc(gov.trustMessage) + '</div>' : '') +
      '</div></div>'
    )
  }

  function renderPolicySimulatorTab(draft, isZh) {
    var snapshots = state.policySnapshots || []
    var currentJson = JSON.stringify(buildEnterprisePolicyDocument(draft), null, 2)
    var selSnap =
      snapshots.find(function (s) {
        return s.versionId === state.selectedDiffVersionId
      }) ||
      snapshots[0] ||
      null
    var diffLines = selSnap ? computeLineDiff(JSON.stringify(selSnap.policyDocument, null, 2), currentJson) : []

    return (
      '<div class="sim-workbench">' +
      '<section class="studio-surface">' +
      '<h3 class="block-head">' +
      esc(isZh ? '交互式生效模拟器' : 'Interactive Policy Simulator') +
      '</h3>' +
      '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="simGroupSel">' +
      esc(isZh ? '模拟成员分组' : 'Member Group') +
      '</label>' +
      renderSelectWrap(
        '<select id="simGroupSel" class="select">' +
          (draft.groups || [])
            .map(function (g) {
              return '<option value="' + esc(g.id) + '"' + (state.simGroupId === g.id ? ' selected' : '') + '>' + esc(g.name + (g.isFallback ? ' (*)' : '')) + '</option>'
            })
            .join('') +
          '</select>',
        true
      ) +
      '</div>' +
      '<div class="field-group" style="margin-bottom:10px;"><label class="field-label" for="simTestUrlIn">' +
      esc(isZh ? '测试新增来源 URL（支持 git@ 与 https:// 归一化）' : 'Test Source URL (git@ / https:// normalized)') +
      '</label><input id="simTestUrlIn" class="input" value="' +
      esc(state.simTestUrl) +
      '" /></div>' +
      '<div class="field-group" style="margin-bottom:12px;"><label class="field-label" for="simTestPluginIn">' +
      esc(isZh ? '测试插件标识 (sourceId/pluginId)' : 'Test Plugin Ref (sourceId/pluginId)') +
      '</label><input id="simTestPluginIn" class="input" value="' +
      esc(state.simTestPlugin) +
      '" /></div>' +
      '<div id="simResultMount">' +
      renderSimResultCardHtml(draft, isZh) +
      '</div></section>' +
      '<section class="studio-surface">' +
      '<div class="row-between" style="margin-bottom:10px;"><h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '不可变版本历史与 Diff' : 'Immutable Version History & Diff') +
      ' (' +
      snapshots.length +
      ')</h3>' +
      '<button type="button" class="btn btn-sm" id="btnSnapSaveLocal">' +
      esc(isZh ? '+ 记录当前快照' : '+ Snapshot Now') +
      '</button></div>' +
      (snapshots.length === 0
        ? '<div class="empty-state" style="padding:20px;">' +
          esc(isZh ? '保存草稿或点击「记录当前快照」后，可在此对比 Diff 并回滚历史版本。' : 'Save draft or take a snapshot to compare diffs and restore versions.') +
          '</div>'
        : '<div class="ver-timeline-list" style="margin-bottom:12px;">' +
          snapshots
            .map(function (snap) {
              var isSel = selSnap && selSnap.versionId === snap.versionId
              return (
                '<div class="ver-timeline-item">' +
                '<div><div class="drow-name">rev ' +
                esc(snap.revision) +
                ' <span class="tag">' +
                esc(snap.status || 'snapshot') +
                '</span></div><div class="saved-row-meta">' +
                esc(
                  String(snap.savedAt || '')
                    .slice(0, 19)
                    .replace('T', ' ')
                ) +
                (snap.author ? ' · ' + esc(snap.author) : '') +
                '</div></div>' +
                '<div class="row-gap">' +
                '<button type="button" class="btn btn-sm' +
                (isSel ? ' btn-soft-active' : '') +
                '" data-diff-snap="' +
                esc(snap.versionId) +
                '">' +
                esc(isZh ? '对比 Diff' : 'Diff') +
                '</button>' +
                '<button type="button" class="btn btn-sm" data-restore-snap="' +
                esc(snap.versionId) +
                '">' +
                esc(isZh ? '恢复此版本' : 'Restore this version') +
                '</button></div></div>'
              )
            })
            .join('') +
          '</div>' +
          (diffLines.length > 0
            ? '<div class="diff-block">' +
              diffLines
                .map(function (ln) {
                  var cls = ln.type === 'add' ? 'diff-line-add' : ln.type === 'del' ? 'diff-line-del' : 'diff-line-ctx'
                  return '<div class="diff-line ' + cls + '">' + esc(ln.text) + '</div>'
                })
                .join('') +
              '</div>'
            : '')) +
      '</section></div>'
    )
  }

  function renderPolicyDeployTab(draft, doc, val, isZh) {
    var hr = computePolicyHighRiskFlag(doc)
    var mdm = buildMdmCommands(doc, state.policyLinkUrl.trim())
    var deepLinkTarget = mdm.valid && !mdm.usingPlaceholder ? state.policyLinkUrl.trim() : 'https://YOUR-HOST.example.com/dsh/managed-policy.json'
    var deepLink = buildPolicyDeepLink(deepLinkTarget, state.policyPubkey.trim(), doc.orgName)
    var jsonStr = JSON.stringify(doc, null, 2)
    var disAttr = val.ok ? '' : ' disabled'
    var urlDisAttr = val.ok && mdm.valid ? '' : ' disabled'

    var highRiskBanner = hr.highRisk
      ? '<div class="high-risk-banner" style="margin-bottom:12px;">' +
        '<div><strong>' +
        esc(isZh ? '高风险能力告警：' : 'High-Risk Policy Alert: ') +
        '</strong>' +
        esc(hr.items.join(' · ')) +
        '</div><span class="tag tone-danger">' +
        esc(isZh ? '需客户端二次审批' : 'Approval Required') +
        '</span></div>'
      : ''

    var validatorBox =
      '<div class="gov-validator-box ' +
      (val.ok ? 'is-ok' : 'is-danger') +
      '" style="margin-bottom:12px;">' +
      '<span><strong>' +
      esc(val.ok ? t('polValidOk') : isZh ? 'Schema v2.0.0 校验未通过 (' + val.errors.length + ')' : 'Schema Validation Failed (' + val.errors.length + ')') +
      '</strong>' +
      (!val.ok && val.errors[0] ? ' — ' + esc(val.errors[0]) : '') +
      '</span>' +
      '<div class="row-gap">' +
      (state.user
        ? '<button type="button" class="btn btn-sm" id="btnPolSaveDraft"' +
          (state.savingPolicy ? ' disabled' : '') +
          '>' +
          esc(isZh ? '保存草稿 & 快照' : 'Save Draft & Snapshot') +
          '</button>' +
          '<button type="button" class="btn btn-sm btn-primary" id="btnPolPublish"' +
          (val.ok && !state.savingPolicy ? '' : ' disabled') +
          '>' +
          esc(isZh ? '发布 ?policy= 链接' : 'Publish ?policy= Link') +
          '</button>'
        : '<button type="button" class="btn btn-sm btn-primary" id="btnPolicyInlineLogin">' + esc(isZh ? '登录后保存到云端' : 'Sign in to Save/Publish') + '</button>') +
      '</div></div>'

    var pubLinkBanner =
      state.editingPolicySlug && state.editingPolicyStatus === 'published'
        ? '<div class="notice-box" style="margin-bottom:12px;"><span>' +
          esc(isZh ? '已发布同事接收链接：' : 'Published teammate link: ') +
          '<code>' +
          esc(encodePolicySlugUrl(state.editingPolicySlug)) +
          '</code></span><button type="button" class="btn btn-sm" data-copy-txt="' +
          esc(encodePolicySlugUrl(state.editingPolicySlug)) +
          '">' +
          esc(isZh ? '复制' : 'Copy') +
          '</button></div>'
        : ''

    return (
      highRiskBanner +
      validatorBox +
      pubLinkBanner +
      '<div class="deploy-channels-grid" style="margin-bottom:14px;">' +
      '<section class="deploy-channel-card">' +
      '<h4 class="block-head" style="margin:0;">A. ' +
      esc(isZh ? '内网 HTTPS managed-policy.json' : 'Intranet HTTPS managed-policy.json') +
      '</h4>' +
      '<p class="detail-prose" style="font-size:12px;">' +
      esc(isZh ? '下载 Schema v2.0.0 策略文件并配合 Ed25519 .sig 验签托管。' : 'Download clean Schema v2.0.0 JSON and sign with Ed25519 .sig.') +
      '</p>' +
      '<pre class="mono-block" style="max-height:130px;">' +
      esc('openssl pkeyutl -sign -inkey org-ed25519.pem -rawin -in managed-policy.json -out managed-policy.json.sig') +
      '</pre>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm btn-primary" id="btnPolDownload"' +
      disAttr +
      '>' +
      ICONS.download +
      '<span>managed-policy.json</span></button>' +
      '<button type="button" class="btn btn-sm" id="btnPolCopyJson"' +
      disAttr +
      '>' +
      ICONS.copy +
      '<span>JSON</span></button></div></section>' +
      '<section class="deploy-channel-card">' +
      '<h4 class="block-head" style="margin:0;">B. ' +
      esc(isZh ? '远端 Bearer Token & ?policy= 订阅' : 'Remote Bearer Token & ?policy= Link') +
      '</h4>' +
      '<div class="field-group"><label class="field-label-xs" for="polHostedIn">managed-policy.json URL</label><input id="polHostedIn" class="input" value="' +
      esc(state.policyLinkUrl) +
      '" placeholder="https://intranet.company.com/dsh/managed-policy.json" /></div>' +
      '<div class="field-group"><label class="field-label-xs" for="polPubkeyIn">Ed25519 Pubkey</label><input id="polPubkeyIn" class="input" value="' +
      esc(state.policyPubkey) +
      '" placeholder="base64-spki" /></div>' +
      '<div class="field-group"><label class="field-label-xs" for="polBearerIn">DSH_PLUGINS_POLICY_TOKEN</label><input id="polBearerIn" type="password" class="input" value="' +
      esc(state.policyBearerToken) +
      '" placeholder="Bearer token (never embedded in JSON)" /></div>' +
      '<pre class="mono-block" id="polDeepLinkPre" style="max-height:130px;white-space:pre-wrap;word-break:break-all;overflow:auto;">' +
      esc(deepLink) +
      '</pre>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm btn-primary" id="btnPolCopyLink"' +
      urlDisAttr +
      '>' +
      ICONS.copy +
      '<span>dsh://policy</span></button>' +
      (isEmbedDsh ? '<button type="button" class="btn btn-sm" id="btnPolApplyHost"' + disAttr + '>' + esc(isZh ? '应用到本机' : 'Apply') + '</button>' : '') +
      '</div></section>' +
      '<section class="deploy-channel-card">' +
      '<h4 class="block-head" style="margin:0;">C. ' +
      esc(isZh ? 'OS / MDM · Drop-in & Seed' : 'OS / MDM · Drop-in & Seed') +
      '</h4>' +
      '<div class="risk-seg">' +
      [
        ['macos', 'macOS'],
        ['windows', 'Win'],
        ['linux', 'Linux'],
        ['dropin', 'Drop-in'],
        ['mobileconfig', '.mobileconfig']
      ]
        .map(function (os) {
          return '<button type="button" class="risk-seg-btn' + (state.mdmOs === os[0] ? ' is-active' : '') + '" data-os="' + os[0] + '">' + esc(os[1]) + '</button>'
        })
        .join('') +
      '</div>' +
      '<pre class="mono-block" id="polMdmPre" style="max-height:150px;white-space:pre-wrap;word-break:break-all;overflow:auto;">' +
      esc(mdm[state.mdmOs] || mdm.macos) +
      '</pre>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm btn-primary" id="btnPolCopyMdm"' +
      urlDisAttr +
      '>' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制脚本' : 'Copy Script') +
      '</span></button>' +
      '<button type="button" class="btn btn-sm" id="btnPolDlMobileconfig"' +
      disAttr +
      '>' +
      ICONS.download +
      '<span>.mobileconfig</span></button></div></section></div>' +
      '<section class="studio-surface"><div class="field-head"><h4 class="block-head" style="margin:0;">' +
      esc(isZh ? 'Schema v2.0.0 实时预览' : 'Live Schema v2.0.0 JSON Preview') +
      '</h4><button type="button" class="btn btn-sm" id="btnCopyAnnouncement"' +
      disAttr +
      '>' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制群发通知' : 'Copy Announcement') +
      '</span></button></div><pre class="mono-block" style="max-height:240px;">' +
      esc(jsonStr) +
      '</pre></section>'
    )
  }

  function renderPolicyView() {
    var isZh = state.locale !== 'en'
    if (state.policyDeepSlug) {
      return renderPolicyReceiverView(isZh)
    }

    var draft = ensurePolicyDraft()
    var doc = buildEnterprisePolicyDocument(draft)
    var val = validatePolicyDocument(doc, draft, state.locale)
    var uid = state.user && state.user.id
    var mine = (state.teamPolicies || []).filter(function (row) {
      return row && row.data && (!uid || row.data.ownerId === uid)
    })

    var headerHtml =
      '<div class="panel-header">' +
      '<div class="seg-nav gov-subnav" role="tablist" aria-label="Governance sections">' +
      [
        ['groups', t('govTabGroups')],
        ['guardrails', t('govTabGuardrails')],
        ['simulator', t('govTabSimulator')],
        ['deploy', t('govTabDeploy')]
      ]
        .map(function (tb) {
          var act = state.govTab === tb[0]
          return (
            '<button type="button" class="seg-nav-btn' +
            (act ? ' is-active' : '') +
            '" data-govtab="' +
            tb[0] +
            '" role="tab" aria-selected="' +
            (act ? 'true' : 'false') +
            '">' +
            esc(tb[1]) +
            '</button>'
          )
        })
        .join('') +
      '</div>' +
      (mine.length > 0
        ? '<div class="row-gap">' +
          renderSelectWrap(
            '<select id="polLoadSavedSel" class="sort-select" aria-label="Saved Policies">' +
              '<option value="">' +
              esc(isZh ? '加载已保存策略 (' + mine.length + ')' : 'Load Saved Policy (' + mine.length + ')') +
              '</option>' +
              mine
                .map(function (r) {
                  var d = r.data || {}
                  return (
                    '<option value="' +
                    esc(r.id) +
                    '"' +
                    (String(r.id) === String(state.editingPolicyRowId) ? ' selected' : '') +
                    '>' +
                    esc((d.orgName || d.orgId || r.id) + ' · ' + (d.status || 'draft')) +
                    '</option>'
                  )
                })
                .join('') +
              '</select>'
          ) +
          '</div>'
        : '') +
      '</div>'

    var tabBody =
      state.govTab === 'groups'
        ? renderPolicyGroupsTab(draft, isZh)
        : state.govTab === 'guardrails'
          ? renderPolicyGuardrailsTab(draft, isZh)
          : state.govTab === 'simulator'
            ? renderPolicySimulatorTab(draft, isZh)
            : renderPolicyDeployTab(draft, doc, val, isZh)

    return headerHtml + tabBody
  }

  /* Admin Console (Strictly isAdmin() === true) */
  function renderAdminEntriesTab(isZh) {
    var q = state.adminSearch.trim().toLowerCase()
    var rows = (
      state.allCatalogRows.length > 0
        ? state.allCatalogRows
        : curatedEntries.map(function (e) {
            return { id: '', data: e }
          })
    ).filter(function (row) {
      var d = (row && row.data) || {}
      if (!q) return true
      return (String(d.entryId || d.id || '') + ' ' + String(d.name || '') + ' ' + String(d.author || '') + ' ' + String(d.sourceUrl || '')).toLowerCase().indexOf(q) !== -1
    })

    return (
      '<div class="row-between" style="margin-bottom:12px;">' +
      '<input type="search" id="adminSearchIn" class="input" style="max-width:340px;height:32px;" value="' +
      esc(state.adminSearch) +
      '" placeholder="' +
      esc(isZh ? '搜索 entryId、名称、作者或来源 URL…' : 'Search entryId, name, author, or URL…') +
      '" />' +
      '<button type="button" class="btn btn-sm btn-primary" id="btnAdminNewEntry">' +
      esc(isZh ? '+ 新增插件' : '+ New Plugin') +
      '</button></div>' +
      '<div class="admin-table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>' +
      esc(isZh ? '标识 / 名称' : 'Entry / Name') +
      '</th><th>' +
      esc(isZh ? '类型 / 协议' : 'Type') +
      '</th><th>' +
      esc(isZh ? '状态' : 'Status') +
      '</th><th>' +
      esc(isZh ? '星标 / 更新' : 'Stars / Sync') +
      '</th><th>' +
      esc(isZh ? '操作' : 'Actions') +
      '</th></tr></thead><tbody id="adminEntriesTbody">' +
      renderAdminEntriesRowsHtml(rows, isZh) +
      '</tbody></table></div>'
    )
  }

  function renderAdminEntriesRowsHtml(rows, isZh) {
    if (rows.length === 0) {
      return '<tr><td colspan="5" class="admin-empty-cell"><div class="empty-state" style="padding:24px;">' + esc(t('emptyMarket')) + '</div></td></tr>'
    }
    return rows
      .map(function (row) {
        var d = row.data || {}
        var eid = d.entryId || d.id || row.id
        var enabled = d.enabled !== false
        var hasErr = d.syncStatus === 'error'
        var busy = state.adminBusyKey === 'entry:' + eid
        var stTone = !enabled ? '' : hasErr ? 'tone-warning' : 'tone-success'
        var stLabel = !enabled ? (isZh ? '已停用' : 'Disabled') : hasErr ? (isZh ? '同步异常' : 'Sync Error') : isZh ? '已启用' : 'Enabled'
        var starsTxt = formatStars(d.stars)
        return (
          '<tr>' +
          '<td data-label="' +
          esc(isZh ? '标识 / 名称' : 'Entry / Name') +
          '"><div class="admin-td-val"><div class="drow-name">' +
          esc(d.name || eid) +
          '</div><div class="saved-row-meta"><code>' +
          esc(eid) +
          '</code>' +
          (d.adminEdited ? ' · <span class="tag">adminEdited</span>' : '') +
          '</div></div></td>' +
          '<td data-label="' +
          esc(isZh ? '类型 / 协议' : 'Type') +
          '"><div class="admin-td-val">' +
          esc((d.entryType || 'plugin') + ' · ' + (d.dialect || '-')) +
          '</div></td>' +
          '<td data-label="' +
          esc(isZh ? '状态' : 'Status') +
          '"><div class="admin-td-val"><span class="tag ' +
          stTone +
          '" title="' +
          esc(d.syncError || '') +
          '">' +
          esc(stLabel) +
          '</span></div></td>' +
          '<td class="admin-cell-nowrap" data-label="' +
          esc(isZh ? '星标 / 更新' : 'Stars / Sync') +
          '"><div class="admin-td-val">' +
          esc((starsTxt ? '★ ' + starsTxt + ' · ' : '') + (d.lastSyncedAt ? String(d.lastSyncedAt).slice(0, 10) : d.updatedAt || '-')) +
          '</div></td>' +
          '<td data-col="actions" data-label="' +
          esc(isZh ? '操作' : 'Actions') +
          '"><div class="row-gap">' +
          '<button type="button" class="btn btn-sm" data-adm-edit-entry="' +
          esc(row.id || eid) +
          '">' +
          esc(isZh ? '编辑' : 'Edit') +
          '</button>' +
          '<button type="button" class="btn btn-sm" data-adm-sync-entry="' +
          esc(row.id || eid) +
          '"' +
          (busy ? ' disabled' : '') +
          '>' +
          esc(busy ? (isZh ? '同步中…' : 'Syncing…') : isZh ? '实时同步上游' : 'Sync Now') +
          '</button>' +
          '<button type="button" class="btn btn-sm" data-adm-toggle-entry="' +
          esc(row.id || eid) +
          '">' +
          esc(enabled ? (isZh ? '停用' : 'Disable') : isZh ? '启用' : 'Enable') +
          '</button>' +
          '<button type="button" class="btn btn-sm btn-danger-ghost" data-adm-del-entry="' +
          esc(row.id || eid) +
          '">' +
          esc(isZh ? '删除' : 'Delete') +
          '</button></div></td></tr>'
        )
      })
      .join('')
  }

  function renderAdminSourcesRowsHtml(rows, isZh) {
    if (rows.length === 0) {
      return (
        '<tr><td colspan="5" class="admin-empty-cell"><div class="empty-state" style="padding:24px;">' +
        esc(isZh ? '暂无上游数据源记录' : 'No upstream sources') +
        '</div></td></tr>'
      )
    }
    return rows
      .map(function (row) {
        var d = row.data || {}
        var sid = d.sourceId || d.id || row.id
        var enabled = d.enabled !== false
        var st = d.syncStatus || 'idle'
        var tone = !enabled ? '' : st === 'error' ? 'tone-danger' : st === 'ok' ? 'tone-success' : ''
        var busy = state.adminBusyKey === 'source:' + sid
        return (
          '<tr>' +
          '<td data-label="sourceId"><div class="admin-td-val"><div class="drow-name">' +
          esc(sid) +
          '</div><div class="saved-row-meta">' +
          esc(enabled ? (isZh ? '已启用' : 'Enabled') : isZh ? '已停用' : 'Disabled') +
          '</div></div></td>' +
          '<td data-label="' +
          esc(isZh ? '仓库地址 / 分支' : 'Repo / Branch') +
          '"><div class="admin-td-val"><div class="saved-row-meta" style="color:var(--text-primary);">' +
          esc(d.repoUrl || d.sourceUrl || '-') +
          '</div><div class="saved-row-meta">branch: ' +
          esc(d.branch || 'default') +
          '</div></div></td>' +
          '<td class="admin-cell-nowrap" data-label="' +
          esc(isZh ? '星标 / SHA' : 'Stars / SHA') +
          '"><div class="admin-td-val">' +
          esc((d.stars ? '★ ' + formatStars(d.stars) : '-') + (d.lastCommitSha ? ' · ' + String(d.lastCommitSha).slice(0, 7) : '')) +
          '</div></td>' +
          '<td class="admin-cell-nowrap" data-label="' +
          esc(isZh ? '同步状态' : 'Sync Status') +
          '"><div class="admin-td-val"><span class="tag ' +
          tone +
          '" title="' +
          esc(d.syncError || '') +
          '">' +
          esc(st) +
          '</span><div class="saved-row-meta">' +
          esc(d.lastSyncedAt ? String(d.lastSyncedAt).slice(0, 16).replace('T', ' ') : '-') +
          '</div></div></td>' +
          '<td data-col="actions" data-label="' +
          esc(isZh ? '操作' : 'Actions') +
          '"><div class="row-gap">' +
          '<button type="button" class="btn btn-sm" data-adm-edit-source="' +
          esc(row.id) +
          '">' +
          esc(isZh ? '编辑' : 'Edit') +
          '</button>' +
          '<button type="button" class="btn btn-sm" data-adm-sync-source="' +
          esc(row.id) +
          '"' +
          (busy ? ' disabled' : '') +
          '>' +
          esc(busy ? (isZh ? '同步中…' : 'Syncing…') : isZh ? '立即同步此源' : 'Sync Source') +
          '</button>' +
          '<button type="button" class="btn btn-sm" data-adm-toggle-source="' +
          esc(row.id) +
          '">' +
          esc(enabled ? (isZh ? '停用' : 'Disable') : isZh ? '启用' : 'Enable') +
          '</button>' +
          '<button type="button" class="btn btn-sm btn-danger-ghost" data-adm-del-source="' +
          esc(row.id) +
          '">' +
          esc(isZh ? '删除' : 'Delete') +
          '</button></div></td></tr>'
        )
      })
      .join('')
  }

  function renderAdminSourcesTab(isZh) {
    var q = state.adminSearch.trim().toLowerCase()
    var rows = (state.upstreamSourceRows || []).filter(function (row) {
      var d = (row && row.data) || {}
      if (!q) return true
      return (String(d.sourceId || d.id || '') + ' ' + String(d.repoUrl || '') + ' ' + String(d.name || '')).toLowerCase().indexOf(q) !== -1
    })
    return (
      '<div class="row-between" style="margin-bottom:12px;">' +
      '<input type="search" id="adminSearchIn" class="input" style="max-width:340px;height:32px;" value="' +
      esc(state.adminSearch) +
      '" placeholder="' +
      esc(isZh ? '筛选 sourceId 或仓库 URL…' : 'Filter sourceId or repo URL…') +
      '" />' +
      '<button type="button" class="btn btn-sm btn-primary" id="btnAdminNewSource">' +
      esc(isZh ? '+ 新增数据源' : '+ Add Source') +
      '</button></div>' +
      '<div class="admin-table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>sourceId</th><th>' +
      esc(isZh ? '仓库地址 / 分支' : 'Repo / Branch') +
      '</th><th>' +
      esc(isZh ? '星标 / SHA' : 'Stars / SHA') +
      '</th><th>' +
      esc(isZh ? '同步状态' : 'Sync Status') +
      '</th><th>' +
      esc(isZh ? '操作' : 'Actions') +
      '</th></tr></thead><tbody id="adminSourcesTbody">' +
      renderAdminSourcesRowsHtml(rows, isZh) +
      '</tbody></table></div>'
    )
  }

  function renderAdminSubmissionsTab(isZh) {
    var list = (state.submissions || []).filter(function (row) {
      var st = (row && row.data && row.data.status) || 'pending'
      if (state.adminSubFilter !== 'all' && st !== state.adminSubFilter) return false
      return true
    })
    return (
      '<div class="row-between" style="margin-bottom:12px;">' +
      '<div class="risk-seg">' +
      [
        ['all', isZh ? '全部' : 'All'],
        ['pending', isZh ? '待审核' : 'Pending'],
        ['approved', isZh ? '已收录' : 'Approved'],
        ['rejected', isZh ? '已驳回' : 'Rejected']
      ]
        .map(function (f) {
          return '<button type="button" class="risk-seg-btn' + (state.adminSubFilter === f[0] ? ' is-active' : '') + '" data-adm-subf="' + f[0] + '">' + esc(f[1]) + '</button>'
        })
        .join('') +
      '</div></div>' +
      (list.length === 0
        ? '<div class="studio-surface"><div class="empty-state" style="padding:24px;">' + esc(isZh ? '当前筛选下无投稿记录' : 'No submissions in this filter') + '</div></div>'
        : '<div class="drows">' +
          list
            .map(function (row) {
              var d = row.data || {}
              var st = d.status || 'pending'
              var tone = st === 'approved' ? 'tone-success' : st === 'rejected' ? 'tone-danger' : 'tone-warning'
              var stLabel = st === 'approved' ? (isZh ? '已收录' : 'Approved') : st === 'rejected' ? (isZh ? '已驳回' : 'Rejected') : isZh ? '待审核' : 'Pending'
              var busy = state.adminBusyKey === 'sub:' + row.id
              return (
                '<div class="drow-group saved-row">' +
                '<div class="saved-row-main">' +
                '<div class="saved-row-title"><span class="drow-name">' +
                esc(d.packageId || d.repo || d.repoUrl || '-') +
                '</span><span class="tag ' +
                tone +
                '">' +
                esc(stLabel) +
                '</span>' +
                (d.stars ? '<span class="tag">★ ' + esc(formatStars(d.stars)) + '</span>' : '') +
                '</div>' +
                '<div class="saved-row-meta">' +
                esc(d.repoUrl || '') +
                ' · ' +
                esc(d.ownerName || d.submitter || d.ownerEmail || '-') +
                (d.contact ? ' (' + esc(d.contact) + ')' : '') +
                (d.submittedAt ? ' · ' + esc(String(d.submittedAt).slice(0, 10)) : '') +
                '</div>' +
                '<div class="saved-row-meta" style="color:var(--text-secondary);">' +
                esc(d.reason || d.upstreamDescription || '') +
                '</div>' +
                (formatReviewNoteText(d.reviewNote, isZh)
                  ? '<div class="saved-row-meta">' + esc((isZh ? '审核备注：' : 'Review note: ') + formatReviewNoteText(d.reviewNote, isZh)) + '</div>'
                  : '') +
                '</div>' +
                (st === 'pending'
                  ? '<div class="row-gap">' +
                    '<button type="button" class="btn btn-sm btn-primary" data-adm-approve="' +
                    esc(row.id) +
                    '"' +
                    (busy ? ' disabled' : '') +
                    '>' +
                    esc(busy ? (isZh ? '同步收录中…' : 'Syncing…') : isZh ? '通过并同步收录' : 'Approve & Sync') +
                    '</button>' +
                    '<button type="button" class="btn btn-sm btn-danger-ghost" data-adm-reject="' +
                    esc(row.id) +
                    '"' +
                    (busy ? ' disabled' : '') +
                    '>' +
                    esc(isZh ? '驳回' : 'Reject') +
                    '</button></div>'
                  : '') +
                '</div>'
              )
            })
            .join('') +
          '</div>')
    )
  }

  function renderAdminOpsTab(isZh) {
    var stackList =
      state.stackRows.length > 0
        ? state.stackRows
        : stacks.map(function (s) {
            return { id: '', data: s }
          })

    var missAgg = {}
    ;(state.searchMisses || []).forEach(function (row) {
      var d = (row && row.data) || {}
      var q = String(d.query || '').trim()
      if (!q) return
      var k = q.toLowerCase()
      if (!missAgg[k]) missAgg[k] = { query: q, count: 0, locales: {} }
      missAgg[k].count += 1
      if (d.locale) missAgg[k].locales[d.locale] = true
    })
    var topMisses = Object.keys(missAgg)
      .map(function (k) {
        return missAgg[k]
      })
      .sort(function (a, b) {
        return b.count - a.count
      })
      .slice(0, 30)

    return (
      '<div class="studio-split">' +
      '<section class="studio-surface">' +
      '<div class="row-between" style="margin-bottom:10px;">' +
      '<h3 class="block-head" style="margin:0;">' +
      esc(isZh ? '场景合集 (catalog_stacks)' : 'Starter Packs (catalog_stacks)') +
      '</h3><button type="button" class="btn btn-sm btn-primary" id="btnAdminNewStack">' +
      esc(isZh ? '+ 新增合集' : '+ New Pack') +
      '</button></div>' +
      '<div class="drows" style="margin-bottom:16px;">' +
      stackList
        .map(function (row) {
          var s = row.data || {}
          var sid = s.stackId || s.id || row.id
          return (
            '<div class="drow-group saved-row">' +
            '<div class="saved-row-main"><div class="saved-row-title"><span>' +
            esc(pickText(s.name, state.locale, sid)) +
            '</span><span class="tag">' +
            (Array.isArray(s.pluginIds) ? s.pluginIds.length : 0) +
            (isZh ? ' 项' : ' items') +
            '</span></div><div class="saved-row-meta"><code>' +
            esc(sid) +
            '</code> · ~' +
            formatTokens(s.totalTokens || 0) +
            ' tok</div></div>' +
            '<div class="row-gap">' +
            '<button type="button" class="btn btn-sm" data-adm-edit-stack="' +
            esc(row.id || sid) +
            '">' +
            esc(isZh ? '编辑' : 'Edit') +
            '</button>' +
            (row.id ? '<button type="button" class="btn btn-sm btn-danger-ghost" data-adm-del-stack="' + esc(row.id) + '">' + esc(isZh ? '删除' : 'Delete') + '</button>' : '') +
            '</div></div>'
          )
        })
        .join('') +
      '</div>' +
      '<h3 class="block-head">' +
      esc(isZh ? '托管压缩包管理 (ToolBay Blobs)' : 'Hosted Blobs Moderation') +
      '</h3>' +
      (state.hostedPackages.length === 0
        ? '<p class="panel-subtitle">' + esc(isZh ? '暂无托管 .zip 压缩包。' : 'No hosted blobs.') + '</p>'
        : '<div class="drows">' +
          state.hostedPackages
            .map(function (p) {
              var verTags = (p.versions || [])
                .map(function (v) {
                  return (
                    '<span class="ver-tag"><span>v' +
                    esc(v.version) +
                    '</span><button type="button" class="ver-del-btn" data-adm-del-blob-pkg="' +
                    esc(p.package_id) +
                    '" data-adm-del-blob-ver="' +
                    esc(v.version) +
                    '" title="' +
                    esc(t('zipDeleteVerTitle')) +
                    '">×</button></span>'
                  )
                })
                .join('')
              return (
                '<div class="drow-group" style="padding:8px 12px;display:flex;flex-direction:column;gap:5px;">' +
                '<div class="row-between"><strong class="drow-name">' +
                esc(p.package_id + ' · v' + p.latest) +
                '</strong><span class="saved-row-meta">' +
                esc(p.owner_name || p.owner_id || '') +
                '</span></div><div class="row-gap">' +
                verTags +
                '</div></div>'
              )
            })
            .join('') +
          '</div>') +
      '</section>' +
      '<section class="studio-surface">' +
      '<h3 class="block-head">' +
      esc(isZh ? '未命中搜索热词 (search_misses)' : 'Top Search Misses') +
      '</h3>' +
      (topMisses.length === 0
        ? '<p class="panel-subtitle">' + esc(isZh ? '暂无未命中搜索记录。' : 'No search miss data recorded yet.') + '</p>'
        : '<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>' +
          esc(isZh ? '搜索词' : 'Query') +
          '</th><th>' +
          esc(isZh ? '次数' : 'Count') +
          '</th><th>' +
          esc(isZh ? '语言' : 'Locale') +
          '</th></tr></thead><tbody>' +
          topMisses
            .map(function (m) {
              return (
                '<tr><td data-label="' +
                esc(isZh ? '搜索词' : 'Query') +
                '"><div class="admin-td-val"><code>' +
                esc(m.query) +
                '</code></div></td><td class="admin-cell-nowrap" data-label="' +
                esc(isZh ? '次数' : 'Count') +
                '"><div class="admin-td-val">' +
                m.count +
                '</div></td><td class="admin-cell-nowrap" data-label="' +
                esc(isZh ? '语言' : 'Locale') +
                '"><div class="admin-td-val">' +
                esc(Object.keys(m.locales).join(', ') || '-') +
                '</div></td></tr>'
              )
            })
            .join('') +
          '</tbody></table></div>') +
      '</section></div>'
    )
  }

  function formatDataSourceLabel(src, isZh) {
    if (src === 'tables') return isZh ? 'ToolBay 同步库' : 'ToolBay Tables'
    if (src === 'kv') return isZh ? 'ToolBay 缓存' : 'ToolBay KV'
    if (src === 'hydrating') return isZh ? '同步中…' : 'Syncing…'
    return isZh ? '本地内置包' : 'Bundled'
  }

  function renderAdminView() {
    var isZh = state.locale !== 'en'
    if (!state.user) {
      return renderLoginGateHtml()
    }
    if (!isAdmin()) {
      return (
        '<div class="studio-narrow"><section class="studio-surface login-gate">' +
        '<h2 class="login-gate-title">' +
        esc(isZh ? '仅管理员可访问数据源管理台' : 'Administrator Access Required') +
        '</h2><p class="detail-prose">' +
        esc(isZh ? '当前账号没有管理员权限，无法管理上游源与目录数据。' : 'Your account does not have administrator permissions.') +
        '</p><div><button type="button" class="btn btn-primary" id="btnAdminDenyBack">' +
        esc(isZh ? '返回市场发现' : 'Back to Discover') +
        '</button></div></section></div>'
      )
    }
    var pendingCount = (state.submissions || []).filter(function (r) {
      return r && r.data && r.data.status === 'pending'
    }).length

    return (
      '<div class="admin-view">' +
      '<div class="panel-header">' +
      '<div class="seg-nav" role="tablist" aria-label="Admin sections">' +
      [
        ['entries', isZh ? '插件目录' : 'Catalog Entries'],
        ['sources', isZh ? '上游数据源' : 'Upstream Sources'],
        ['submissions', (isZh ? '投稿审核' : 'Submissions') + (pendingCount > 0 ? ' (' + pendingCount + ')' : '')],
        ['ops', isZh ? '合集与运营' : 'Packs & Analytics']
      ]
        .map(function (tab) {
          var act = state.adminTab === tab[0]
          return (
            '<button type="button" class="seg-nav-btn' +
            (act ? ' is-active' : '') +
            '" data-admtab="' +
            tab[0] +
            '" role="tab" aria-selected="' +
            (act ? 'true' : 'false') +
            '">' +
            esc(tab[1]) +
            '</button>'
          )
        })
        .join('') +
      '</div>' +
      '<p class="panel-subtitle">' +
      esc(
        (isZh ? '数据源：' : 'Source: ') +
          formatDataSourceLabel(state.dataSource, isZh) +
          (state.marketConfig.lastUpstreamSyncAt ? ' · ' + String(state.marketConfig.lastUpstreamSyncAt).slice(0, 16).replace('T', ' ') : '')
      ) +
      '</p></div>' +
      (state.adminTab === 'entries'
        ? renderAdminEntriesTab(isZh)
        : state.adminTab === 'sources'
          ? renderAdminSourcesTab(isZh)
          : state.adminTab === 'submissions'
            ? renderAdminSubmissionsTab(isZh)
            : renderAdminOpsTab(isZh)) +
      '</div>'
    )
  }

  function closeAdminModal() {
    state.adminModal = null
    var modal = document.getElementById('admin-modal')
    if (modal) {
      modal.classList.add('hidden')
      modal.innerHTML = ''
    }
    syncOverlayLock()
  }

  function renderAdminModal() {
    var modal = document.getElementById('admin-modal')
    if (!modal || !state.adminModal || !isAdmin()) {
      if (modal) {
        modal.classList.add('hidden')
        modal.innerHTML = ''
      }
      syncOverlayLock()
      return
    }
    var isZh = state.locale !== 'en'
    var m = state.adminModal
    var d = m.data || {}
    modal.classList.remove('hidden')

    var title = ''
    var formBody = ''
    if (m.type === 'entry') {
      title = m.rowId ? (isZh ? '编辑插件条目' : 'Edit Catalog Entry') : isZh ? '新增插件条目' : 'New Catalog Entry'
      formBody =
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">entryId *</label><input class="input" id="admEntId" value="' +
        esc(d.entryId || d.id || '') +
        '"' +
        (m.rowId ? ' readonly' : '') +
        ' /></div>' +
        '<div class="field-group"><label class="field-label">' +
        esc(isZh ? '名称 *' : 'Name *') +
        '</label><input class="input" id="admEntName" value="' +
        esc(d.name || '') +
        '" /></div></div>' +
        '<div class="form-grid-3" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">entryType</label>' +
        renderSelectWrap(
          '<select class="select" id="admEntType">' +
            ['plugin', 'marketplace', 'directory']
              .map(function (et) {
                return '<option value="' + et + '"' + ((d.entryType || 'plugin') === et ? ' selected' : '') + '>' + et + '</option>'
              })
              .join('') +
            '</select>',
          true
        ) +
        '</div>' +
        '<div class="field-group"><label class="field-label">' +
        esc(isZh ? '作者' : 'Author') +
        '</label><input class="input" id="admEntAuthor" value="' +
        esc(d.author || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">dialect</label><input class="input" id="admEntDialect" value="' +
        esc(d.dialect || 'skill-collection') +
        '" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">sourceUrl *</label><input class="input" id="admEntSourceUrl" value="' +
        esc(d.sourceUrl || d.repoUrl || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">pluginSelector</label><input class="input" id="admEntSelector" value="' +
        esc(d.pluginSelector || '') +
        '" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">summary.zh</label><input class="input" id="admEntSumZh" value="' +
        esc((d.summary && d.summary.zh) || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">summary.en</label><input class="input" id="admEntSumEn" value="' +
        esc((d.summary && d.summary.en) || '') +
        '" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">description.zh</label><textarea class="textarea" id="admEntDescZh">' +
        esc((d.description && d.description.zh) || '') +
        '</textarea></div>' +
        '<div class="field-group"><label class="field-label">description.en</label><textarea class="textarea" id="admEntDescEn">' +
        esc((d.description && d.description.en) || '') +
        '</textarea></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:12px;">' +
        '<div class="field-group"><label class="field-label">categories (comma)</label><input class="input" id="admEntCats" value="' +
        esc((d.categories || ['coding']).join(', ')) +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">tags (comma)</label><input class="input" id="admEntTags" value="' +
        esc((d.tags || []).join(', ')) +
        '" /></div></div>' +
        '<div class="row-gap">' +
        '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;"><input type="checkbox" id="admEntFeatured"' +
        (d.featured ? ' checked' : '') +
        ' /> featured</label>' +
        '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;"><input type="checkbox" id="admEntFirstParty"' +
        (d.firstParty ? ' checked' : '') +
        ' /> firstParty</label>' +
        '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;"><input type="checkbox" id="admEntEnabled"' +
        (d.enabled !== false ? ' checked' : '') +
        ' /> enabled</label></div>'
    } else if (m.type === 'source') {
      title = m.rowId ? (isZh ? '编辑上游数据源' : 'Edit Upstream Source') : isZh ? '新增上游数据源' : 'New Upstream Source'
      formBody =
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">sourceId *</label><input class="input" id="admSrcId" value="' +
        esc(d.sourceId || d.id || '') +
        '"' +
        (m.rowId ? ' readonly' : '') +
        ' /></div>' +
        '<div class="field-group"><label class="field-label">' +
        esc(isZh ? '名称' : 'Name') +
        '</label><input class="input" id="admSrcName" value="' +
        esc(d.name || '') +
        '" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">repoUrl *</label><input class="input" id="admSrcUrl" value="' +
        esc(d.repoUrl || d.sourceUrl || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">branch</label><input class="input" id="admSrcBranch" value="' +
        esc(d.branch || '') +
        '" placeholder="main" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:12px;">' +
        '<div class="field-group"><label class="field-label">entryType</label>' +
        renderSelectWrap(
          '<select class="select" id="admSrcType">' +
            ['plugin', 'marketplace', 'directory']
              .map(function (et) {
                return '<option value="' + et + '"' + ((d.entryType || 'plugin') === et ? ' selected' : '') + '>' + et + '</option>'
              })
              .join('') +
            '</select>',
          true
        ) +
        '</div>' +
        '<div class="field-group"><label class="field-label">categories (comma)</label><input class="input" id="admSrcCats" value="' +
        esc((d.categories || ['coding']).join(', ')) +
        '" /></div></div>' +
        '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;"><input type="checkbox" id="admSrcEnabled"' +
        (d.enabled !== false ? ' checked' : '') +
        ' /> enabled</label>'
    } else {
      title = m.rowId ? (isZh ? '编辑场景合集' : 'Edit Starter Pack') : isZh ? '新增场景合集' : 'New Starter Pack'
      formBody =
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">stackId *</label><input class="input" id="admStkId" value="' +
        esc(d.stackId || d.id || '') +
        '"' +
        (m.rowId ? ' readonly' : '') +
        ' /></div>' +
        '<div class="field-group"><label class="field-label">pluginIds (comma) *</label><input class="input" id="admStkPlugins" value="' +
        esc((d.pluginIds || []).join(', ')) +
        '" /></div></div>' +
        '<div class="form-grid-2" style="margin-bottom:10px;">' +
        '<div class="field-group"><label class="field-label">name.zh *</label><input class="input" id="admStkNameZh" value="' +
        esc((d.name && d.name.zh) || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">name.en *</label><input class="input" id="admStkNameEn" value="' +
        esc((d.name && d.name.en) || '') +
        '" /></div></div>' +
        '<div class="form-grid-2">' +
        '<div class="field-group"><label class="field-label">tagline.zh</label><input class="input" id="admStkTagZh" value="' +
        esc((d.tagline && d.tagline.zh) || '') +
        '" /></div>' +
        '<div class="field-group"><label class="field-label">tagline.en</label><input class="input" id="admStkTagEn" value="' +
        esc((d.tagline && d.tagline.en) || '') +
        '" /></div></div>'
    }

    modal.innerHTML =
      '<div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="admModalTitle">' +
      '<div class="modal-head"><h2 class="modal-title" id="admModalTitle">' +
      esc(title) +
      '</h2><button type="button" class="icon-btn" id="admModalClose">' +
      ICONS.close +
      '</button></div>' +
      '<form id="admModalForm" style="display:flex;flex-direction:column;min-height:0;flex:1;">' +
      '<div class="modal-scroll">' +
      formBody +
      '</div><div class="modal-foot"><span></span><div class="modal-foot-group">' +
      '<button type="button" class="btn" id="admModalCancel">' +
      esc(isZh ? '取消' : 'Cancel') +
      '</button>' +
      '<button type="submit" class="btn btn-primary">' +
      esc(isZh ? '保存' : 'Save') +
      '</button></div></div></form></div>'

    syncOverlayLock()
    var firstAdmFocus = modal.querySelector('input:not([readonly]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)')
    if (firstAdmFocus) firstAdmFocus.focus()
    document.getElementById('admModalClose').onclick = closeAdminModal
    document.getElementById('admModalCancel').onclick = closeAdminModal
    document.getElementById('admModalForm').onsubmit = function (ev) {
      ev.preventDefault()
      saveAdminModalForm()
    }
  }

  function renderLoadoutDrawer(focusInitial) {
    var wrap = document.getElementById('loadout-drawer')
    if (!wrap) return
    if (!state.drawerOpen) {
      wrap.classList.add('hidden')
      wrap.innerHTML = ''
      syncOverlayLock()
      return
    }
    wrap.classList.remove('hidden')
    var isZh = state.locale !== 'en'
    var m = computeLoadoutMetrics(state.loadoutIds)
    var pct = Math.min(100, Math.round((m.totalTokens / 8500) * 100))

    wrap.innerHTML =
      '<aside class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title">' +
      '<div class="drawer-head"><h2 class="modal-title" id="drawer-title">' +
      esc(t('drawerTitle', { count: m.count })) +
      '</h2><button type="button" class="icon-btn" id="drawerCloseBtn" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div>' +
      '<div class="drawer-body">' +
      '<div><div class="row-between" style="font-size:12.5px;margin-bottom:5px;">' +
      '<span>' +
      esc(isZh ? '上下文预算' : 'Context budget') +
      ': <strong>~' +
      formatTokens(m.totalTokens) +
      ' tok</strong></span>' +
      '<span style="color:var(--text-secondary);">' +
      esc(riskMeta(m.maxRisk, state.locale).label) +
      '</span></div>' +
      '<div class="gauge-track"><div class="gauge-fill ' +
      m.level +
      '" style="width:' +
      pct +
      '%"></div></div></div>' +
      (m.entries.length === 0
        ? '<div class="empty-state">' + esc(isZh ? '在插件详情页点击「+ 加入方案」即可收集组合' : 'Open any plugin and click "+ Add to Pack" to collect items') + '</div>'
        : '<div class="drows">' +
          m.entries
            .map(function (e) {
              var itemBtnHtml = isEmbedDsh ? '<button type="button" class="btn btn-sm" data-drw-install="' + esc(e.id) + '">' + esc(t('installEmbed')) + '</button>' : ''
              return (
                '<div class="drow-group" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                '<div style="min-width:0;flex:1;"><div class="drow-name">' +
                esc(e.name) +
                '</div><div class="drow-summary">~' +
                formatTokens(entryContextTokens(e)) +
                ' tok</div></div>' +
                '<div class="row-gap">' +
                itemBtnHtml +
                '<button type="button" class="icon-btn" data-drw-rem="' +
                esc(e.id) +
                '" aria-label="' +
                esc(t('removeAria')) +
                '">' +
                ICONS.close +
                '</button></div></div>'
              )
            })
            .join('') +
          '</div>') +
      '</div>' +
      '<div class="drawer-foot">' +
      '<button type="button" class="btn btn-primary" id="drwCopyAll"' +
      (m.count === 0 ? ' disabled' : '') +
      '>' +
      ICONS.copy +
      '<span>' +
      esc(isZh ? '复制分享链接' : 'Copy Share Link') +
      '</span></button>' +
      '<button type="button" class="btn" id="drwToShare"' +
      (m.count === 0 ? ' disabled' : '') +
      '>' +
      esc(isZh ? '前往自定义市场' : 'Open in Custom Markets') +
      '</button>' +
      '<button type="button" class="btn" id="drwToPolicy"' +
      (m.count === 0 ? ' disabled' : '') +
      '>' +
      esc(t('toTeamBtn')) +
      '</button></div></aside>'

    syncOverlayLock()
    if (focusInitial) {
      var closeBtn = document.getElementById('drawerCloseBtn')
      if (closeBtn) closeBtn.focus()
    }

    document.getElementById('drawerCloseBtn').onclick = function () {
      state.drawerOpen = false
      renderLoadoutDrawer(false)
    }
    wrap.querySelectorAll('[data-drw-rem]').forEach(function (b) {
      b.onclick = function () {
        toggleLoadout(b.getAttribute('data-drw-rem'))
      }
    })
    wrap.querySelectorAll('[data-drw-install]').forEach(function (b) {
      b.onclick = function () {
        var ent = findEntry(b.getAttribute('data-drw-install'))
        if (ent) triggerInstall(ent)
      }
    })
    document.getElementById('drwCopyAll').onclick = function () {
      var url = encodePackUrl(state.loadoutIds)
      if (!url) return
      copyText(url).then(function (ok) {
        showToast(ok ? t('copiedShareLinkToast') : t('copyFailedToast'))
      })
    }
    document.getElementById('drwToShare').onclick = function () {
      state.loadoutIds.forEach(function (id) {
        if (state.customMarketIds.indexOf(id) === -1) state.customMarketIds.push(id)
      })
      state.drawerOpen = false
      renderLoadoutDrawer(false)
      state.view = 'share'
      state.nav = 'custom-markets'
      renderApp()
      scrollPageTop()
    }
    document.getElementById('drwToPolicy').onclick = function () {
      state.policyDraft = seedPolicyFromPluginIds(state.loadoutIds, ensurePolicyDraft(), isZh ? '团队自定义组合基线' : 'Custom Pack Baseline', state.locale)
      state.policyTouched = true
      state.policyDeepSlug = ''
      state.drawerOpen = false
      renderLoadoutDrawer(false)
      state.view = 'policy'
      state.nav = 'policy'
      state.govTab = 'groups'
      renderApp()
      scrollPageTop()
    }
  }

  /* Left Rail & App Shell Renderer */
  function navCrumbLabel() {
    var n = state.nav
    if (n === 'marketplaces') return t('navMarketplaces')
    if (n === 'plugins') return t('navPlugins')
    if (n.indexOf('comp:') === 0) {
      var kind = n.slice(5)
      return (I18N[state.locale].capFacetLabel && I18N[state.locale].capFacetLabel[kind]) || kind
    }
    if (n === 'custom-markets') return t('navCustomMarkets')
    if (n === 'custom-plugin') return t('navCustomPlugin')
    if (n === 'author-publish') return t('navAuthorPublish')
    if (n === 'policy') return t('navPolicy')
    if (n === 'admin') return t('navAdmin')
    return t('brandTitle')
  }

  function renderLeftRailHtml() {
    var mktCount = entries.filter(isMarketplaceOrDirectory).length
    var plugCount = entries.filter(function (e) {
      return !isMarketplaceOrDirectory(e)
    }).length

    var compItemsHtml = COMP_KINDS.map(function (kind) {
      var navKey = 'comp:' + kind
      var act = state.nav === navKey
      var lbl = (I18N[state.locale].capFacetLabel && I18N[state.locale].capFacetLabel[kind]) || kind
      var cnt = (componentsByKind[kind] || []).length
      return (
        '<button type="button" class="rail-item' +
        (act ? ' is-active' : '') +
        '" data-nav="' +
        navKey +
        '" data-view="market">' +
        '<span class="rail-item-icon"><span class="comp-dot comp-dot-' +
        kind +
        '"></span></span>' +
        '<span class="rail-item-label">' +
        esc(lbl) +
        '</span><span class="rail-count">' +
        cnt +
        '</span></button>'
      )
    }).join('')

    return (
      '<div class="nav-drawer-head">' +
      '<div class="brand"><span class="brand-mark" aria-hidden="true">DSH</span><span class="brand-title">' +
      esc(t('brandTitle')) +
      '</span></div>' +
      '<button type="button" class="icon-btn" id="btnCloseNavDrawer" aria-label="' +
      esc(t('close')) +
      '">' +
      ICONS.close +
      '</button></div>' +
      '<div class="rail-group">' +
      '<div class="rail-group-label">' +
      esc(t('navGroupDiscover')) +
      '</div>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'marketplaces' ? ' is-active' : '') +
      '" data-nav="marketplaces" data-view="market">' +
      '<span class="rail-item-icon">' +
      ICONS.compass +
      '</span><span class="rail-item-label">' +
      esc(t('navMarketplaces')) +
      '</span><span class="rail-count">' +
      mktCount +
      '</span></button>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'plugins' ? ' is-active' : '') +
      '" data-nav="plugins" data-view="market">' +
      '<span class="rail-item-icon">' +
      ICONS.grid +
      '</span><span class="rail-item-label">' +
      esc(t('navPlugins')) +
      '</span><span class="rail-count">' +
      plugCount +
      '</span></button>' +
      compItemsHtml +
      '</div>' +
      '<div class="rail-divider"></div>' +
      '<div class="rail-group">' +
      '<div class="rail-group-label">' +
      esc(t('navGroupShare')) +
      '</div>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'custom-markets' ? ' is-active' : '') +
      '" data-nav="custom-markets" data-view="share">' +
      '<span class="rail-item-icon">' +
      ICONS.layers +
      '</span><span class="rail-item-label">' +
      esc(t('navCustomMarkets')) +
      '</span><span class="rail-count">' +
      state.customMarketIds.length +
      '</span></button>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'custom-plugin' ? ' is-active' : '') +
      '" data-nav="custom-plugin" data-view="share">' +
      '<span class="rail-item-icon">' +
      ICONS.package +
      '</span><span class="rail-item-label">' +
      esc(t('navCustomPlugin')) +
      '</span><span class="rail-count">' +
      state.customPluginBasket.length +
      '</span></button>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'author-publish' ? ' is-active' : '') +
      '" data-nav="author-publish" data-view="share">' +
      '<span class="rail-item-icon">' +
      ICONS.upload +
      '</span><span class="rail-item-label">' +
      esc(t('navAuthorPublish')) +
      '</span></button></div>' +
      '<div class="rail-divider"></div>' +
      '<div class="rail-group">' +
      '<div class="rail-group-label">' +
      esc(t('navGroupPolicy')) +
      '</div>' +
      '<button type="button" class="rail-item' +
      (state.nav === 'policy' ? ' is-active' : '') +
      '" data-nav="policy" data-view="policy">' +
      '<span class="rail-item-icon">' +
      ICONS.shield +
      '</span><span class="rail-item-label">' +
      esc(t('navPolicy')) +
      '</span></button></div>' +
      (isAdmin()
        ? '<div class="rail-divider"></div><div class="rail-group"><button type="button" class="rail-item' +
          (state.nav === 'admin' ? ' is-active' : '') +
          '" data-nav="admin" data-view="admin">' +
          '<span class="rail-item-icon">' +
          ICONS.sliders +
          '</span><span class="rail-item-label">' +
          esc(t('navAdmin')) +
          '</span></button></div>'
        : '')
    )
  }

  function renderApp() {
    applyTheme()
    var metrics = computeLoadoutMetrics(state.loadoutIds)
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('has-loadout-bar', metrics.count > 0)
    }
    var themeIcon = state.theme === 'dark' ? ICONS.sun : ICONS.moon
    var adminFlag = isAdmin()

    var mainHtml = state.view === 'market' ? renderMarketView() : state.view === 'share' ? renderShareView() : state.view === 'policy' ? renderPolicyView() : renderAdminView()

    var authHtml = ''
    if (state.user) {
      var dispName = String(state.user.name || state.user.email || state.user.id || 'U')
      var initial = dispName.charAt(0).toUpperCase()
      authHtml =
        '<div class="user-chip" title="' +
        esc(state.user.email || dispName) +
        '">' +
        '<span class="user-avatar" aria-hidden="true">' +
        esc(initial) +
        '</span>' +
        '<span class="user-name-txt">' +
        esc(dispName) +
        '</span>' +
        (adminFlag ? '<span class="tag tone-info">' + esc(t('adminBadge')) + '</span>' : '') +
        '</div>' +
        '<button type="button" class="auth-btn" id="btnTopLogout">' +
        esc(t('signOutBtn')) +
        '</button>'
    } else {
      authHtml = '<button type="button" class="auth-btn" id="btnTopLogin">' + esc(t('signInBtn')) + '</button>'
    }

    var appEl = document.getElementById('app')
    appEl.innerHTML =
      '<header class="topbar"><div class="topbar-inner">' +
      '<div class="topbar-left">' +
      '<button type="button" class="icon-btn nav-drawer-btn" id="btnNavDrawer" aria-label="' +
      esc(t('navDrawerLabel')) +
      '">' +
      ICONS.menu +
      '</button>' +
      '<div class="brand"><span class="brand-mark" aria-hidden="true">DSH</span><h1 class="brand-title">' +
      esc(t('brandTitle')) +
      '</h1></div>' +
      '<span class="embed-view-crumb">' +
      esc(navCrumbLabel()) +
      '</span></div>' +
      '<button type="button" class="topbar-cmd-btn" id="btnTopCmdSearch">' +
      '<span class="topbar-cmd-left">' +
      ICONS.search +
      '<span>' +
      esc(t('searchPlaceholder')) +
      '</span></span><span class="topbar-cmd-kbd">/</span></button>' +
      '<div class="topbar-right">' +
      '<button type="button" class="loadout-trigger" id="btnOpenLoadout">' +
      ICONS.layers +
      '<span class="loadout-label-txt">' +
      esc(metrics.count > 0 ? t('loadoutCount', { count: metrics.count }) : t('loadoutEmpty')) +
      '</span><span class="loadout-count-badge" aria-hidden="true">' +
      (metrics.count > 0 ? String(metrics.count) : '') +
      '</span></button>' +
      '<button type="button" class="icon-btn" id="btnTheme" aria-label="' +
      esc(t('themeAria')) +
      '">' +
      themeIcon +
      '</button>' +
      '<button type="button" class="lang-btn" id="btnLocale" aria-label="' +
      esc(t('langAria')) +
      '">' +
      (state.locale === 'zh' ? 'EN' : '中文') +
      '</button>' +
      authHtml +
      '</div></div></header>' +
      '<div class="app-shell">' +
      '<div id="navDrawer" class="nav-drawer' +
      (state.navDrawerOpen ? ' is-open' : '') +
      '">' +
      '<aside id="sideRail" class="side-rail" aria-label="' +
      esc(t('navDrawerLabel')) +
      '">' +
      renderLeftRailHtml() +
      '</aside></div>' +
      '<div class="main-workspace">' +
      '<main class="page-shell">' +
      mainHtml +
      '</main>' +
      '<footer class="footer"><span id="footerNote">' +
      esc(t('footerNote', { count: entries.length })) +
      '</span></footer></div></div>'

    bindAppEvents()
    if (state.view === 'market' && state.nav.indexOf('comp:') !== 0) updateTabsOverflowCue()
  }

  /* OAuth & Global Shell Bindings */
  function generateAuthNonce() {
    try {
      if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
        var bytes = new Uint8Array(16)
        window.crypto.getRandomValues(bytes)
        return Array.from(bytes)
          .map(function (b) {
            return ('00' + b.toString(16)).slice(-2)
          })
          .join('')
      }
    } catch (_err) {}
    return Math.random().toString(36).slice(2) + Date.now().toString(36)
  }

  function stripTransientViewParam() {
    try {
      if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return
      if (window.location.protocol === 'file:' || window.location.origin === 'null') return
      var nextParams = new URLSearchParams(urlParams.toString())
      if (!nextParams.has('view') && !nextParams.has('nav')) return
      nextParams.delete('view')
      nextParams.delete('nav')
      urlParams.delete('view')
      urlParams.delete('nav')
      var qs = nextParams.toString()
      var nextUrl = window.location.pathname + (qs ? '?' + qs : '') + (window.location.hash || '')
      window.history.replaceState(null, '', nextUrl)
    } catch (_err) {}
  }

  var awaitingTabAuth = false
  function handleToolBayLogin() {
    var ctx = (typeof window !== 'undefined' && window.__TOOLBAY_CTX__) || {}
    var studioUrl = String(ctx.studioUrl || '').replace(/\/+$/, '')
    var slug = String(ctx.slug || '').trim()
    var origin = (typeof window !== 'undefined' && window.location && window.location.origin) || ''

    if (studioUrl && slug && isSafeHttpUrl(studioUrl) && /^https?:/i.test(origin)) {
      var retParams = new URLSearchParams()
      if (urlParams.get('embed')) retParams.set('embed', urlParams.get('embed'))
      if (state.view && state.view !== 'market') retParams.set('view', state.view)
      if (state.nav && state.nav !== 'plugins') retParams.set('nav', state.nav)
      if (state.locale) retParams.set('lang', state.locale)
      if (state.theme) retParams.set('theme', state.theme)
      var activePackParam = state.editingPackSlug || initPackSlug
      if (activePackParam) retParams.set('pack', activePackParam)
      var activePolicyParam = state.policyDeepSlug || state.editingPolicySlug || initPolicySlug
      if (activePolicyParam && (state.view === 'policy' || initPolicySlug)) retParams.set('policy', activePolicyParam)
      var qs = retParams.toString()
      var returnUrl = origin + window.location.pathname + (qs ? '?' + qs : '')
      var nonce = generateAuthNonce()
      var authUrl =
        studioUrl +
        '/oauth/sandbox?slug=' +
        encodeURIComponent(slug) +
        '&origin=' +
        encodeURIComponent(origin) +
        '&state=' +
        encodeURIComponent(nonce) +
        '&return_url=' +
        encodeURIComponent(returnUrl)

      var isTopWindow = true
      try {
        isTopWindow = window.self === window.top
      } catch (_err) {
        isTopWindow = false
      }
      if (isTopWindow) {
        window.location.href = authUrl
        return
      }
      awaitingTabAuth = true
      var authWin = window.open(authUrl, '_blank', 'noopener')
      if (!authWin) {
        awaitingTabAuth = false
        showToast(t('loginPopupBlockedToast'))
        return
      }
      showToast(t('loginTabOpenedToast'))
      return
    }

    if (!hasToolBayAuth() || typeof window.ToolBay.auth.login !== 'function') {
      showToast(t('loginGateOfflineNote'))
      return
    }
    Promise.resolve(window.ToolBay.auth.login())
      .then(function (u) {
        state.user = u || null
        state.authChecked = true
        hydrateFromToolBay()
        renderApp()
      })
      .catch(function (err) {
        showToast((err && err.message) || t('zipLoginError'))
      })
  }

  function handleToolBayLogout() {
    if (!hasToolBayAuth() || typeof window.ToolBay.auth.logout !== 'function') return
    Promise.resolve(window.ToolBay.auth.logout())
      .then(function () {
        state.user = null
        state.editingPackRowId = ''
        state.editingPackSlug = ''
        state.sharedPackTitle = ''
        state.sharedPackDesc = ''
        state.editingPolicyRowId = ''
        state.editingPolicySlug = ''
        state.editingPolicyStatus = 'draft'
        state.upstreamSourceRows = []
        state.searchMisses = []
        if (state.view === 'admin') {
          state.view = 'market'
          state.nav = 'plugins'
        }
        closeAdminModal()
        renderApp()
      })
      .catch(function (err) {
        showToast((err && err.message) || t('zipLogoutError'))
      })
  }

  function navigateTo(navKey, targetView) {
    if (targetView === 'admin' && !isAdmin()) return
    state.nav = navKey
    state.view = targetView
    state.navDrawerOpen = false
    if (navKey === 'policy') state.policyDeepSlug = ''
    renderApp()
    scrollPageTop()
  }

  function bindAppEvents() {
    document.querySelectorAll('.rail-item[data-nav]').forEach(function (b) {
      b.onclick = function () {
        var nk = b.getAttribute('data-nav')
        var vw = b.getAttribute('data-view') || 'market'
        navigateTo(nk, vw)
      }
    })
    var drawerBtn = document.getElementById('btnNavDrawer')
    if (drawerBtn) {
      drawerBtn.onclick = function () {
        state.navDrawerOpen = !state.navDrawerOpen
        var drw = document.getElementById('navDrawer')
        if (drw) drw.classList.toggle('is-open', state.navDrawerOpen)
      }
    }
    var closeDrwBtn = document.getElementById('btnCloseNavDrawer')
    if (closeDrwBtn) {
      closeDrwBtn.onclick = function () {
        state.navDrawerOpen = false
        var drw = document.getElementById('navDrawer')
        if (drw) drw.classList.remove('is-open')
      }
    }
    var navDrawer = document.getElementById('navDrawer')
    if (navDrawer) {
      navDrawer.onclick = function (ev) {
        if (ev.target === navDrawer) {
          state.navDrawerOpen = false
          navDrawer.classList.remove('is-open')
        }
      }
    }
    var cmdSearch = document.getElementById('btnTopCmdSearch')
    if (cmdSearch) {
      cmdSearch.onclick = function () {
        if (state.view !== 'market') {
          state.view = 'market'
          state.nav = 'plugins'
          renderApp()
        }
        var inp = document.getElementById('marketSearch') || document.getElementById('compSearch')
        if (inp) inp.focus()
      }
    }
    document.getElementById('btnOpenLoadout').onclick = function () {
      if (!state.selectedId && !state.selectedCompId && !state.drawerOpen && !state.adminModal) lastFocusedEl = document.activeElement
      state.drawerOpen = true
      renderLoadoutDrawer(true)
    }
    document.getElementById('btnTheme').onclick = function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'
      writeStorage(isEmbedDsh ? 'dsh_market_embed_theme' : 'dsh_market_theme', state.theme)
      renderApp()
    }
    document.getElementById('btnLocale').onclick = function () {
      clearToast()
      state.locale = state.locale === 'zh' ? 'en' : 'zh'
      writeStorage('dsh_market_locale', state.locale)
      if (state.policyDraft && !state.policyTouched && !state.policyOrgTouched) {
        state.policyDraft = createPolicyDraftFromTemplate(state.activeTemplateId, state.locale)
      }
      renderApp()
      if (state.selectedId || state.selectedCompId) renderDetailModal(false)
      if (state.drawerOpen) renderLoadoutDrawer(false)
      if (state.adminModal) renderAdminModal()
    }
    var topLogin = document.getElementById('btnTopLogin')
    if (topLogin) topLogin.onclick = handleToolBayLogin
    var topLogout = document.getElementById('btnTopLogout')
    if (topLogout) topLogout.onclick = handleToolBayLogout
    var gateLogin = document.getElementById('btnGateLogin')
    if (gateLogin) gateLogin.onclick = handleToolBayLogin

    if (state.view === 'market') bindMarketEvents()
    else if (state.view === 'share') bindShareEvents()
    else if (state.view === 'policy') bindPolicyEvents()
    else bindAdminEvents()
  }

  /* Discover & Component Directory Event Bindings */
  function clearMarketSearch() {
    state.query = ''
    var s = document.getElementById('marketSearch')
    if (s) {
      s.value = ''
      s.focus()
    }
    updateMarketResultsInPlace()
  }

  function resetMarketFilters() {
    state.query = ''
    state.domainTab = 'all'
    state.stackId = ''
    state.riskFilter = 'all'
    state.capFilters = []
    state.entryTypeFilter = 'all'
    state.inLoadoutOnly = false
    state.packMenuOpen = false
    var s = document.getElementById('marketSearch')
    if (s) s.value = ''
    updateMarketResultsInPlace()
  }

  function closePackMenuPopover() {
    if (!state.packMenuOpen) return
    state.packMenuOpen = false
    var packBtn = document.getElementById('btnPackMenu')
    var packPop = document.getElementById('packMenuPopover')
    if (packBtn) packBtn.setAttribute('aria-expanded', 'false')
    if (packPop) packPop.classList.add('hidden')
  }

  function bindDomainTabButtons() {
    document.querySelectorAll('[data-pill]').forEach(function (b) {
      b.onclick = function () {
        var pid = b.getAttribute('data-pill')
        state.domainTab = state.domainTab === pid && pid !== 'all' ? 'all' : pid
        safeTrack('filter', { by: 'domain_tab', value: state.domainTab })
        updateMarketResultsInPlace()
      }
    })
  }

  function bindPackPopoverItems() {
    document.querySelectorAll('[data-pack-opt]').forEach(function (b) {
      b.onclick = function () {
        state.stackId = b.getAttribute('data-pack-opt') || ''
        state.packMenuOpen = false
        safeTrack('filter', { by: 'starter_pack', value: state.stackId || 'all' })
        updateMarketResultsInPlace()
      }
    })
  }

  function bindFacetsPanelEvents() {
    document.querySelectorAll('[data-cap-filter]').forEach(function (b) {
      b.onclick = function () {
        var cap = b.getAttribute('data-cap-filter')
        var idx = state.capFilters.indexOf(cap)
        if (idx === -1) state.capFilters.push(cap)
        else state.capFilters.splice(idx, 1)
        safeTrack('filter', { by: 'capability', value: state.capFilters.join(',') || 'all' })
        updateMarketResultsInPlace()
      }
    })
    document.querySelectorAll('[data-etype]').forEach(function (b) {
      b.onclick = function () {
        var et = b.getAttribute('data-etype') || 'all'
        state.entryTypeFilter = state.entryTypeFilter === et && et !== 'all' ? 'all' : et
        safeTrack('filter', { by: 'entry_type', value: state.entryTypeFilter })
        updateMarketResultsInPlace()
      }
    })
    var chkLo = document.getElementById('chkInLoadoutOnly')
    if (chkLo) {
      chkLo.onchange = function () {
        state.inLoadoutOnly = chkLo.checked
        updateMarketResultsInPlace()
      }
    }
  }

  function bindActiveFilterBarEvents() {
    document.querySelectorAll('[data-clear-filter]').forEach(function (b) {
      b.onclick = function () {
        var kind = b.getAttribute('data-clear-filter')
        var val = b.getAttribute('data-clear-val')
        if (kind === 'domain') state.domainTab = 'all'
        else if (kind === 'risk') state.riskFilter = 'all'
        else if (kind === 'cap') {
          state.capFilters = state.capFilters.filter(function (c) {
            return c !== val
          })
        } else if (kind === 'etype') state.entryTypeFilter = 'all'
        else if (kind === 'stack') state.stackId = ''
        else if (kind === 'query') {
          state.query = ''
          var s = document.getElementById('marketSearch')
          if (s) s.value = ''
        } else if (kind === 'loadout') state.inLoadoutOnly = false
        updateMarketResultsInPlace()
      }
    })
    var rstAll = document.getElementById('btnResetAllFilters')
    if (rstAll) rstAll.onclick = resetMarketFilters
  }

  function bindRiskSegButtons() {
    document.querySelectorAll('[data-risk]').forEach(function (b) {
      b.onclick = function () {
        state.riskFilter = b.getAttribute('data-risk')
        updateMarketResultsInPlace()
      }
    })
  }

  function bindMarketBannerEvents() {
    var bAddPack = document.getElementById('btnBannerAddPack')
    if (bAddPack) {
      bAddPack.onclick = function () {
        var st = stacks.find(function (s) {
          return s.id === state.stackId
        })
        if (!st) return
        ;(st.pluginIds || []).forEach(function (id) {
          if (state.loadoutIds.indexOf(id) === -1) state.loadoutIds.push(id)
        })
        updateLoadoutBadge()
        updateMarketResultsInPlace()
        showToast(state.locale === 'en' ? 'Added pack to My Pack' : '已整组加入「我的方案」')
      }
    }
    var bToPol = document.getElementById('btnBannerToPolicy')
    if (bToPol) {
      bToPol.onclick = function () {
        var st = stacks.find(function (s) {
          return s.id === state.stackId
        })
        if (!st) return
        state.policyDraft = seedPolicyFromPluginIds(st.pluginIds || [], ensurePolicyDraft(), pickText(st.name, state.locale, st.id), state.locale)
        state.policyTouched = true
        state.view = 'policy'
        state.nav = 'policy'
        state.govTab = 'groups'
        renderApp()
        scrollPageTop()
      }
    }
    var bClr = document.getElementById('btnBannerClear')
    if (bClr) {
      bClr.onclick = function () {
        state.stackId = ''
        updateMarketResultsInPlace()
      }
    }
    var shDrw = document.getElementById('btnSharedOpenDrawer')
    if (shDrw) {
      shDrw.onclick = function () {
        if (!state.selectedId && !state.drawerOpen) lastFocusedEl = document.activeElement
        state.drawerOpen = true
        renderLoadoutDrawer(true)
      }
    }
    var shDis = document.getElementById('btnSharedDismiss')
    if (shDis) {
      shDis.onclick = function () {
        state.openedSharedPack = false
        try {
          var qs = urlParams.toString()
          window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''))
        } catch (_err) {}
        updateMarketResultsInPlace()
      }
    }
  }

  function scheduleSearchSideEffects() {
    if (searchTrackTimer) clearTimeout(searchTrackTimer)
    searchTrackTimer = setTimeout(function () {
      if (state.query.trim()) safeTrack('search', { len: String(state.query.trim().length) })
    }, 450)
    if (missTimer) clearTimeout(missTimer)
    if (state.query.trim()) {
      var qCopy = state.query
      missTimer = setTimeout(function () {
        if (filterEntries({ query: qCopy }).length === 0) recordSearchMiss(qCopy)
      }, 900)
    }
  }

  function bindMarketEvents() {
    if (state.nav && state.nav.indexOf('comp:') === 0) {
      var kind = state.nav.slice(5)
      var compIn = document.getElementById('compSearch')
      if (compIn) {
        compIn.addEventListener('compositionstart', function () {
          state.isComposingSearch = true
        })
        compIn.addEventListener('compositionend', function () {
          state.isComposingSearch = false
          state.compQuery = compIn.value
          updateComponentDirectoryInPlace(kind)
        })
        compIn.addEventListener('input', function (ev) {
          state.compQuery = compIn.value
          if (state.isComposingSearch || (ev && ev.isComposing)) return
          updateComponentDirectoryInPlace(kind)
        })
      }
      var pf = document.getElementById('compPluginFilter')
      if (pf) {
        pf.onchange = function () {
          state.compPluginFilter = pf.value
          updateComponentDirectoryInPlace(kind)
        }
      }
      var cs = document.getElementById('compSort')
      if (cs) {
        cs.onchange = function () {
          state.compSort = cs.value
          updateComponentDirectoryInPlace(kind)
        }
      }
      var goB = document.getElementById('btnCompGoBuilder')
      if (goB) {
        goB.onclick = function () {
          navigateTo('custom-plugin', 'share')
        }
      }
      var cGrid = document.getElementById('compDirectoryGrid')
      if (cGrid) {
        cGrid.onclick = function (ev) {
          var addBtn = ev.target.closest('[data-add-comp]')
          if (addBtn) {
            ev.stopPropagation()
            var comp = componentsById[addBtn.getAttribute('data-add-comp')]
            if (comp) toggleComponentInBasket(comp)
            return
          }
          var card = ev.target.closest('[data-comp-id]')
          if (card) openComponentDetail(card.getAttribute('data-comp-id'))
        }
      }
      return
    }

    var tabsRow = document.getElementById('sourceTabsRow')
    if (tabsRow) {
      tabsRow.onscroll = updateTabsOverflowCue
    }
    var scrollCue = document.getElementById('tabsScrollCue')
    if (scrollCue && tabsRow) {
      scrollCue.onclick = function () {
        tabsRow.scrollBy({ left: 180, behavior: 'smooth' })
      }
    }

    bindDomainTabButtons()
    bindMarketBannerEvents()
    bindFacetsPanelEvents()
    bindActiveFilterBarEvents()
    bindRiskSegButtons()
    bindPackPopoverItems()

    var packBtn = document.getElementById('btnPackMenu')
    if (packBtn) {
      packBtn.onclick = function (ev) {
        ev.stopPropagation()
        state.packMenuOpen = !state.packMenuOpen
        packBtn.setAttribute('aria-expanded', state.packMenuOpen ? 'true' : 'false')
        var pop = document.getElementById('packMenuPopover')
        if (pop) pop.classList.toggle('hidden', !state.packMenuOpen)
      }
    }

    var facetsBtn = document.getElementById('btnToggleFacets')
    if (facetsBtn) {
      facetsBtn.onclick = function () {
        state.facetsOpen = !state.facetsOpen
        facetsBtn.setAttribute('aria-expanded', state.facetsOpen ? 'true' : 'false')
        facetsBtn.classList.toggle('is-open', state.facetsOpen)
        var panel = document.getElementById('marketFacetsPanel')
        if (panel) panel.classList.toggle('hidden', !state.facetsOpen)
      }
    }

    var searchIn = document.getElementById('marketSearch')
    if (searchIn) {
      searchIn.addEventListener('compositionstart', function () {
        state.isComposingSearch = true
      })
      searchIn.addEventListener('compositionend', function () {
        state.isComposingSearch = false
        state.query = searchIn.value
        scheduleSearchSideEffects()
        updateMarketResultsInPlace()
      })
      searchIn.addEventListener('input', function (ev) {
        state.query = searchIn.value
        if (state.isComposingSearch || (ev && ev.isComposing)) return
        scheduleSearchSideEffects()
        updateMarketResultsInPlace()
      })
    }

    var clrBtn = document.getElementById('btnClearSearch')
    if (clrBtn) clrBtn.onclick = clearMarketSearch

    var rstBtn = document.getElementById('btnMarketReset')
    if (rstBtn) rstBtn.onclick = resetMarketFilters

    var sortSel = document.getElementById('marketSort')
    if (sortSel) {
      sortSel.onchange = function () {
        state.sort = sortSel.value
        updateMarketResultsInPlace()
      }
    }

    var viewBtn = document.getElementById('btnViewSwitch')
    if (viewBtn) {
      viewBtn.onclick = function () {
        state.viewMode = state.viewMode === 'grid' ? 'list' : 'grid'
        viewBtn.setAttribute('data-mode', state.viewMode)
        viewBtn.innerHTML = renderViewIconSvg(state.viewMode)
        var label = state.viewMode === 'grid' ? t('toList') : t('toGrid')
        viewBtn.title = label
        viewBtn.setAttribute('aria-label', label)
        updateMarketResultsInPlace()
      }
    }

    var col = document.getElementById('marketCollection')
    if (col) {
      col.onclick = function (ev) {
        if (ev.target.closest('[data-card-ext]')) {
          ev.stopPropagation()
          return
        }
        var openBtn = ev.target.closest('[data-open-id]')
        if (openBtn) {
          ev.stopPropagation()
          openDetail(openBtn.getAttribute('data-open-id'))
          return
        }
        var card = ev.target.closest('.rc-card')
        if (card) openDetail(card.getAttribute('data-entry-id'))
      }
    }
  }

  /* Share & Assembly Event Bindings */
  function bindSharePackCheckboxes() {
    document.querySelectorAll('.share-pack-chk').forEach(function (c) {
      c.onchange = function () {
        toggleCustomMarketItem(c.value)
      }
    })
  }

  function refreshSharedPacksList() {
    if (!hasToolBayTable()) return Promise.resolve([])
    return Promise.resolve(window.ToolBay.table('shared_packs').list(200))
      .then(function (rows) {
        if (Array.isArray(rows)) state.sharedPacks = rows
        return state.sharedPacks
      })
      .catch(function () {
        return state.sharedPacks
      })
  }

  function refreshSubmissionsList() {
    if (!hasToolBayTable()) return Promise.resolve([])
    return Promise.resolve(window.ToolBay.table('submissions').list(200))
      .then(function (rows) {
        if (Array.isArray(rows)) state.submissions = rows
        return state.submissions
      })
      .catch(function () {
        return state.submissions
      })
  }

  function refreshTeamPoliciesList() {
    if (!hasToolBayTable()) return Promise.resolve([])
    return Promise.resolve(window.ToolBay.table('team_policies').list(200))
      .then(function (rows) {
        if (Array.isArray(rows)) state.teamPolicies = rows
        return state.teamPolicies
      })
      .catch(function () {
        return state.teamPolicies
      })
  }

  function triggerBlobDownload(bytesOrStr, fileName, mimeType) {
    var blob = new Blob([bytesOrStr], { type: mimeType || 'application/octet-stream' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(function () {
      URL.revokeObjectURL(a.href)
    }, 1000)
  }

  function bindSharePackActionButtons() {
    var isZh = state.locale !== 'en'
    document.querySelectorAll('[data-cm-up]').forEach(function (b) {
      b.onclick = function () {
        var idx = Number(b.getAttribute('data-cm-up'))
        if (idx <= 0 || idx >= state.customMarketIds.length) return
        var tmp = state.customMarketIds[idx - 1]
        state.customMarketIds[idx - 1] = state.customMarketIds[idx]
        state.customMarketIds[idx] = tmp
        updateSharePackInPlace()
      }
    })
    document.querySelectorAll('[data-cm-down]').forEach(function (b) {
      b.onclick = function () {
        var idx = Number(b.getAttribute('data-cm-down'))
        if (idx < 0 || idx >= state.customMarketIds.length - 1) return
        var tmp = state.customMarketIds[idx + 1]
        state.customMarketIds[idx + 1] = state.customMarketIds[idx]
        state.customMarketIds[idx] = tmp
        updateSharePackInPlace()
      }
    })
    document.querySelectorAll('[data-cm-rem]').forEach(function (b) {
      b.onclick = function () {
        toggleCustomMarketItem(b.getAttribute('data-cm-rem'))
      }
    })
    var expBtn = document.getElementById('btnExportMarketplaceJson')
    if (expBtn) {
      expBtn.onclick = function () {
        var sel = state.customMarketIds.map(findEntry).filter(Boolean)
        var titleIn = document.getElementById('sharePackTitleInput')
        var ownerIn = document.getElementById('sharePackOwnerInput')
        var descIn = document.getElementById('sharePackDescInput')
        var doc = buildMarketplaceManifestJson(
          sel,
          (titleIn && titleIn.value) || state.sharedPackTitle,
          (ownerIn && ownerIn.value) || state.sharedPackOwner,
          (descIn && descIn.value) || state.sharedPackDesc
        )
        triggerBlobDownload(JSON.stringify(doc, null, 2) + '\n', 'marketplace.json', 'application/json')
        showToast(isZh ? '已导出 marketplace.json' : 'Exported marketplace.json')
      }
    }
    var toPolBtn = document.getElementById('btnCustomMarketToPolicy')
    if (toPolBtn) {
      toPolBtn.onclick = function () {
        var titleIn = document.getElementById('sharePackTitleInput')
        var pname = (titleIn && titleIn.value) || state.sharedPackTitle || (isZh ? '自定义市场基线' : 'Custom Market Baseline')
        state.policyDraft = seedPolicyFromPluginIds(state.customMarketIds, ensurePolicyDraft(), pname, state.locale)
        state.policyTouched = true
        navigateTo('policy', 'policy')
      }
    }
    var saveBtn = document.getElementById('btnSaveSharePack')
    if (saveBtn) {
      saveBtn.onclick = function () {
        if (state.savingPack) return
        var sel = state.customMarketIds.map(findEntry).filter(Boolean)
        if (sel.length === 0) return
        if (!state.user) {
          handleToolBayLogin()
          return
        }
        var titleIn = document.getElementById('sharePackTitleInput')
        var descIn = document.getElementById('sharePackDescInput')
        var title = ((titleIn && titleIn.value) || state.sharedPackTitle || (isZh ? '团队自定义插件市场' : 'Custom Team Marketplace')).trim()
        var desc = ((descIn && descIn.value) || state.sharedPackDesc || '').trim()
        state.sharedPackTitle = title
        state.sharedPackDesc = desc

        if (!hasToolBayTable()) {
          copyText(encodePackUrl(state.customMarketIds))
          showToast(isZh ? '当前离线，已复制 #pack= 链接' : 'Offline: copied #pack= link')
          return
        }
        var packId = state.editingPackSlug || sanitizeSafeId(title, 'collection') + '-' + Math.random().toString(36).slice(2, 6)
        var payload = {
          packId: packId,
          title: title,
          description: desc,
          pluginIds: sel.map(function (e) {
            return e.id
          }),
          ownerId: state.user.id,
          ownerName: state.user.name || state.user.email || state.user.id,
          updatedAt: new Date().toISOString()
        }
        state.savingPack = true
        renderApp()
        var op = state.editingPackRowId ? window.ToolBay.table('shared_packs').update(state.editingPackRowId, payload) : window.ToolBay.table('shared_packs').add(payload)
        Promise.resolve(op)
          .then(function (res) {
            if (!state.editingPackRowId && res && res.id) {
              state.editingPackRowId = String(res.id)
            }
            state.editingPackSlug = packId
            var shareUrl = encodePackSlugUrl(packId, 'collection')
            copyText(shareUrl)
            showToast(isZh ? '已保存并复制 ?collection= 链接' : 'Published & copied ?collection= link')
            return refreshSharedPacksList()
          })
          .catch(function (err) {
            showToast((err && err.message) || (isZh ? '保存失败' : 'Failed to save'))
          })
          .finally(function () {
            state.savingPack = false
            renderApp()
          })
      }
    }

    var cancelBtn = document.getElementById('btnCancelEditPack')
    if (cancelBtn) {
      cancelBtn.onclick = function () {
        state.editingPackRowId = ''
        state.editingPackSlug = ''
        state.sharedPackTitle = ''
        state.sharedPackDesc = ''
        renderApp()
      }
    }

    var msgBtn = document.getElementById('btnCopyShareMsg')
    if (msgBtn) {
      msgBtn.onclick = function () {
        var sel = state.customMarketIds.map(findEntry).filter(Boolean)
        if (sel.length === 0) return
        var titleIn = document.getElementById('sharePackTitleInput')
        var overrideUrl = state.editingPackSlug ? encodePackSlugUrl(state.editingPackSlug, 'collection') : ''
        copyText(buildShareMessage(sel, state.locale, titleIn ? titleIn.value : state.sharedPackTitle, overrideUrl)).then(function (ok) {
          showToast(ok ? (isZh ? '已复制完整分享卡片' : 'Copied share card') : t('copyFailedToast'))
        })
      }
    }
  }

  function updateGitPreviewBox() {
    var box = document.getElementById('gitPreviewBox')
    if (box) box.innerHTML = renderGitPreviewHtml()
  }

  function resetGitLookupState() {
    state.gitLookupState = { status: 'idle', messageKey: '', rawMessage: '', stars: 0, desc: '', fullName: '' }
  }

  function triggerGithubRepoLookup(rawUrl, isManual) {
    var expectedUrl = String(rawUrl || '').trim()
    var parsed = parseRepoUrl(expectedUrl)
    if (!parsed.valid || parsed.isArchive) {
      resetGitLookupState()
      updateGitPreviewBox()
      if (isManual) showToast(t('gitLookupInvalid'))
      return
    }
    if (!/github\.com$/i.test(parsed.host)) {
      state.gitLookupState = { status: isManual ? 'nonGithub' : 'idle', messageKey: isManual ? 'gitLookupNonGithub' : '', rawMessage: '', stars: 0, desc: '', fullName: '' }
      updateGitPreviewBox()
      if (isManual) showToast(t('gitLookupNonGithub'))
      return
    }
    if (!hasToolBayProxy()) {
      if (isManual) {
        state.gitLookupState = { status: 'proxyUnavailable', messageKey: 'gitLookupProxyUnavailable', rawMessage: '', stars: 0, desc: '', fullName: '' }
        updateGitPreviewBox()
        showToast(t('gitLookupProxyUnavailableToast'))
      }
      return
    }
    state.gitLookupState = { status: 'loading', messageKey: 'gitLookupLoading', rawMessage: '', stars: 0, desc: '', fullName: '' }
    updateGitPreviewBox()
    Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo))
      .then(function (repoMeta) {
        if (state.gitUrl.trim() !== expectedUrl) return
        if (!repoMeta || !repoMeta.full_name) {
          state.gitLookupState = { status: 'error', messageKey: 'gitLookup404', rawMessage: '', stars: 0, desc: '', fullName: '' }
        } else {
          state.gitLookupState = {
            status: 'ok',
            messageKey: '',
            rawMessage: '',
            stars: Number(repoMeta.stargazers_count) || 0,
            desc: String(repoMeta.description || '').trim(),
            fullName: String(repoMeta.full_name)
          }
        }
        if (state.view === 'share' && state.nav === 'author-publish') updateGitPreviewBox()
      })
      .catch(function (err) {
        if (state.gitUrl.trim() !== expectedUrl) return
        var msg = (err && err.message) || ''
        var is404 = (err && err.status === 404) || /\b404\b|not found/i.test(String(msg))
        state.gitLookupState = {
          status: 'error',
          messageKey: is404 ? 'gitLookup404' : 'gitLookupFailed',
          rawMessage: String(msg || ''),
          stars: 0,
          desc: '',
          fullName: ''
        }
        if (state.view === 'share' && state.nav === 'author-publish') updateGitPreviewBox()
      })
  }

  function bindShareEvents() {
    var isZh = state.locale !== 'en'
    document.querySelectorAll('[data-shnav]').forEach(function (b) {
      b.onclick = function () {
        navigateTo(b.getAttribute('data-shnav'), 'share')
      }
    })
    var shLogin = document.getElementById('btnShareInlineLogin')
    if (shLogin) shLogin.onclick = handleToolBayLogin

    if (state.nav === 'custom-plugin') {
      document.querySelectorAll('[data-copy-txt]').forEach(function (btn) {
        btn.onclick = function () {
          copyText(btn.getAttribute('data-copy-txt')).then(function (ok) {
            showToast(ok ? t('copiedToast') : t('copyFailedToast'))
          })
        }
      })
      document.querySelectorAll('[data-zb-rem]').forEach(function (btn) {
        btn.onclick = function () {
          state.customPluginBasket.splice(Number(btn.getAttribute('data-zb-rem')), 1)
          state.zipBuilderDraft.built = null
          renderApp()
        }
      })
      var clrBsk = document.getElementById('btnZbClearBasket')
      if (clrBsk) {
        clrBsk.onclick = function () {
          state.customPluginBasket = []
          state.zipBuilderDraft.built = null
          renderApp()
        }
      }
      var qaBtn = document.getElementById('btnZbQuickAdd')
      if (qaBtn) {
        qaBtn.onclick = function () {
          var sel = document.getElementById('zbQuickAddSel')
          var comp = sel && componentsById[sel.value]
          if (comp) toggleComponentInBasket(comp)
        }
      }
      ;[
        ['zpPluginId', 'pluginId'],
        ['zpVersion', 'version'],
        ['zpAuthor', 'author'],
        ['zpChangelog', 'changelog'],
        ['zpDesc', 'description']
      ].forEach(function (pair) {
        var el = document.getElementById(pair[0])
        if (el) {
          el.oninput = function () {
            state.zipBuilderDraft[pair[1]] = el.value
          }
        }
      })
      var buildBtn = document.getElementById('btnBuildStandardZip')
      if (buildBtn) {
        buildBtn.onclick = function () {
          var zb = state.zipBuilderDraft
          var pid = String(zb.pluginId || '')
            .trim()
            .toLowerCase()
          var ver = validateVersionStr(zb.version)
          if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(pid) || pid.indexOf('..') !== -1) {
            zb.error = isZh ? 'pluginId 须以小写字母/数字开头且不含 .. (1–64 字符)' : 'Invalid pluginId (no ..)'
            renderApp()
            return
          }
          if (!ver) {
            zb.error = isZh ? '请输入合法版本号' : 'Invalid version'
            renderApp()
            return
          }
          zb.building = true
          zb.error = ''
          renderApp()
          buildStandardPluginZip(zb, state.customPluginBasket)
            .then(function (res) {
              zb.built = res
              zb.error = ''
              showToast(isZh ? '已生成标准插件 .zip' : 'Built standard plugin .zip')
            })
            .catch(function (err) {
              zb.built = null
              zb.error = (err && err.message) || 'Build failed'
            })
            .finally(function () {
              zb.building = false
              renderApp()
            })
        }
      }
      var dlZip = document.getElementById('btnDownloadBuiltZip')
      if (dlZip) {
        dlZip.onclick = function () {
          var built = state.zipBuilderDraft.built
          if (!built) return
          triggerBlobDownload(built.bytes, built.fileName, 'application/zip')
        }
      }
      var pubZip = document.getElementById('btnPublishBuiltZip')
      if (pubZip) {
        pubZip.onclick = function () {
          var zb = state.zipBuilderDraft
          if (!zb.built || zb.uploading) return
          if (!state.user) {
            handleToolBayLogin()
            return
          }
          var blobFile = new File([zb.built.bytes], zb.built.fileName, { type: 'application/zip' })
          zb.uploading = true
          renderApp()
          Promise.resolve(
            window.ToolBay.blobs.upload(blobFile, {
              packageId: zb.built.pluginId,
              version: zb.built.version,
              changelog: (zb.changelog || '').trim(),
              description: (zb.description || '').trim()
            })
          )
            .then(function () {
              showToast(isZh ? '已发布到 ToolBay.blobs！' : 'Published to ToolBay.blobs!')
              loadHostedBlobs()
            })
            .catch(function (err) {
              showToast(t('zipUploadError', { err: (err && err.message) || String(err) }))
            })
            .finally(function () {
              zb.uploading = false
              renderApp()
            })
        }
      }
      return
    }

    if (state.nav === 'author-publish') {
      if (!state.user) return
      document.querySelectorAll('[data-copy-txt]').forEach(function (btn) {
        btn.onclick = function () {
          copyText(btn.getAttribute('data-copy-txt')).then(function (ok) {
            showToast(ok ? t('copiedToast') : t('copyFailedToast'))
          })
        }
      })
      var gitUrlEl = document.getElementById('gitUrlIn')
      if (gitUrlEl) {
        gitUrlEl.oninput = function () {
          state.gitUrl = gitUrlEl.value
          resetGitLookupState()
          if (ghTimer) clearTimeout(ghTimer)
          var box = document.getElementById('gitPreviewBox')
          if (box) box.innerHTML = renderGitPreviewHtml()
          var rawVal = state.gitUrl.trim()
          var parsed = parseRepoUrl(rawVal)
          if (parsed.valid && !parsed.isArchive && /github\.com$/i.test(parsed.host)) {
            ghTimer = setTimeout(function () {
              triggerGithubRepoLookup(rawVal, false)
            }, 350)
          }
        }
      }
      var lookupBtn = document.getElementById('btnGitLookup')
      if (lookupBtn) {
        lookupBtn.onclick = function () {
          if (ghTimer) clearTimeout(ghTimer)
          triggerGithubRepoLookup(state.gitUrl, true)
        }
      }
      var gitReasonEl = document.getElementById('gitReasonIn')
      if (gitReasonEl) {
        gitReasonEl.oninput = function (ev) {
          state.gitReason = ev.target.value
        }
      }
      var gitContactEl = document.getElementById('gitContactIn')
      if (gitContactEl) {
        gitContactEl.oninput = function (ev) {
          state.gitContact = ev.target.value
        }
      }
      var gitForm = document.getElementById('gitSubmitForm')
      if (gitForm) {
        gitForm.onsubmit = function (ev) {
          ev.preventDefault()
          if (state.gitSubmitting) return
          var validUrl = validateHttpsUrl(state.gitUrl)
          if (!validUrl) {
            showToast(t('gitLookupInvalidUrl'))
            return
          }
          if (!state.gitReason.trim()) {
            showToast(isZh ? '请填写一句话推荐理由' : 'Enter recommendation rationale')
            return
          }
          var canon = canonicalUrl(validUrl)
          var dup = entries.find(function (e) {
            return canonicalUrl(e.sourceUrl || e.repoUrl) === canon
          })
          if (dup) {
            showToast((isZh ? '该插件已在目录中：' : 'Already in catalog: ') + dup.name)
            return
          }
          var parsed = parseRepoUrl(validUrl)
          var st = state.gitLookupState || {}
          var payload = {
            ownerId: state.user.id,
            ownerName: state.user.name || state.user.email || state.user.id,
            ownerEmail: state.user.email || '',
            submissionType: 'recommend',
            repoUrl: validUrl,
            canonicalUrl: canon,
            owner: (parsed && parsed.owner) || '',
            repo: (parsed && parsed.repo) || '',
            packageId: (parsed && parsed.pluginId) || '',
            stars: Number(st.stars) || 0,
            upstreamDescription: st.desc || '',
            reason: state.gitReason.trim(),
            contact: state.gitContact.trim() || state.user.email || '',
            status: 'pending',
            reviewNote: '',
            submittedAt: new Date().toISOString()
          }
          safeTrack('submit_plugin', { mode: 'recommend' })
          if (hasToolBayTable()) {
            state.gitSubmitting = true
            renderApp()
            Promise.resolve(window.ToolBay.table('submissions').add(payload))
              .then(function () {
                showToast(isZh ? '已提交给管理员审核！' : 'Submitted for admin review!')
                state.gitUrl = ''
                state.gitReason = ''
                resetGitLookupState()
                return refreshSubmissionsList()
              })
              .catch(function (err) {
                showToast((err && err.message) || (isZh ? '提交失败，请重试' : 'Submission failed'))
              })
              .finally(function () {
                state.gitSubmitting = false
                renderApp()
              })
          } else {
            copyText(JSON.stringify(payload, null, 2)).then(function () {
              showToast(isZh ? '当前为本地预览，已复制推荐内容 JSON' : 'Copied submission JSON')
            })
          }
        }
      }
      var dz = document.getElementById('zipDropzone')
      var handleArchivePick = function (picked) {
        if (!picked) return
        state.creatorDraft.file = picked
        state.creatorDraft.isSample = false
        state.creatorDraft.inspectError = ''
        state.creatorDraft.inspectErrorKey = ''
        if (!state.creatorDraft.packageIdManuallyEdited) {
          state.creatorDraft.packageId = sanitizeSafeId(picked.name.replace(/\.(zip|tar\.gz|tgz|tar)$/i, ''), 'my-plugin')
        }
        inspectArchiveFile(picked)
          .then(function (res) {
            state.creatorDraft.inspection = res
            state.creatorDraft.inspectError = ''
            state.creatorDraft.inspectErrorKey = ''
            renderApp()
          })
          .catch(function (err) {
            state.creatorDraft.inspection = null
            state.creatorDraft.inspectErrorKey = (err && err.errorKey) || 'archiveErrGeneric'
            state.creatorDraft.inspectError = (err && err.message) || t('archiveErrGeneric')
            renderApp()
          })
      }
      if (dz) {
        dz.ondragover = function (ev) {
          ev.preventDefault()
          dz.classList.add('dragover')
        }
        dz.ondragleave = function () {
          dz.classList.remove('dragover')
        }
        dz.ondrop = function (ev) {
          ev.preventDefault()
          dz.classList.remove('dragover')
          if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) handleArchivePick(ev.dataTransfer.files[0])
        }
      }
      var fIn = document.getElementById('creatorZipFile')
      if (fIn) {
        fIn.onchange = function () {
          if (fIn.files && fIn.files[0]) handleArchivePick(fIn.files[0])
        }
      }
      var sampBtn = document.getElementById('btnSampleZip')
      if (sampBtn) {
        sampBtn.onclick = function () {
          createSampleZipInspection()
            .then(function (res) {
              state.creatorDraft.file = null
              state.creatorDraft.isSample = true
              state.creatorDraft.inspection = res
              state.creatorDraft.inspectError = ''
              state.creatorDraft.inspectErrorKey = ''
              if (!state.creatorDraft.packageIdManuallyEdited && !state.creatorDraft.packageId) {
                state.creatorDraft.packageId = 'team-ops-pack'
              }
              renderApp()
            })
            .catch(function (err) {
              state.creatorDraft.inspection = null
              state.creatorDraft.inspectErrorKey = (err && err.errorKey) || 'archiveErrGeneric'
              state.creatorDraft.inspectError = (err && err.message) || t('archiveErrGeneric')
              renderApp()
            })
        }
      }
      document.querySelectorAll('.pick-pkg-btn').forEach(function (b) {
        b.onclick = function () {
          state.creatorDraft.packageId = b.getAttribute('data-pkg') || ''
          state.creatorDraft.packageIdManuallyEdited = true
          renderApp()
        }
      })
      document.querySelectorAll('.ver-del-btn').forEach(function (b) {
        b.onclick = function () {
          var pkg = b.getAttribute('data-pkg') || ''
          var ver = b.getAttribute('data-ver') || ''
          if (!pkg || !ver || !window.confirm(t('zipDeleteConfirm', { pkg: pkg, ver: ver }))) return
          Promise.resolve(window.ToolBay.blobs.remove(pkg, ver))
            .then(function () {
              showToast(t('zipDeletedToast', { pkg: pkg, ver: ver }))
              loadHostedBlobs()
            })
            .catch(function (err) {
              showToast(t('zipDeleteError', { err: (err && err.message) || String(err) }))
            })
        }
      })
      ;[
        ['crPkgIn', 'packageId'],
        ['crVerIn', 'version'],
        ['crDescIn', 'description'],
        ['crLogIn', 'changelog']
      ].forEach(function (pair) {
        var el = document.getElementById(pair[0])
        if (el) {
          el.oninput = function () {
            state.creatorDraft[pair[1]] = el.value
            if (pair[1] === 'packageId') state.creatorDraft.packageIdManuallyEdited = true
          }
        }
      })
      var upForm = document.getElementById('creatorUploadForm')
      if (upForm) {
        upForm.onsubmit = function (ev) {
          ev.preventDefault()
          if (state.creatorUploading) return
          var pkgId = (state.creatorDraft.packageId || '').trim().toLowerCase()
          var ver = validateVersionStr(state.creatorDraft.version)
          if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(pkgId)) {
            showToast(isZh ? 'packageId 仅支持小写字母开头，1–64 字符' : 'Invalid packageId')
            return
          }
          if (!ver) {
            showToast(isZh ? '请输入合法版本号' : 'Invalid version')
            return
          }
          if (!state.creatorDraft.file || state.creatorDraft.isSample) {
            showToast(isZh ? '请先选择一个本地 .zip 压缩包' : 'Choose a real .zip file first')
            return
          }
          if (state.creatorDraft.inspection && state.creatorDraft.inspection.unsafePath) {
            showToast(isZh ? '压缩包存在不安全路径' : 'Unsafe archive path')
            return
          }
          state.creatorUploading = true
          renderApp()
          Promise.resolve(
            window.ToolBay.blobs.upload(state.creatorDraft.file, {
              packageId: pkgId,
              version: ver,
              changelog: (state.creatorDraft.changelog || '').trim(),
              description: (state.creatorDraft.description || '').trim()
            })
          )
            .then(function () {
              showToast(isZh ? '已发布到托管压缩包库！' : 'Published to hosted archive library!')
              loadHostedBlobs()
            })
            .catch(function (err) {
              showToast(t('zipUploadError', { err: (err && err.message) || String(err) }))
            })
            .finally(function () {
              state.creatorUploading = false
              renderApp()
            })
        }
      }
      return
    }

    // custom-markets
    var tIn = document.getElementById('sharePackTitleInput')
    if (tIn) {
      tIn.oninput = function (ev) {
        state.sharedPackTitle = ev.target.value
        var prev = document.getElementById('sharePackPreviewArea')
        if (prev) {
          prev.innerHTML = renderSharePackPreviewHtml()
          bindSharePackActionButtons()
        }
      }
    }
    var oIn = document.getElementById('sharePackOwnerInput')
    if (oIn) {
      oIn.oninput = function (ev) {
        state.sharedPackOwner = ev.target.value
      }
    }
    var descIn = document.getElementById('sharePackDescInput')
    if (descIn) {
      descIn.oninput = function () {
        state.sharedPackDesc = descIn.value
      }
    }
    var shSearch = document.getElementById('sharePackSearch')
    if (shSearch) {
      shSearch.oninput = function () {
        state.sharePackQuery = shSearch.value
        var cl = document.getElementById('sharePackChecklist')
        if (cl) {
          cl.innerHTML = renderSharePackChecklistHtml()
          bindSharePackCheckboxes()
        }
      }
    }
    var shOnly = document.getElementById('shareOnlySelected')
    if (shOnly) {
      shOnly.onchange = function () {
        state.shareOnlySelected = shOnly.checked
        var cl = document.getElementById('sharePackChecklist')
        if (cl) {
          cl.innerHTML = renderSharePackChecklistHtml()
          bindSharePackCheckboxes()
        }
      }
    }
    bindSharePackCheckboxes()
    bindSharePackActionButtons()

    document.querySelectorAll('[data-edit-pack]').forEach(function (btn) {
      btn.onclick = function () {
        if (!state.user) return
        var rowId = btn.getAttribute('data-edit-pack')
        var row = state.sharedPacks.find(function (r) {
          return String(r.id) === String(rowId)
        })
        if (!row || !row.data) return
        state.editingPackRowId = String(row.id)
        state.editingPackSlug = row.data.packId || String(row.id)
        state.sharedPackTitle = row.data.title || ''
        state.sharedPackDesc = row.data.description || ''
        state.customMarketIds = Array.isArray(row.data.pluginIds) ? row.data.pluginIds.slice() : []
        state.loadoutIds = state.customMarketIds.slice()
        pruneLoadoutIds()
        renderApp()
        scrollPageTop()
      }
    })
    document.querySelectorAll('[data-copy-pack]').forEach(function (btn) {
      btn.onclick = function () {
        copyText(encodePackSlugUrl(btn.getAttribute('data-copy-pack'), 'collection')).then(function (ok) {
          showToast(ok ? t('copiedShareLinkToast') : t('copyFailedToast'))
        })
      }
    })
    document.querySelectorAll('[data-del-pack]').forEach(function (btn) {
      btn.onclick = function () {
        if (!state.user) return
        var rowId = btn.getAttribute('data-del-pack')
        if (!rowId || !hasToolBayTable()) return
        if (!window.confirm(isZh ? '确认删除该自定义市场？' : 'Delete this custom market?')) return
        Promise.resolve(window.ToolBay.table('shared_packs').remove(rowId))
          .then(function () {
            if (state.editingPackRowId === rowId) {
              state.editingPackRowId = ''
              state.editingPackSlug = ''
            }
            showToast(isZh ? '已删除' : 'Deleted')
            return refreshSharedPacksList()
          })
          .then(function () {
            renderApp()
          })
          .catch(function (err) {
            showToast((err && err.message) || 'Delete failed')
          })
      }
    })
  }

  /* Governance Event Bindings */
  function nextUniqueSourceId(draft, base) {
    var existing = {}
    ;(draft.managedSources || []).forEach(function (s) {
      existing[s.id] = true
    })
    var n = 1
    while (existing[base + '-' + n]) n += 1
    return base + '-' + n
  }

  function cascadeRenameSourceId(draft, oldId, newId) {
    if (!oldId || !newId || oldId === newId) return
    ;(draft.required || []).forEach(function (r) {
      if (r.sourceId === oldId) r.sourceId = newId
    })
    ;(draft.recommended || []).forEach(function (r) {
      if (r.sourceId === oldId) r.sourceId = newId
    })
    ;(draft.managedPresets || []).forEach(function (p) {
      if (!Array.isArray(p.plugins)) return
      var dedup = []
      p.plugins.forEach(function (ref) {
        var slash = ref.indexOf('/')
        var mapped = slash > 0 && ref.slice(0, slash) === oldId ? newId + '/' + ref.slice(slash + 1) : ref
        if (dedup.indexOf(mapped) === -1) dedup.push(mapped)
      })
      p.plugins = dedup
    })
  }

  function cascadeRemoveSourceId(draft, removedId) {
    if (!removedId) return
    draft.required = (draft.required || []).filter(function (r) {
      return r.sourceId !== removedId
    })
    draft.recommended = (draft.recommended || []).filter(function (r) {
      return r.sourceId !== removedId
    })
    ;(draft.managedPresets || []).forEach(function (p) {
      if (!Array.isArray(p.plugins)) return
      p.plugins = p.plugins.filter(function (ref) {
        var slash = ref.indexOf('/')
        return slash <= 0 || ref.slice(0, slash) !== removedId
      })
    })
  }

  function bindPolicyCatalogButtons(draft) {
    document.querySelectorAll('[data-pol-assign]').forEach(function (b) {
      b.onclick = function () {
        var entry = findEntry(b.getAttribute('data-id'))
        if (!entry) return
        var targetRole = b.getAttribute('data-pol-assign')
        var ref = resolvePluginSourceRef(entry)
        var currentlyReq = (draft.required || []).some(function (r) {
          return r.sourceId + '/' + r.pluginId === ref.key
        })
        var currentlyRec = (draft.recommended || []).some(function (r) {
          return r.sourceId + '/' + r.pluginId === ref.key
        })
        if ((targetRole === 'required' && currentlyReq) || (targetRole === 'recommended' && currentlyRec)) {
          assignPolicyStatus(entry, 'none')
        } else {
          assignPolicyStatus(entry, targetRole)
        }
        renderApp()
      }
    })
  }

  function recordLocalPolicySnapshot(draft, doc, statusLabel) {
    var snap = {
      versionId: 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      revision: doc.revision || todayRevision(),
      status: statusLabel || 'snapshot',
      savedAt: new Date().toISOString(),
      author: (state.user && (state.user.name || state.user.email || state.user.id)) || 'local',
      draft: JSON.parse(JSON.stringify(draft)),
      policyDocument: JSON.parse(JSON.stringify(doc))
    }
    state.policySnapshots = [snap].concat(state.policySnapshots || []).slice(0, 20)
    state.selectedDiffVersionId = snap.versionId
    return snap
  }

  function savePolicyRecord(targetStatus) {
    if (!state.user || state.savingPolicy) return
    var isZh = state.locale !== 'en'
    var draft = ensurePolicyDraft()
    var doc = buildEnterprisePolicyDocument(draft)
    if (state.editingPolicyRowId) {
      var existingPol = (state.teamPolicies || []).find(function (r) {
        return String(r.id) === String(state.editingPolicyRowId)
      })
      if (existingPol && existingPol.data && existingPol.data.ownerId !== state.user.id && !isAdmin()) {
        showToast(isZh ? '无权修改他人的团队策略' : 'Permission denied')
        return
      }
    }
    var linkCheck = validateHostedPolicyUrl(state.policyLinkUrl)
    if (!linkCheck.ok) {
      showToast(isZh ? '托管 JSON URL 不合法（请移除引号、空格或危险字符）' : 'Invalid hosted JSON URL')
      return
    }
    if (targetStatus === 'published') {
      var val = validatePolicyDocument(doc, draft, state.locale)
      if (!val.ok) {
        showToast(val.errors[0] || (isZh ? '策略校验未通过' : 'Policy validation failed'))
        return
      }
    }
    recordLocalPolicySnapshot(draft, doc, targetStatus)
    if (!hasToolBayTable()) {
      showToast(isZh ? '当前离线，已记录本地版本快照' : 'Offline: saved local snapshot')
      renderApp()
      return
    }
    var policyId = state.editingPolicySlug || sanitizeSafeId(doc.orgId || doc.orgName || 'team-policy', 'team-policy') + '-' + Math.random().toString(36).slice(2, 6)
    var nextStatus = targetStatus === 'published' ? 'published' : 'draft'
    var cleanHostedUrl = linkCheck.empty || /[?&]policy=/i.test(linkCheck.url) ? '' : linkCheck.url
    var payload = {
      policyId: policyId,
      orgId: doc.orgId || '',
      orgName: doc.orgName || '',
      revision: doc.revision || todayRevision(),
      status: nextStatus,
      draft: JSON.parse(JSON.stringify(draft)),
      policyDocument: doc,
      versions: (state.policySnapshots || []).slice(0, 15),
      pubkey: state.policyPubkey.trim(),
      policyLinkUrl: cleanHostedUrl,
      ownerId: state.user.id,
      ownerName: state.user.name || state.user.email || state.user.id,
      updatedAt: new Date().toISOString()
    }
    state.savingPolicy = true
    renderApp()
    var op = state.editingPolicyRowId ? window.ToolBay.table('team_policies').update(state.editingPolicyRowId, payload) : window.ToolBay.table('team_policies').add(payload)
    Promise.resolve(op)
      .then(function (res) {
        if (!state.editingPolicyRowId && res && res.id) {
          state.editingPolicyRowId = String(res.id)
        }
        state.editingPolicySlug = policyId
        state.editingPolicyStatus = nextStatus
        if (nextStatus === 'published') {
          copyText(encodePolicySlugUrl(policyId))
          showToast(isZh ? '已发布到云端并复制 ?policy= 链接' : 'Published & copied ?policy= link')
        } else {
          showToast(isZh ? '草稿与版本快照已保存' : 'Draft & version snapshot saved')
        }
        return refreshTeamPoliciesList()
      })
      .catch(function (err) {
        showToast((err && err.message) || (isZh ? '保存失败' : 'Save failed'))
      })
      .finally(function () {
        state.savingPolicy = false
        renderApp()
      })
  }

  function downloadPolicyJsonDoc(doc) {
    triggerBlobDownload(JSON.stringify(doc, null, 2) + '\n', 'managed-policy.json', 'application/json')
    safeTrack('policy_export', { mode: 'download', orgId: doc.orgId })
  }

  function bindPolicyEvents() {
    var isZh = state.locale !== 'en'

    if (state.policyDeepSlug) {
      var backBtn = document.getElementById('btnPolReceiverBack')
      if (backBtn) {
        backBtn.onclick = function () {
          state.policyDeepSlug = ''
          state.policyDeepRecord = null
          state.view = 'market'
          state.nav = 'plugins'
          try {
            window.history.replaceState(null, '', window.location.pathname)
          } catch (_err) {}
          renderApp()
        }
      }
      var rec = state.policyDeepRecord
      if (rec && rec.policyDocument) {
        var doc = rec.policyDocument
        var recVal = validatePolicyDocument(doc, rec.draft || null, state.locale)
        var rawHosted = rec.policyLinkUrl && !/[?&]policy=/i.test(rec.policyLinkUrl) ? rec.policyLinkUrl : ''
        var deepLinkUrl = rawHosted || 'https://YOUR-HOST.example.com/dsh/managed-policy.json'
        var deepLink = buildPolicyDeepLink(deepLinkUrl, rec.pubkey || '', doc.orgName)
        var mdm = buildMdmCommands(doc, rawHosted)
        var recDl = document.getElementById('btnRecDownload')
        if (recDl) {
          recDl.onclick = function () {
            if (!recVal.ok) return
            downloadPolicyJsonDoc(doc)
          }
        }
        var recCopy = document.getElementById('btnRecCopyLink')
        if (recCopy) {
          recCopy.onclick = function () {
            if (!recVal.ok || !mdm.valid || mdm.usingPlaceholder) return
            copyText(deepLink).then(function (ok) {
              showToast(ok ? t('copiedToast') : t('copyFailedToast'))
            })
          }
        }
        var recApply = document.getElementById('btnRecApplyHost')
        if (recApply) {
          recApply.onclick = function () {
            if (!recVal.ok || !isEmbedDsh || !hasParentWindow) return
            window.parent.postMessage({ type: 'dsh-market:policy', policy: doc, url: rawHosted || undefined, pubkey: rec.pubkey || undefined }, '*')
            showToast(isZh ? '团队策略已发送至 DSH，请在客户端确认绑定' : 'Policy sent to DSH host')
          }
        }
        document.querySelectorAll('[data-os]').forEach(function (b) {
          b.onclick = function () {
            state.mdmOs = b.getAttribute('data-os')
            renderApp()
          }
        })
        var recMdm = document.getElementById('btnRecCopyMdm')
        if (recMdm) {
          recMdm.onclick = function () {
            if (!recVal.ok || !mdm.valid) return
            copyText(mdm[state.mdmOs]).then(function (ok) {
              showToast(ok ? t('copiedToast') : t('copyFailedToast'))
            })
          }
        }
      }
      return
    }

    var draft = ensurePolicyDraft()

    document.querySelectorAll('[data-govtab]').forEach(function (b) {
      b.onclick = function () {
        state.govTab = b.getAttribute('data-govtab') || 'groups'
        renderApp()
        scrollPageTop()
      }
    })

    var loadSaved = document.getElementById('polLoadSavedSel')
    if (loadSaved) {
      loadSaved.onchange = function () {
        var rowId = loadSaved.value
        if (!rowId) return
        var row = state.teamPolicies.find(function (r) {
          return String(r.id) === String(rowId)
        })
        if (!row || !row.data) return
        var d = row.data
        state.editingPolicyRowId = String(row.id)
        state.editingPolicySlug = d.policyId || String(row.id)
        state.editingPolicyStatus = d.status || 'draft'
        state.policyDraft = ensureDraftV2Defaults(JSON.parse(JSON.stringify(d.draft || createBlankPolicyDraft(state.locale))), state.locale)
        state.policySnapshots = Array.isArray(d.versions) ? d.versions.slice() : []
        state.selectedDiffVersionId = state.policySnapshots[0] ? state.policySnapshots[0].versionId : ''
        state.policyOrgTouched = true
        state.policyTouched = true
        state.policyPubkey = d.pubkey || ''
        state.policyLinkUrl = d.policyLinkUrl && !/[?&]policy=/i.test(d.policyLinkUrl) ? d.policyLinkUrl : ''
        renderApp()
      }
    }

    if (state.govTab === 'groups') {
      document.querySelectorAll('[data-tpl]').forEach(function (b) {
        b.onclick = function () {
          state.activeTemplateId = b.getAttribute('data-tpl')
          state.policyTouched = false
          state.policyDraft = createPolicyDraftFromTemplate(state.activeTemplateId, state.locale, draft)
          renderApp()
        }
      })
      var impBtn = document.getElementById('btnPolImportLoadout')
      if (impBtn) {
        impBtn.onclick = function () {
          if (computeLoadoutMetrics(state.loadoutIds).count === 0) {
            showToast(isZh ? '我的方案为空' : 'Pack is empty')
            return
          }
          state.policyDraft = seedPolicyFromPluginIds(state.loadoutIds, draft, isZh ? '团队自定义组合基线' : 'Custom Pack Baseline', state.locale)
          state.policyTouched = true
          renderApp()
          showToast(isZh ? '已导入当前方案插件' : 'Imported pack into policy')
        }
      }
      document.getElementById('polOrgName').oninput = function (ev) {
        draft.orgName = ev.target.value
        state.policyOrgTouched = true
      }
      document.getElementById('polOrgId').oninput = function (ev) {
        draft.orgId = ev.target.value
        state.policyOrgTouched = true
      }
      document.getElementById('polRev').oninput = function (ev) {
        draft.revision = ev.target.value
        state.policyOrgTouched = true
      }
      document.getElementById('polChannel').onchange = function (ev) {
        draft.channel = ev.target.value
        state.policyTouched = true
      }
      document.getElementById('polSync').oninput = function (ev) {
        draft.syncIntervalMinutes = ev.target.value === '' ? '' : Number(ev.target.value)
        state.policyTouched = true
      }
      document.querySelectorAll('[data-pscope]').forEach(function (b) {
        b.onclick = function () {
          draft.policyScope = b.getAttribute('data-pscope') === 'group-based' ? 'group-based' : 'org-wide'
          state.policyTouched = true
          renderApp()
        }
      })

      if (draft.policyScope === 'group-based') {
        var moveGroupOrder = function (fromIdx, toIdx) {
          if (fromIdx < 0 || toIdx < 0 || fromIdx >= draft.groups.length - 1 || toIdx >= draft.groups.length - 1) return
          var item = draft.groups.splice(fromIdx, 1)[0]
          draft.groups.splice(toIdx, 0, item)
          state.policyTouched = true
          renderApp()
        }
        var dragSrcIdx = -1
        document.querySelectorAll('[data-sel-grp]').forEach(function (rowEl) {
          rowEl.onclick = function (ev) {
            if (ev.target.closest('button')) return
            draft.activeGroupId = rowEl.getAttribute('data-sel-grp')
            renderApp()
          }
          rowEl.ondragstart = function () {
            dragSrcIdx = Number(rowEl.getAttribute('data-grp-idx'))
          }
          rowEl.ondragover = function (ev) {
            ev.preventDefault()
          }
          rowEl.ondrop = function (ev) {
            ev.preventDefault()
            var destIdx = Number(rowEl.getAttribute('data-grp-idx'))
            if (dragSrcIdx >= 0 && destIdx >= 0 && dragSrcIdx !== destIdx) {
              moveGroupOrder(dragSrcIdx, destIdx)
            }
          }
        })
        document.querySelectorAll('[data-grp-up]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.stopPropagation()
            var idx = Number(b.getAttribute('data-grp-up'))
            moveGroupOrder(idx, idx - 1)
          }
        })
        document.querySelectorAll('[data-grp-down]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.stopPropagation()
            var idx = Number(b.getAttribute('data-grp-down'))
            moveGroupOrder(idx, idx + 1)
          }
        })
        document.querySelectorAll('[data-grp-del]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.stopPropagation()
            var idx = Number(b.getAttribute('data-grp-del'))
            if (draft.groups[idx] && !draft.groups[idx].isFallback) {
              draft.groups.splice(idx, 1)
              draft.activeGroupId = (draft.groups[0] && draft.groups[0].id) || ''
              state.policyTouched = true
              renderApp()
            }
          }
        })
        var newGrpIn = document.getElementById('polNewGrpIn')
        if (newGrpIn) {
          newGrpIn.oninput = function () {
            state.policyNewGroupName = newGrpIn.value
          }
        }
        var addGrpBtn = document.getElementById('btnPolAddGroup')
        if (addGrpBtn) {
          addGrpBtn.onclick = function () {
            var name = state.policyNewGroupName.trim()
            if (!name) return
            var gid = sanitizeSafeId(name, 'group') + '-' + Math.random().toString(36).slice(2, 5)
            var fallbackIdx = draft.groups.findIndex(function (g) {
              return g.isFallback
            })
            var newGrp = {
              id: gid,
              name: name,
              isFallback: false,
              channel: 'stable',
              allowUserSources: true,
              allowExternalHooks: false,
              allowExternalStdioMcp: false,
              strictPluginOnlyCustomization: false,
              requiredIds: [],
              recommendedIds: []
            }
            if (fallbackIdx !== -1) draft.groups.splice(fallbackIdx, 0, newGrp)
            else draft.groups.push(newGrp)
            draft.activeGroupId = gid
            state.policyNewGroupName = ''
            state.policyTouched = true
            renderApp()
          }
        }
        var activeGrp = (draft.groups || []).find(function (g) {
          return g.id === draft.activeGroupId
        })
        if (activeGrp) {
          var gName = document.getElementById('grpEditName')
          if (gName && !activeGrp.isFallback) {
            gName.oninput = function () {
              activeGrp.name = gName.value
              state.policyTouched = true
            }
          }
          var gChan = document.getElementById('grpEditChannel')
          if (gChan) {
            gChan.onchange = function () {
              activeGrp.channel = gChan.value === 'canary' ? 'canary' : 'stable'
              state.policyTouched = true
            }
          }
          document.querySelectorAll('.grp-bool-chk').forEach(function (chk) {
            chk.onchange = function () {
              activeGrp[chk.getAttribute('data-gfield')] = chk.checked
              state.policyTouched = true
            }
          })
          var gReq = document.getElementById('grpEditReq')
          if (gReq) {
            gReq.oninput = function () {
              activeGrp.requiredIds = gReq.value
                .split(',')
                .map(function (s) {
                  return s.trim()
                })
                .filter(Boolean)
              state.policyTouched = true
            }
          }
        }
      }
      return
    }

    if (state.govTab === 'guardrails') {
      document.getElementById('btnPolAddGit').onclick = function () {
        state.policyTouched = true
        draft.managedSources.push({
          id: nextUniqueSourceId(draft, 'intranet-git'),
          label: 'Team Git Repo',
          kind: 'git',
          url: 'https://git.internal.example.com/ai/plugins.git',
          branch: 'main',
          pinCommit: '',
          sha256: '',
          locked: true,
          autoUpdate: true
        })
        renderApp()
      }
      document.getElementById('btnPolAddZip').onclick = function () {
        state.policyTouched = true
        draft.managedSources.push({
          id: nextUniqueSourceId(draft, 'intranet-zip'),
          label: 'Team Zip Archive',
          kind: 'archive',
          url: 'https://intranet.example.com/ai/skills-pack.zip',
          branch: '',
          pinCommit: '',
          sha256: '',
          locked: true,
          autoUpdate: true
        })
        renderApp()
      }
      document.querySelectorAll('.pol-src-in').forEach(function (inp) {
        inp.oninput = function () {
          var s = draft.managedSources[Number(inp.getAttribute('data-sidx'))]
          if (!s) return
          state.policyTouched = true
          var field = inp.getAttribute('data-field')
          if (field === 'id') {
            var prevValidId = inp.getAttribute('data-prev-id') || s.id
            var nextId = inp.value
            s.id = nextId
            if (nextId.trim() && prevValidId && prevValidId !== nextId) {
              cascadeRenameSourceId(draft, prevValidId, nextId)
              inp.setAttribute('data-prev-id', nextId)
            }
          } else {
            s[field] = inp.value
          }
        }
      })
      document.querySelectorAll('.pol-src-locked').forEach(function (chk) {
        chk.onchange = function () {
          var s = draft.managedSources[Number(chk.getAttribute('data-sidx'))]
          if (s) {
            s.locked = chk.checked
            state.policyTouched = true
          }
        }
      })
      document.querySelectorAll('.pol-src-autoupdate').forEach(function (sel) {
        sel.onchange = function () {
          var s = draft.managedSources[Number(sel.getAttribute('data-sidx'))]
          if (!s) return
          if (sel.value === 'true') s.autoUpdate = true
          else if (sel.value === 'false') s.autoUpdate = false
          else delete s.autoUpdate
          state.policyTouched = true
        }
      })
      document.querySelectorAll('[data-del-src]').forEach(function (b) {
        b.onclick = function () {
          var idx = Number(b.getAttribute('data-del-src'))
          var removed = draft.managedSources[idx]
          draft.managedSources.splice(idx, 1)
          if (removed && removed.id) cascadeRemoveSourceId(draft, removed.id)
          state.policyTouched = true
          renderApp()
        }
      })

      var ps = document.getElementById('polSearchIn')
      if (ps) {
        ps.oninput = function () {
          state.policySearch = ps.value
          var listEl = document.getElementById('polCatalogList')
          if (listEl) {
            listEl.innerHTML = renderPolicyCatalogListHtml(draft)
            bindPolicyCatalogButtons(draft)
          }
          var cntEl = document.getElementById('polCatalogCount')
          if (cntEl) {
            var matchedLen = filterEntries({ query: state.policySearch }).length
            cntEl.textContent = t('polShowCount', { shown: matchedLen, total: entries.length })
          }
        }
      }
      bindPolicyCatalogButtons(draft)
      document.querySelectorAll('.pol-req-enf').forEach(function (chk) {
        chk.onchange = function () {
          var item = draft.required[Number(chk.getAttribute('data-ridx'))]
          if (item) {
            item.enforced = chk.checked
            state.policyTouched = true
          }
        }
      })
      document.querySelectorAll('[data-del-req]').forEach(function (b) {
        b.onclick = function () {
          draft.required.splice(Number(b.getAttribute('data-del-req')), 1)
          state.policyTouched = true
          renderApp()
        }
      })
      document.getElementById('polNewBlkPat').oninput = function (ev) {
        state.policyNewBlockPattern = ev.target.value
      }
      document.getElementById('polNewBlkReason').oninput = function (ev) {
        state.policyNewBlockReason = ev.target.value
      }
      document.getElementById('btnPolAddBlk').onclick = function () {
        var pat = state.policyNewBlockPattern.trim()
        if (!pat) return
        draft.blocked.push({ pattern: pat, reason: state.policyNewBlockReason.trim() })
        state.policyNewBlockPattern = ''
        state.policyNewBlockReason = ''
        state.policyTouched = true
        renderApp()
      }
      document.querySelectorAll('[data-del-blk]').forEach(function (b) {
        b.onclick = function () {
          draft.blocked.splice(Number(b.getAttribute('data-del-blk')), 1)
          state.policyTouched = true
          renderApp()
        }
      })

      var useStrict = document.getElementById('polUseStrictKnown')
      if (useStrict) {
        useStrict.onchange = function () {
          draft.governance.useStrictKnown = useStrict.checked
          state.policyTouched = true
        }
      }
      var mTarget = document.getElementById('polMatcherTarget')
      if (mTarget) {
        mTarget.onchange = function () {
          state.policyNewMatcherTarget = mTarget.value
        }
      }
      var mKind = document.getElementById('polMatcherKind')
      if (mKind) {
        mKind.onchange = function () {
          state.policyNewMatcherKind = mKind.value
        }
      }
      var mVal = document.getElementById('polMatcherVal')
      if (mVal) {
        mVal.oninput = function () {
          state.policyNewMatcherVal = mVal.value
        }
      }
      var addMatcherBtn = document.getElementById('btnPolAddMatcher')
      if (addMatcherBtn) {
        addMatcherBtn.onclick = function () {
          var kind = state.policyNewMatcherKind || 'github'
          var valStr = state.policyNewMatcherVal.trim()
          if (kind !== 'skills-dir' && !valStr) return
          var obj =
            kind === 'skills-dir'
              ? { source: 'skills-dir' }
              : kind === 'github'
                ? { source: 'github', repo: valStr }
                : kind === 'git' || kind === 'url' || kind === 'archive'
                  ? { source: kind, url: valStr }
                  : kind === 'file' || kind === 'directory'
                    ? { source: kind, path: valStr }
                    : kind === 'hostPattern'
                      ? { source: 'hostPattern', hostPattern: valStr }
                      : { source: 'pathPattern', pathPattern: valStr }
          var err = validateMatcherItem(obj, kind, isZh)
          if (err) {
            showToast(err)
            return
          }
          var targetKey = state.policyNewMatcherTarget === 'blockedMarketplaces' ? 'blockedMarketplaces' : 'strictKnownMarketplaces'
          draft.governance[targetKey] = (draft.governance[targetKey] || []).concat([obj])
          if (targetKey === 'strictKnownMarketplaces') draft.governance.useStrictKnown = true
          state.policyNewMatcherVal = ''
          state.policyTouched = true
          renderApp()
        }
      }
      document.querySelectorAll('[data-del-matcher]').forEach(function (b) {
        b.onclick = function () {
          var parts = b.getAttribute('data-del-matcher').split(':')
          var key = parts[0]
          var idx = Number(parts[1])
          if (Array.isArray(draft.governance[key])) {
            draft.governance[key].splice(idx, 1)
            state.policyTouched = true
            renderApp()
          }
        }
      })
      document.querySelectorAll('.pol-gov-chk').forEach(function (chk) {
        chk.onchange = function () {
          draft.governance[chk.getAttribute('data-gkey')] = chk.checked
          state.policyTouched = true
        }
      })
      var behSel = document.getElementById('polBehaviorSel')
      if (behSel) {
        behSel.onchange = function () {
          draft.governance.managedSourcesBehavior = behSel.value === 'first-wins' ? 'first-wins' : 'merge'
          state.policyTouched = true
        }
      }
      var ageIn = document.getElementById('polCacheAge')
      if (ageIn) {
        ageIn.oninput = function () {
          draft.governance.cacheMaxAgeHours = ageIn.value === '' ? '' : Number(ageIn.value)
          state.policyTouched = true
        }
      }
      var scAll = document.getElementById('polStrictCustAll')
      if (scAll) {
        scAll.onchange = function () {
          draft.governance.strictPluginOnlyCustomization = scAll.checked
          state.policyTouched = true
          renderApp()
        }
      }
      document.querySelectorAll('.pol-strict-surf').forEach(function (chk) {
        chk.onchange = function () {
          var next = []
          document.querySelectorAll('.pol-strict-surf').forEach(function (c) {
            if (c.checked) next.push(c.value)
          })
          draft.governance.strictPluginOnlyCustomization = next.length > 0 ? next : false
          state.policyTouched = true
        }
      })
      var tmIn = document.getElementById('polTrustMsg')
      if (tmIn) {
        tmIn.oninput = function () {
          draft.governance.trustMessage = tmIn.value
          state.policyTouched = true
        }
      }
      var miIn = document.getElementById('polManagedInstr')
      if (miIn) {
        miIn.oninput = function () {
          draft.governance.managedInstructions = miIn.value
          state.policyTouched = true
        }
      }
      return
    }

    if (state.govTab === 'simulator') {
      function updateSimResultInPlace() {
        var mount = document.getElementById('simResultMount')
        if (mount) mount.innerHTML = renderSimResultCardHtml(draft, isZh)
      }
      var sg = document.getElementById('simGroupSel')
      if (sg) {
        sg.onchange = function () {
          state.simGroupId = sg.value
          updateSimResultInPlace()
        }
      }
      var su = document.getElementById('simTestUrlIn')
      if (su) {
        su.oninput = function () {
          state.simTestUrl = su.value
          updateSimResultInPlace()
        }
      }
      var sp = document.getElementById('simTestPluginIn')
      if (sp) {
        sp.oninput = function () {
          state.simTestPlugin = sp.value
          updateSimResultInPlace()
        }
      }
      var snapBtn = document.getElementById('btnSnapSaveLocal')
      if (snapBtn) {
        snapBtn.onclick = function () {
          recordLocalPolicySnapshot(draft, buildEnterprisePolicyDocument(draft), 'snapshot')
          showToast(isZh ? '已记录当前版本快照' : 'Snapshot recorded')
          renderApp()
        }
      }
      document.querySelectorAll('[data-diff-snap]').forEach(function (b) {
        b.onclick = function () {
          state.selectedDiffVersionId = b.getAttribute('data-diff-snap')
          renderApp()
        }
      })
      document.querySelectorAll('[data-restore-snap]').forEach(function (b) {
        b.onclick = function () {
          var vid = b.getAttribute('data-restore-snap')
          var snap = (state.policySnapshots || []).find(function (s) {
            return s.versionId === vid
          })
          if (!snap) return
          state.policyDraft = ensureDraftV2Defaults(JSON.parse(JSON.stringify(snap.draft || createBlankPolicyDraft(state.locale))), state.locale)
          state.policyTouched = true
          state.policyOrgTouched = true
          showToast(isZh ? '已恢复到版本 rev ' + snap.revision : 'Restored rev ' + snap.revision)
          renderApp()
        }
      })
      return
    }

    // deploy tab
    var polInlineLogin = document.getElementById('btnPolicyInlineLogin')
    if (polInlineLogin) polInlineLogin.onclick = handleToolBayLogin
    document.querySelectorAll('[data-copy-txt]').forEach(function (btn) {
      btn.onclick = function () {
        copyText(btn.getAttribute('data-copy-txt')).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    })
    var hostedIn = document.getElementById('polHostedIn')
    if (hostedIn) {
      hostedIn.oninput = function (ev) {
        state.policyLinkUrl = ev.target.value
      }
    }
    var pubkeyIn = document.getElementById('polPubkeyIn')
    if (pubkeyIn) {
      pubkeyIn.oninput = function (ev) {
        state.policyPubkey = ev.target.value
      }
    }
    var bearerIn = document.getElementById('polBearerIn')
    if (bearerIn) {
      bearerIn.oninput = function (ev) {
        state.policyBearerToken = ev.target.value
      }
    }
    var copyLinkBtn = document.getElementById('btnPolCopyLink')
    if (copyLinkBtn) {
      copyLinkBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        var mdm = buildMdmCommands(doc, state.policyLinkUrl.trim())
        if (!mdm.valid) return
        var targetUrl = !mdm.usingPlaceholder ? state.policyLinkUrl.trim() : 'https://YOUR-HOST.example.com/dsh/managed-policy.json'
        var link = buildPolicyDeepLink(targetUrl, state.policyPubkey.trim(), doc.orgName)
        safeTrack('policy_export', { mode: 'deeplink', orgId: doc.orgId })
        copyText(link).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    }
    var applyBtn = document.getElementById('btnPolApplyHost')
    if (applyBtn) {
      applyBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        if (!isEmbedDsh || !hasParentWindow) return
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
        showToast(isZh ? '团队策略已发送至 DSH，请在客户端确认绑定' : 'Policy sent to DSH host')
      }
    }
    document.querySelectorAll('[data-os]').forEach(function (b) {
      b.onclick = function () {
        state.mdmOs = b.getAttribute('data-os')
        renderApp()
      }
    })
    var copyMdmBtn = document.getElementById('btnPolCopyMdm')
    if (copyMdmBtn) {
      copyMdmBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        var mdm = buildMdmCommands(doc, state.policyLinkUrl.trim())
        if (!mdm.valid) return
        copyText(mdm[state.mdmOs] || mdm.macos).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    }
    var dlMcBtn = document.getElementById('btnPolDlMobileconfig')
    if (dlMcBtn) {
      dlMcBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        var mdm = buildMdmCommands(doc, state.policyLinkUrl.trim())
        triggerBlobDownload(mdm.mobileconfig, (doc.orgId || 'dsh-policy') + '.mobileconfig', 'application/x-apple-aspen-config')
      }
    }
    var dlBtn = document.getElementById('btnPolDownload')
    if (dlBtn) {
      dlBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        downloadPolicyJsonDoc(doc)
      }
    }
    var copyJsonBtn = document.getElementById('btnPolCopyJson')
    if (copyJsonBtn) {
      copyJsonBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        safeTrack('policy_export', { mode: 'copy_json', orgId: doc.orgId })
        copyText(JSON.stringify(doc, null, 2)).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    }
    var annBtn = document.getElementById('btnCopyAnnouncement')
    if (annBtn) {
      annBtn.onclick = function () {
        var doc = buildEnterprisePolicyDocument(draft)
        if (!validatePolicyDocument(doc, draft, state.locale).ok) return
        var mdm = buildMdmCommands(doc, state.policyLinkUrl.trim())
        var targetUrl = mdm.valid && !mdm.usingPlaceholder ? state.policyLinkUrl.trim() : 'https://YOUR-HOST.example.com/dsh/managed-policy.json'
        var link = buildPolicyDeepLink(targetUrl, state.policyPubkey.trim(), doc.orgName)
        copyText(buildTeamAnnouncement(doc, link, state.locale)).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      }
    }
    var saveDraftBtn = document.getElementById('btnPolSaveDraft')
    if (saveDraftBtn) {
      saveDraftBtn.onclick = function () {
        savePolicyRecord('draft')
      }
    }
    var publishBtn = document.getElementById('btnPolPublish')
    if (publishBtn) {
      publishBtn.onclick = function () {
        savePolicyRecord('published')
      }
    }
  }

  /* Admin Sync & CRUD Actions */
  function classifyTreePathsClient(paths) {
    var normalized = (paths || []).map(function (p) {
      return String(p || '').replace(/^\/+/, '')
    })
    var has = function (exact) {
      return normalized.indexOf(exact) !== -1
    }
    var starts = function (prefix) {
      return normalized.some(function (p) {
        return p.indexOf(prefix) === 0
      })
    }
    var dialect = 'skill-collection'
    if (has('plugin.json') || has('com.deepseek.harness/lsp.json')) dialect = 'agent-plugins'
    else if (has('.claude-plugin/plugin.json') || has('.claude-plugin/marketplace.json')) dialect = 'claude-code'
    else if (has('.codex-plugin/plugin.json')) dialect = 'codex'
    else if (has('.cursor-plugin/plugin.json')) dialect = 'cursor'
    else if (has('.kimi-plugin/plugin.json')) dialect = 'kimi'
    else if (has('.plugin/plugin.json')) dialect = 'universal'
    else if (has('.mcp.json') || has('mcp.json')) dialect = 'mcp'

    var skills = []
    var commands = []
    var agents = []
    var outputStyles = []
    var seenSkill = {}
    var seenCmd = {}
    var seenAgent = {}
    var seenStyle = {}
    normalized.forEach(function (p) {
      var sm = /^(?:.*\/)?skills\/([^/]+)\/SKILL\.md$/i.exec(p)
      if (sm && !seenSkill[p]) {
        seenSkill[p] = true
        skills.push({ name: sm[1], sourcePath: p })
        return
      }
      var cm = /^(?:.*\/)?commands\/([^/]+)\.md$/i.exec(p)
      if (cm && !/^(?:readme|index)$/i.test(cm[1]) && !seenCmd[p]) {
        seenCmd[p] = true
        commands.push({ name: '/' + cm[1].replace(/^\//, ''), sourcePath: p })
        return
      }
      var am = /^(?:.*\/)?agents\/([^/]+)\.md$/i.exec(p)
      if (am && !/^(?:readme|index)$/i.test(am[1]) && !seenAgent[p]) {
        seenAgent[p] = true
        agents.push({ name: am[1], sourcePath: p })
        return
      }
      var ym = /^(?:.*\/)?output-styles\/([^/]+)\.md$/i.exec(p)
      if (ym && !seenStyle[p]) {
        seenStyle[p] = true
        outputStyles.push({ name: ym[1], sourcePath: p })
      }
    })
    var mcp =
      has('.mcp.json') ||
      has('mcp.json') ||
      normalized.some(function (p) {
        return /\/mcp\.json$/i.test(p)
      })
        ? 1
        : 0
    var lsp = has('com.deepseek.harness/lsp.json') || has('.lsp.json') || has('lsp.json') ? 1 : 0
    var hooks = starts('hooks/') || has('com.deepseek.harness/hooks/hooks.json') ? 1 : 0
    return {
      dialect: dialect,
      capabilities: { skills: skills.length, commands: commands.length, agents: agents.length, outputStyles: outputStyles.length, mcp: mcp, lsp: lsp, hooks: hooks },
      skills: skills,
      commands: commands,
      agents: agents,
      outputStyles: outputStyles
    }
  }

  function fetchRepoTreeViaProxy(owner, repo, branch) {
    var blobPaths = []
    var queue = [{ sha: branch, prefix: '', depth: 0 }]
    var visited = {}
    var treeCalls = 0
    var interestingDirRe = /^(?:\.claude-plugin|\.codex-plugin|\.cursor-plugin|\.kimi-plugin|\.plugin|\.agents|\.github|skills|commands|agents|hooks|output-styles|plugins)$/i

    function step() {
      if (queue.length === 0 || treeCalls >= 20) return Promise.resolve(blobPaths)
      var item = queue.shift()
      var visitKey = item.prefix + '@' + item.sha
      if (visited[visitKey]) return step()
      visited[visitKey] = true
      treeCalls += 1
      return Promise.resolve(window.ToolBay.proxy.githubRepo(owner, repo, 'git/trees/' + String(item.sha || '').replace(/^\/+/, '')))
        .then(function (resp) {
          var nodes = Array.isArray(resp && resp.tree) ? resp.tree : []
          nodes.forEach(function (n) {
            if (!n || !n.path) return
            var fullPath = item.prefix ? item.prefix + '/' + n.path : n.path
            if (n.type === 'blob') {
              blobPaths.push(fullPath)
            } else if (n.type === 'tree' && item.depth < 3 && (item.depth === 0 ? interestingDirRe.test(n.path) : true)) {
              queue.push({ sha: n.sha, prefix: fullPath, depth: item.depth + 1 })
            }
          })
          return step()
        })
        .catch(function () {
          return step()
        })
    }
    return step()
  }

  function syncGitHubMetadataViaProxy(repoUrl, branchHint) {
    var parsed = parseRepoUrl(repoUrl)
    if (!parsed.valid || parsed.isArchive || !/github\.com$/i.test(parsed.host)) {
      return Promise.reject(new Error('Not a GitHub repository URL'))
    }
    if (!hasToolBayProxy()) {
      return Promise.reject(new Error('ToolBay GitHub proxy is unavailable in this environment'))
    }
    return Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo)).then(function (meta) {
      var branch = branchHint || (meta && meta.default_branch) || 'main'
      var stars = Number(meta && meta.stargazers_count) || 0
      var license = meta && meta.license && meta.license.spdx_id && meta.license.spdx_id !== 'NOASSERTION' ? String(meta.license.spdx_id) : ''
      var updatedAt = String((meta && (meta.pushed_at || meta.updated_at)) || new Date().toISOString()).slice(0, 10)
      var repoDesc = String((meta && meta.description) || '').trim()
      var topics = Array.isArray(meta && meta.topics) ? meta.topics.slice(0, 8) : []

      return Promise.all([
        Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo, 'commits/' + branch)).catch(function () {
          return null
        }),
        Promise.resolve(window.ToolBay.proxy.githubRepo(parsed.owner, parsed.repo, 'readme')).catch(function () {
          return null
        }),
        fetchRepoTreeViaProxy(parsed.owner, parsed.repo, branch)
      ]).then(function (parts) {
        var commitResp = parts[0]
        var readmeResp = parts[1]
        var blobPaths = parts[2] || []
        var lastCommitSha = (commitResp && commitResp.sha) || ''
        var readmeMd = readmeResp && typeof readmeResp.content === 'string' ? decodeBase64Utf8(readmeResp.content).trim() : ''
        var readmeUrl = (readmeResp && readmeResp.html_url) || ''
        var treeInfo = classifyTreePathsClient(blobPaths)

        var mapPreview = function (items) {
          return items.slice(0, 6).map(function (it) {
            return {
              name: it.name,
              description: it.name,
              sourcePath: it.sourcePath,
              fileUrl: 'https://github.com/' + parsed.owner + '/' + parsed.repo + '/blob/' + encodeURIComponent(branch) + '/' + it.sourcePath,
              lazyBody: true
            }
          })
        }

        return {
          owner: parsed.owner,
          repo: parsed.repo,
          branch: branch,
          stars: stars,
          license: license,
          updatedAt: updatedAt,
          repoDescription: repoDesc,
          topics: topics,
          lastCommitSha: lastCommitSha,
          readmeMarkdown: readmeMd,
          readmeUrl: readmeUrl,
          hasReadme: Boolean(readmeMd),
          dialect: treeInfo.dialect,
          capabilities: treeInfo.capabilities,
          components: {
            skills: mapPreview(treeInfo.skills),
            commands: mapPreview(treeInfo.commands),
            agents: mapPreview(treeInfo.agents),
            outputStyles: mapPreview(treeInfo.outputStyles),
            mcp: [],
            hooks: [],
            lsp: []
          }
        }
      })
    })
  }

  function reloadAdminTablesAndPublic() {
    if (!hasToolBayTable()) return Promise.resolve()
    return Promise.all([
      Promise.resolve(window.ToolBay.table('catalog_entries').list(500)).catch(function () {
        return []
      }),
      Promise.resolve(window.ToolBay.table('upstream_sources').list(200)).catch(function () {
        return []
      }),
      Promise.resolve(window.ToolBay.table('catalog_stacks').list(100)).catch(function () {
        return []
      }),
      Promise.resolve(window.ToolBay.table('submissions').list(200)).catch(function () {
        return []
      })
    ]).then(function (res) {
      if (Array.isArray(res[0]) && res[0].length > 0) {
        state.allCatalogRows = res[0]
        curatedEntries = res[0]
          .map(function (r) {
            return r && r.data
          })
          .filter(Boolean)
        syncMergedEntries()
      }
      if (Array.isArray(res[1])) state.upstreamSourceRows = res[1]
      if (Array.isArray(res[2]) && res[2].length > 0) {
        state.stackRows = res[2]
        stacks = res[2]
          .map(function (r) {
            return r && r.data
          })
          .filter(Boolean)
      }
      if (Array.isArray(res[3])) state.submissions = res[3]
      refreshAfterAsyncCatalogUpdate()
    })
  }

  function syncEntryOrSourceViaAdmin(targetEntry, entryRowId, sourceRowId) {
    if (!isAdmin()) return Promise.resolve()
    var isZh = state.locale !== 'en'
    var eid = String(targetEntry.entryId || targetEntry.id || targetEntry.sourceId || '')
    var url = targetEntry.repoUrl || targetEntry.sourceUrl || ''
    var nowIso = new Date().toISOString()
    state.adminBusyKey = (entryRowId ? 'entry:' : 'source:') + eid
    renderApp()

    return syncGitHubMetadataViaProxy(url, targetEntry.branch)
      .then(function (live) {
        var caps = live.capabilities
        var rt = entryRiskTier({ capabilities: caps })
        var tok = Math.max(120, Math.round(caps.skills * 90 + caps.commands * 65 + caps.agents * 110 + caps.mcp * 240 + caps.lsp * 120 + caps.hooks * 55))
        var mergedEntry = Object.assign({}, targetEntry, {
          id: eid,
          entryId: eid,
          stars: live.stars,
          license: live.license || targetEntry.license || '',
          updatedAt: live.updatedAt,
          lastCommitSha: live.lastCommitSha,
          dialect: live.dialect || targetEntry.dialect || 'skill-collection',
          capabilities: caps,
          components: live.components,
          hasReadme: live.hasReadme,
          readmeUrl: live.readmeUrl || targetEntry.readmeUrl || '',
          contextTokens: tok,
          riskTier: rt,
          syncStatus: 'ok',
          syncError: '',
          lastSyncedAt: nowIso
        })
        docCache[eid] = {
          entryId: eid,
          repoUrl: url,
          updatedAt: live.updatedAt,
          lastCommitSha: live.lastCommitSha,
          readmeMarkdown: live.readmeMarkdown,
          readmeTruncated: false,
          readmeUrl: live.readmeUrl,
          subPlugins: (docCache[eid] && docCache[eid].subPlugins) || [],
          components: live.components
        }
        var ops = []
        if (entryRowId) {
          ops.push(window.ToolBay.table('catalog_entries').update(entryRowId, mergedEntry))
        } else {
          var matchedEnt = state.allCatalogRows.find(function (r) {
            return r && r.data && (r.data.entryId === eid || r.data.id === eid)
          })
          if (matchedEnt) {
            ops.push(window.ToolBay.table('catalog_entries').update(matchedEnt.id, Object.assign({}, matchedEnt.data, mergedEntry)))
          }
        }
        if (sourceRowId) {
          ops.push(
            window.ToolBay.table('upstream_sources').update(
              sourceRowId,
              Object.assign({}, targetEntry, {
                sourceId: eid,
                stars: live.stars,
                lastCommitSha: live.lastCommitSha,
                lastSyncedAt: nowIso,
                syncStatus: 'ok',
                syncError: ''
              })
            )
          )
        }
        return Promise.all(ops)
      })
      .then(function () {
        showToast((isZh ? '已同步上游：' : 'Synced: ') + eid)
        return reloadAdminTablesAndPublic()
      })
      .catch(function (err) {
        var msg = (err && err.message) || 'Sync failed'
        if (entryRowId) {
          window.ToolBay.table('catalog_entries')
            .update(entryRowId, Object.assign({}, targetEntry, { syncStatus: 'error', syncError: msg, lastSyncedAt: nowIso }))
            .catch(function () {})
        }
        if (sourceRowId) {
          window.ToolBay.table('upstream_sources')
            .update(sourceRowId, Object.assign({}, targetEntry, { syncStatus: 'error', syncError: msg, lastSyncedAt: nowIso }))
            .catch(function () {})
        }
        showToast((isZh ? '同步失败：' : 'Sync failed: ') + msg)
      })
      .finally(function () {
        state.adminBusyKey = ''
        renderApp()
      })
  }

  function approveSubmissionAdmin(row) {
    if (!isAdmin()) return
    var isZh = state.locale !== 'en'
    var d = row.data || {}
    var repoUrl = d.repoUrl || d.canonicalUrl || ''
    var parsed = parseRepoUrl(repoUrl)
    var eid = sanitizeSafeId(d.packageId || (parsed && parsed.owner + '-' + parsed.repo) || row.id, 'community-plugin')
    var nowIso = new Date().toISOString()
    state.adminBusyKey = 'sub:' + row.id
    renderApp()

    var fetchStep =
      parsed && parsed.valid && !parsed.isArchive && /github\.com$/i.test(parsed.host) && hasToolBayProxy()
        ? syncGitHubMetadataViaProxy(repoUrl).catch(function () {
            return null
          })
        : Promise.resolve(null)

    fetchStep
      .then(function (live) {
        var desc = (live && live.repoDescription) || d.upstreamDescription || d.reason || (parsed ? parsed.owner + '/' + parsed.repo : repoUrl)
        var caps = (live && live.capabilities) || { skills: 1, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 }
        var rt = entryRiskTier({ capabilities: caps })
        var tok = Math.max(120, Math.round(caps.skills * 90 + caps.commands * 65 + caps.agents * 110 + caps.mcp * 240 + caps.lsp * 120 + caps.hooks * 55))
        var entryRecord = {
          id: eid,
          entryId: eid,
          name: (parsed && parsed.repo) || eid,
          author: (parsed && parsed.owner) || d.ownerName || 'community',
          entryType: 'plugin',
          firstParty: false,
          featured: false,
          enabled: true,
          repoUrl: repoUrl,
          sourceUrl: repoUrl,
          branch: (live && live.branch) || 'main',
          pluginSelector: (parsed && parsed.repo) || eid,
          dialect: (live && live.dialect) || 'skill-collection',
          dialects: [(live && live.dialect) || 'skill-collection'],
          categories: [caps.mcp > 0 && caps.skills === 0 ? 'mcp' : 'coding'],
          tags: ['community'].concat((live && live.topics) || []),
          capabilities: caps,
          components: (live && live.components) || { skills: [], commands: [], agents: [], mcp: [], hooks: [], lsp: [], outputStyles: [] },
          hasReadme: Boolean(live && live.hasReadme),
          readmeUrl: (live && live.readmeUrl) || '',
          stars: (live && live.stars) || Number(d.stars) || 0,
          license: (live && live.license) || '',
          lastCommitSha: (live && live.lastCommitSha) || '',
          updatedAt: (live && live.updatedAt) || nowIso.slice(0, 10),
          contextTokens: tok,
          riskTier: rt,
          distribution: 'git',
          syncStatus: live ? 'ok' : 'idle',
          syncError: '',
          lastSyncedAt: live ? nowIso : '',
          summary: { zh: desc, en: desc },
          description: { zh: desc, en: desc },
          highlights: { zh: [], en: [] }
        }
        var sourceRecord = Object.assign({}, entryRecord, { sourceId: eid })
        var subUpdate = Object.assign({}, d, {
          status: 'approved',
          reviewedBy: state.user.email || state.user.name || state.user.id,
          reviewedAt: nowIso,
          reviewNote: { zh: '已通过并同步至官方目录', en: 'Approved and synced to catalog' }
        })
        return Promise.all([
          window.ToolBay.table('upstream_sources').add(sourceRecord),
          window.ToolBay.table('catalog_entries').add(entryRecord),
          window.ToolBay.table('submissions').update(row.id, subUpdate)
        ])
      })
      .then(function () {
        showToast(isZh ? '已通过并同步收录！' : 'Approved and added to catalog!')
        return reloadAdminTablesAndPublic()
      })
      .catch(function (err) {
        showToast((err && err.message) || 'Approve failed')
      })
      .finally(function () {
        state.adminBusyKey = ''
        renderApp()
      })
  }

  function rejectSubmissionAdmin(row) {
    if (!isAdmin()) return
    var isZh = state.locale !== 'en'
    var note = window.prompt(isZh ? '请输入驳回原因（可选）：' : 'Rejection note (optional):', '')
    if (note === null) return
    var d = row.data || {}
    var updated = Object.assign({}, d, {
      status: 'rejected',
      reviewedBy: state.user.email || state.user.name || state.user.id,
      reviewedAt: new Date().toISOString(),
      reviewNote: String(note || '').trim()
    })
    state.adminBusyKey = 'sub:' + row.id
    renderApp()
    Promise.resolve(window.ToolBay.table('submissions').update(row.id, updated))
      .then(function () {
        showToast(isZh ? '已驳回该投稿' : 'Submission rejected')
        return reloadAdminTablesAndPublic()
      })
      .catch(function (err) {
        showToast((err && err.message) || 'Reject failed')
      })
      .finally(function () {
        state.adminBusyKey = ''
        renderApp()
      })
  }

  function saveAdminModalForm() {
    if (!isAdmin()) return
    var m = state.adminModal
    if (!m || !hasToolBayTable()) return
    var isZh = state.locale !== 'en'
    var parseCsv = function (str) {
      return String(str || '')
        .split(',')
        .map(function (s) {
          return s.trim()
        })
        .filter(Boolean)
    }

    if (m.type === 'entry') {
      var eid = sanitizeSafeId(document.getElementById('admEntId').value, '')
      var name = document.getElementById('admEntName').value.trim()
      var sourceUrl = document.getElementById('admEntSourceUrl').value.trim()
      if (!eid || !name || !validateHttpsUrl(sourceUrl)) {
        showToast(isZh ? '请填写合法的 entryId、名称和 https:// URL' : 'Valid entryId, name, and https:// URL required')
        return
      }
      var sumZh = document.getElementById('admEntSumZh').value.trim() || name
      var sumEn = document.getElementById('admEntSumEn').value.trim() || sumZh
      var descZh = document.getElementById('admEntDescZh').value.trim() || sumZh
      var descEn = document.getElementById('admEntDescEn').value.trim() || sumEn
      var cats = parseCsv(document.getElementById('admEntCats').value)
      var tags = parseCsv(document.getElementById('admEntTags').value)
      var base = Object.assign({}, m.data || {})
      var payload = Object.assign(base, {
        id: eid,
        entryId: eid,
        name: name,
        entryType: document.getElementById('admEntType').value,
        author: document.getElementById('admEntAuthor').value.trim() || 'community',
        dialect: document.getElementById('admEntDialect').value.trim() || 'skill-collection',
        sourceUrl: sourceUrl,
        repoUrl: sourceUrl,
        pluginSelector: document.getElementById('admEntSelector').value.trim(),
        summary: { zh: sumZh, en: sumEn },
        description: { zh: descZh, en: descEn },
        categories: cats.length > 0 ? cats : ['coding'],
        tags: tags,
        featured: document.getElementById('admEntFeatured').checked,
        firstParty: document.getElementById('admEntFirstParty').checked,
        enabled: document.getElementById('admEntEnabled').checked,
        adminEdited: true,
        capabilities: base.capabilities || { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0, outputStyles: 0 },
        updatedAt: base.updatedAt || new Date().toISOString().slice(0, 10)
      })
      var op = m.rowId ? window.ToolBay.table('catalog_entries').update(m.rowId, payload) : window.ToolBay.table('catalog_entries').add(payload)
      Promise.resolve(op)
        .then(function () {
          closeAdminModal()
          showToast(isZh ? '条目已保存' : 'Catalog entry saved')
          return reloadAdminTablesAndPublic()
        })
        .catch(function (err) {
          showToast((err && err.message) || 'Save failed')
        })
    } else if (m.type === 'source') {
      var sid = sanitizeSafeId(document.getElementById('admSrcId').value, '')
      var repoUrl = document.getElementById('admSrcUrl').value.trim()
      if (!sid || !validateHttpsUrl(repoUrl)) {
        showToast(isZh ? '请填写合法的 sourceId 和 https:// 仓库地址' : 'Valid sourceId and https:// URL required')
        return
      }
      var sBase = Object.assign({}, m.data || {})
      var sPayload = Object.assign(sBase, {
        id: sid,
        sourceId: sid,
        name: document.getElementById('admSrcName').value.trim() || sid,
        repoUrl: repoUrl,
        sourceUrl: repoUrl,
        branch: document.getElementById('admSrcBranch').value.trim(),
        entryType: document.getElementById('admSrcType').value,
        categories: parseCsv(document.getElementById('admSrcCats').value),
        enabled: document.getElementById('admSrcEnabled').checked,
        syncStatus: sBase.syncStatus || 'idle'
      })
      var sOp = m.rowId ? window.ToolBay.table('upstream_sources').update(m.rowId, sPayload) : window.ToolBay.table('upstream_sources').add(sPayload)
      Promise.resolve(sOp)
        .then(function () {
          closeAdminModal()
          showToast(isZh ? '数据源已保存' : 'Upstream source saved')
          return reloadAdminTablesAndPublic()
        })
        .catch(function (err) {
          showToast((err && err.message) || 'Save failed')
        })
    } else {
      var stId = sanitizeSafeId(document.getElementById('admStkId').value, '')
      var pIds = parseCsv(document.getElementById('admStkPlugins').value)
      var nZh = document.getElementById('admStkNameZh').value.trim()
      var nEn = document.getElementById('admStkNameEn').value.trim() || nZh
      if (!stId || pIds.length === 0 || !nZh) {
        showToast(isZh ? '请填写 stackId、名称和至少 1 个插件 ID' : 'stackId, name, and pluginIds required')
        return
      }
      var totTok = pIds.reduce(function (sum, pid) {
        var e = findEntry(pid)
        return sum + (e ? entryContextTokens(e) : 200)
      }, 0)
      var stPayload = Object.assign({}, m.data || {}, {
        id: stId,
        stackId: stId,
        name: { zh: nZh, en: nEn },
        tagline: { zh: document.getElementById('admStkTagZh').value.trim() || nZh, en: document.getElementById('admStkTagEn').value.trim() || nEn },
        pluginIds: pIds,
        totalTokens: totTok
      })
      var stOp = m.rowId ? window.ToolBay.table('catalog_stacks').update(m.rowId, stPayload) : window.ToolBay.table('catalog_stacks').add(stPayload)
      Promise.resolve(stOp)
        .then(function () {
          closeAdminModal()
          showToast(isZh ? '场景合集已保存' : 'Starter pack saved')
          return reloadAdminTablesAndPublic()
        })
        .catch(function (err) {
          showToast((err && err.message) || 'Save failed')
        })
    }
  }

  function bindAdminEvents() {
    var isZh = state.locale !== 'en'
    var denyBack = document.getElementById('btnAdminDenyBack')
    if (denyBack) {
      denyBack.onclick = function () {
        navigateTo('plugins', 'market')
      }
    }
    if (!isAdmin()) return

    document.querySelectorAll('[data-admtab]').forEach(function (b) {
      b.onclick = function () {
        state.adminTab = b.getAttribute('data-admtab')
        state.adminSearch = ''
        renderApp()
      }
    })

    var admSearch = document.getElementById('adminSearchIn')
    if (admSearch) {
      admSearch.oninput = function () {
        state.adminSearch = admSearch.value
        var q = state.adminSearch.trim().toLowerCase()
        if (state.adminTab === 'entries') {
          var tbody = document.getElementById('adminEntriesTbody')
          if (tbody) {
            var rows = (
              state.allCatalogRows.length > 0
                ? state.allCatalogRows
                : curatedEntries.map(function (e) {
                    return { id: '', data: e }
                  })
            ).filter(function (row) {
              var d = (row && row.data) || {}
              if (!q) return true
              return (String(d.entryId || d.id || '') + ' ' + String(d.name || '') + ' ' + String(d.author || '') + ' ' + String(d.sourceUrl || '')).toLowerCase().indexOf(q) !== -1
            })
            tbody.innerHTML = renderAdminEntriesRowsHtml(rows, isZh)
            bindAdminEntryRowButtons()
          }
        } else if (state.adminTab === 'sources') {
          var sTbody = document.getElementById('adminSourcesTbody')
          if (sTbody) {
            var sRows = (state.upstreamSourceRows || []).filter(function (row) {
              var d = (row && row.data) || {}
              if (!q) return true
              return (String(d.sourceId || d.id || '') + ' ' + String(d.repoUrl || '') + ' ' + String(d.name || '')).toLowerCase().indexOf(q) !== -1
            })
            sTbody.innerHTML = renderAdminSourcesRowsHtml(sRows, isZh)
            bindAdminSourceRowButtons()
          }
        }
      }
    }

    function bindAdminEntryRowButtons() {
      document.querySelectorAll('[data-adm-edit-entry]').forEach(function (btn) {
        btn.onclick = function () {
          var key = btn.getAttribute('data-adm-edit-entry')
          var row = state.allCatalogRows.find(function (r) {
            return String(r.id) === String(key) || (r.data && (r.data.entryId === key || r.data.id === key))
          })
          if (!row) return
          state.adminModal = { type: 'entry', rowId: row.id ? String(row.id) : '', data: JSON.parse(JSON.stringify(row.data || {})) }
          renderAdminModal()
        }
      })
      document.querySelectorAll('[data-adm-sync-entry]').forEach(function (btn) {
        btn.onclick = function () {
          var key = btn.getAttribute('data-adm-sync-entry')
          var row = state.allCatalogRows.find(function (r) {
            return String(r.id) === String(key) || (r.data && (r.data.entryId === key || r.data.id === key))
          })
          if (!row || !row.data) return
          syncEntryOrSourceViaAdmin(row.data, row.id ? String(row.id) : '', '')
        }
      })
      document.querySelectorAll('[data-adm-toggle-entry]').forEach(function (btn) {
        btn.onclick = function () {
          if (!isAdmin()) return
          var key = btn.getAttribute('data-adm-toggle-entry')
          var row = state.allCatalogRows.find(function (r) {
            return String(r.id) === String(key) || (r.data && (r.data.entryId === key || r.data.id === key))
          })
          if (!row || !row.data || !row.id || !hasToolBayTable()) return
          var nextEnabled = row.data.enabled === false
          Promise.resolve(window.ToolBay.table('catalog_entries').update(row.id, Object.assign({}, row.data, { enabled: nextEnabled, adminEdited: true })))
            .then(function () {
              return reloadAdminTablesAndPublic()
            })
            .catch(function (err) {
              showToast((err && err.message) || 'Toggle failed')
            })
        }
      })
      document.querySelectorAll('[data-adm-del-entry]').forEach(function (btn) {
        btn.onclick = function () {
          if (!isAdmin()) return
          var key = btn.getAttribute('data-adm-del-entry')
          var row = state.allCatalogRows.find(function (r) {
            return String(r.id) === String(key) || (r.data && (r.data.entryId === key || r.data.id === key))
          })
          if (!row || !row.id || !hasToolBayTable()) return
          if (!window.confirm(isZh ? '确认从目录删除该条目？' : 'Delete catalog entry?')) return
          Promise.resolve(window.ToolBay.table('catalog_entries').remove(row.id))
            .then(function () {
              showToast(isZh ? '已删除条目' : 'Entry deleted')
              return reloadAdminTablesAndPublic()
            })
            .catch(function (err) {
              showToast((err && err.message) || 'Delete failed')
            })
        }
      })
    }

    bindAdminEntryRowButtons()

    var newEntryBtn = document.getElementById('btnAdminNewEntry')
    if (newEntryBtn) {
      newEntryBtn.onclick = function () {
        state.adminModal = { type: 'entry', rowId: '', data: { entryType: 'plugin', dialect: 'skill-collection', categories: ['coding'], tags: [], enabled: true } }
        renderAdminModal()
      }
    }

    var newSrcBtn = document.getElementById('btnAdminNewSource')
    if (newSrcBtn) {
      newSrcBtn.onclick = function () {
        state.adminModal = { type: 'source', rowId: '', data: { entryType: 'plugin', categories: ['coding'], enabled: true } }
        renderAdminModal()
      }
    }
    function bindAdminSourceRowButtons() {
      document.querySelectorAll('[data-adm-edit-source]').forEach(function (btn) {
        btn.onclick = function () {
          var row = state.upstreamSourceRows.find(function (r) {
            return String(r.id) === String(btn.getAttribute('data-adm-edit-source'))
          })
          if (!row) return
          state.adminModal = { type: 'source', rowId: String(row.id), data: JSON.parse(JSON.stringify(row.data || {})) }
          renderAdminModal()
        }
      })
      document.querySelectorAll('[data-adm-sync-source]').forEach(function (btn) {
        btn.onclick = function () {
          var row = state.upstreamSourceRows.find(function (r) {
            return String(r.id) === String(btn.getAttribute('data-adm-sync-source'))
          })
          if (!row || !row.data) return
          syncEntryOrSourceViaAdmin(row.data, '', String(row.id))
        }
      })
      document.querySelectorAll('[data-adm-toggle-source]').forEach(function (btn) {
        btn.onclick = function () {
          if (!isAdmin()) return
          var row = state.upstreamSourceRows.find(function (r) {
            return String(r.id) === String(btn.getAttribute('data-adm-toggle-source'))
          })
          if (!row || !row.data || !hasToolBayTable()) return
          var nextEn = row.data.enabled === false
          Promise.resolve(window.ToolBay.table('upstream_sources').update(row.id, Object.assign({}, row.data, { enabled: nextEn })))
            .then(function () {
              return reloadAdminTablesAndPublic()
            })
            .catch(function (err) {
              showToast((err && err.message) || 'Toggle failed')
            })
        }
      })
      document.querySelectorAll('[data-adm-del-source]').forEach(function (btn) {
        btn.onclick = function () {
          if (!isAdmin()) return
          var rowId = btn.getAttribute('data-adm-del-source')
          if (!rowId || !hasToolBayTable()) return
          if (!window.confirm(isZh ? '确认删除该上游数据源？' : 'Delete upstream source?')) return
          Promise.resolve(window.ToolBay.table('upstream_sources').remove(rowId))
            .then(function () {
              showToast(isZh ? '已删除数据源' : 'Source deleted')
              return reloadAdminTablesAndPublic()
            })
            .catch(function (err) {
              showToast((err && err.message) || 'Delete failed')
            })
        }
      })
    }

    bindAdminSourceRowButtons()

    document.querySelectorAll('[data-adm-subf]').forEach(function (btn) {
      btn.onclick = function () {
        state.adminSubFilter = btn.getAttribute('data-adm-subf')
        renderApp()
      }
    })
    document.querySelectorAll('[data-adm-approve]').forEach(function (btn) {
      btn.onclick = function () {
        var row = state.submissions.find(function (r) {
          return String(r.id) === String(btn.getAttribute('data-adm-approve'))
        })
        if (row) approveSubmissionAdmin(row)
      }
    })
    document.querySelectorAll('[data-adm-reject]').forEach(function (btn) {
      btn.onclick = function () {
        var row = state.submissions.find(function (r) {
          return String(r.id) === String(btn.getAttribute('data-adm-reject'))
        })
        if (row) rejectSubmissionAdmin(row)
      }
    })

    var newStkBtn = document.getElementById('btnAdminNewStack')
    if (newStkBtn) {
      newStkBtn.onclick = function () {
        state.adminModal = { type: 'stack', rowId: '', data: { pluginIds: [] } }
        renderAdminModal()
      }
    }
    document.querySelectorAll('[data-adm-edit-stack]').forEach(function (btn) {
      btn.onclick = function () {
        var key = btn.getAttribute('data-adm-edit-stack')
        var row = state.stackRows.find(function (r) {
          return String(r.id) === String(key) || (r.data && (r.data.stackId === key || r.data.id === key))
        })
        var st = row
          ? row.data
          : stacks.find(function (s) {
              return s.id === key
            })
        if (!st) return
        state.adminModal = { type: 'stack', rowId: row && row.id ? String(row.id) : '', data: JSON.parse(JSON.stringify(st)) }
        renderAdminModal()
      }
    })
    document.querySelectorAll('[data-adm-del-stack]').forEach(function (btn) {
      btn.onclick = function () {
        if (!isAdmin() || !hasToolBayTable()) return
        var rowId = btn.getAttribute('data-adm-del-stack')
        if (!rowId || !window.confirm(isZh ? '确认删除该场景合集？' : 'Delete starter pack?')) return
        Promise.resolve(window.ToolBay.table('catalog_stacks').remove(rowId))
          .then(function () {
            showToast(isZh ? '已删除合集' : 'Starter pack deleted')
            return reloadAdminTablesAndPublic()
          })
          .catch(function (err) {
            showToast((err && err.message) || 'Delete failed')
          })
      }
    })
    document.querySelectorAll('[data-adm-del-blob-pkg]').forEach(function (btn) {
      btn.onclick = function () {
        if (!isAdmin() || !(window.ToolBay && window.ToolBay.blobs)) return
        var pkg = btn.getAttribute('data-adm-del-blob-pkg')
        var ver = btn.getAttribute('data-adm-del-blob-ver')
        if (!pkg || !ver || !window.confirm(t('zipDeleteConfirm', { pkg: pkg, ver: ver }))) return
        Promise.resolve(window.ToolBay.blobs.remove(pkg, ver))
          .then(function () {
            showToast(t('zipDeletedToast', { pkg: pkg, ver: ver }))
            loadHostedBlobs()
          })
          .catch(function (err) {
            showToast(t('zipDeleteError', { err: (err && err.message) || String(err) }))
          })
      }
    })
  }

  function refreshAfterAsyncCatalogUpdate() {
    var active = document.activeElement
    var editingInput =
      active && active.closest && (active.closest('#app') || active.closest('#admin-modal') || active.closest('#detail-modal')) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)
    var editingInDetail = Boolean(active && active.closest && active.closest('#detail-modal') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))
    if (editingInput) {
      updateLoadoutBadge()
      var fNote = document.getElementById('footerNote')
      if (fNote) fNote.textContent = t('footerNote', { count: entries.length })
      if (state.view === 'market' && state.nav.indexOf('comp:') === 0) {
        updateComponentDirectoryInPlace(state.nav.slice(5))
      } else if (state.view === 'market') {
        updateMarketResultsInPlace()
      } else if (state.view === 'share' && state.nav === 'custom-markets') {
        updateSharePackInPlace()
      }
    } else {
      renderApp()
    }
    if ((state.selectedId || state.selectedCompId) && !editingInDetail) renderDetailModal(false)
    if (state.drawerOpen) renderLoadoutDrawer(false)
  }

  /* ToolBay Authoritative DB, KV & Blobs Hydration */
  function loadLiveCatalogFromKv() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.kv && typeof window.ToolBay.kv.get === 'function') {
        return Promise.resolve(window.ToolBay.kv.get('catalog'))
          .then(function (remote) {
            if (!remote || !Array.isArray(remote.entries) || remote.entries.length === 0) return
            curatedEntries = remote.entries
            if (Array.isArray(remote.stacks) && remote.stacks.length > 0) stacks = remote.stacks
            state.dataSource = 'kv'
            syncMergedEntries()
            rebuildComponentsIndex(state.componentsIndex)
            refreshAfterAsyncCatalogUpdate()
          })
          .catch(function () {
            /* keep bundled fallback */
          })
      }
    } catch (_err) {
      // ignore offline
    }
    return Promise.resolve()
  }

  function loadHostedBlobs() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.list === 'function') {
        return Promise.resolve(window.ToolBay.blobs.list())
          .then(function (list) {
            if (!Array.isArray(list)) return
            state.hostedPackages = list
            hostedEntries = list.map(mapHostedPackageToEntry).filter(Boolean)
            syncMergedEntries()
            refreshAfterAsyncCatalogUpdate()
          })
          .catch(function () {
            /* ignore offline */
          })
      }
    } catch (_err) {
      // ignore offline
    }
    return Promise.resolve()
  }

  function resolveDeepQueryLinks() {
    if (initPackSlug && !state.sharedPackMeta) {
      var foundPackRow = (state.sharedPacks || []).find(function (r) {
        return r && (String(r.id) === initPackSlug || (r.data && r.data.packId === initPackSlug))
      })
      state.sharedPackSlugLoading = false
      if (foundPackRow && foundPackRow.data) {
        state.sharedPackMeta = foundPackRow.data
        var packIds = Array.isArray(foundPackRow.data.pluginIds) ? foundPackRow.data.pluginIds.slice() : []
        state.pendingPackIds = packIds.slice()
        state.loadoutIds = packIds.slice()
        state.customMarketIds = packIds.slice()
        state.sharedPackTitle = foundPackRow.data.title || state.sharedPackTitle
        state.sharedPackDesc = foundPackRow.data.description || state.sharedPackDesc
        if (!state.bootHydrating) pruneLoadoutIds()
        state.openedSharedPack = state.loadoutIds.length > 0
        state.drawerOpen = state.loadoutIds.length > 0
      }
    }
    if (state.policyDeepSlug) {
      var foundPolRow = (state.teamPolicies || []).find(function (r) {
        return r && r.data && r.data.status === 'published' && (String(r.id) === state.policyDeepSlug || r.data.policyId === state.policyDeepSlug)
      })
      state.policyDeepLoading = false
      state.policyDeepRecord = foundPolRow ? foundPolRow.data : null
    }
  }

  function hydrateFromToolBay() {
    if (!(typeof window !== 'undefined' && window.ToolBay)) {
      state.bootHydrating = false
      state.policyDeepLoading = false
      state.sharedPackSlugLoading = false
      return
    }
    var tb = window.ToolBay
    var safeList = function (name, limit) {
      if (!tb.table) return Promise.resolve([])
      return Promise.resolve(tb.table(name).list(limit)).catch(function () {
        return []
      })
    }
    var safeKv = function (key) {
      if (!tb.kv || typeof tb.kv.get !== 'function') return Promise.resolve(null)
      return Promise.resolve(tb.kv.get(key)).catch(function () {
        return null
      })
    }
    var safeAuth = function () {
      if (!tb.auth || typeof tb.auth.getUser !== 'function') return Promise.resolve(null)
      return Promise.resolve(tb.auth.getUser()).catch(function () {
        return null
      })
    }

    Promise.all([
      safeAuth(),
      safeKv('market_config'),
      safeKv('components_index'),
      safeList('catalog_entries', 500),
      safeList('catalog_stacks', 100),
      safeList('shared_packs', 200),
      safeList('team_policies', 200),
      safeList('submissions', 200)
    ])
      .then(function (res) {
        state.user = res[0] || null
        state.authChecked = true
        if (res[1] && typeof res[1] === 'object') {
          state.marketConfig = Object.assign({}, state.marketConfig, res[1])
        }
        if (res[2] && typeof res[2] === 'object' && Array.isArray(res[2].items)) {
          state.componentsIndex = res[2]
        }
        if (state.pendingReturnView) {
          if ((state.pendingReturnView === 'share' || state.pendingReturnView === 'policy') && state.user) {
            state.view = state.pendingReturnView
            if (initNavParam) state.nav = initNavParam
            else if (state.view === 'policy') state.nav = 'policy'
            else if (state.view === 'share') state.nav = 'custom-markets'
            state.pendingReturnView = ''
            stripTransientViewParam()
          } else if (state.pendingReturnView === 'admin' && isAdmin()) {
            state.view = 'admin'
            state.nav = 'admin'
            state.pendingReturnView = ''
            stripTransientViewParam()
          } else if (state.user) {
            state.pendingReturnView = ''
            stripTransientViewParam()
          }
        }

        var entryRows = Array.isArray(res[3]) ? res[3] : []
        var stackRows = Array.isArray(res[4]) ? res[4] : []
        if (Array.isArray(res[5])) state.sharedPacks = res[5]
        if (Array.isArray(res[6])) state.teamPolicies = res[6]
        if (Array.isArray(res[7])) state.submissions = res[7]

        if (entryRows.length > 0) {
          state.allCatalogRows = entryRows
          curatedEntries = entryRows
            .map(function (r) {
              return r && r.data
            })
            .filter(Boolean)
          state.dataSource = 'tables'
        }
        if (stackRows.length > 0) {
          state.stackRows = stackRows
          stacks = stackRows
            .map(function (r) {
              return r && r.data
            })
            .filter(Boolean)
        }

        syncMergedEntries()
        rebuildComponentsIndex(state.componentsIndex)
        resolveDeepQueryLinks()
        refreshAfterAsyncCatalogUpdate()

        if (isAdmin()) {
          Promise.all([safeList('upstream_sources', 200), safeList('search_misses', 500)]).then(function (admRes) {
            if (Array.isArray(admRes[0])) state.upstreamSourceRows = admRes[0]
            if (Array.isArray(admRes[1])) state.searchMisses = admRes[1]
            if (state.view === 'admin') refreshAfterAsyncCatalogUpdate()
          })
        }

        var kvStep = entryRows.length === 0 ? loadLiveCatalogFromKv() : Promise.resolve()
        return Promise.all([kvStep, loadHostedBlobs()])
      })
      .finally(function () {
        state.bootHydrating = false
        if (state.dataSource === 'hydrating') state.dataSource = 'bundled'
        if (Array.isArray(state.pendingPackIds) && state.pendingPackIds.length > 0) {
          state.loadoutIds = state.pendingPackIds.slice()
          state.customMarketIds = state.pendingPackIds.slice()
          state.pendingPackIds = []
        }
        pruneLoadoutIds()
        if (state.loadoutIds.length > 0 && (initPack.length > 0 || state.sharedPackMeta)) {
          state.openedSharedPack = true
          if (state.sharedPackMeta && initPackSlug) state.drawerOpen = true
        } else if (initPack.length === 0 && !state.sharedPackMeta) {
          state.openedSharedPack = false
        }
        refreshAfterAsyncCatalogUpdate()
      })
  }

  /* Global Overlay Click, Message Bridge, Hash Sync & Keyboard Shortcuts */
  window.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'dsh-market:theme' && (ev.data.theme === 'dark' || ev.data.theme === 'light')) {
      state.theme = ev.data.theme
      writeStorage(isEmbedDsh ? 'dsh_market_embed_theme' : 'dsh_market_theme', state.theme)
      applyTheme()
      var btnTheme = document.getElementById('btnTheme')
      if (btnTheme) btnTheme.innerHTML = state.theme === 'dark' ? ICONS.sun : ICONS.moon
    }
  })

  window.addEventListener('hashchange', function () {
    var nextPack = decodePackHash()
    if (nextPack.length > 0) {
      state.loadoutIds = nextPack.slice()
      state.customMarketIds = nextPack.slice()
      pruneLoadoutIds()
      state.openedSharedPack = state.loadoutIds.length > 0
      state.view = 'market'
      state.nav = 'plugins'
      renderApp()
    }
  })

  window.addEventListener('resize', function () {
    if (state.view === 'market' && state.nav.indexOf('comp:') !== 0) updateTabsOverflowCue()
  })

  var tabAuthChecking = false
  function recheckTabAuthOnResume() {
    if (!awaitingTabAuth || tabAuthChecking || state.user || !hasToolBayAuth()) return
    tabAuthChecking = true
    Promise.resolve(window.ToolBay.auth.getUser())
      .then(function (u) {
        if (!u) return
        awaitingTabAuth = false
        state.user = u
        state.authChecked = true
        hydrateFromToolBay()
        renderApp()
      })
      .catch(function () {})
      .finally(function () {
        tabAuthChecking = false
      })
  }

  window.addEventListener('focus', recheckTabAuthOnResume)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') recheckTabAuthOnResume()
  })

  document.addEventListener('click', function (ev) {
    if (state.packMenuOpen && !(ev.target && ev.target.closest && ev.target.closest('.pack-menu-wrap'))) {
      closePackMenuPopover()
    }
    var detailModal = document.getElementById('detail-modal')
    if (ev.target === detailModal) closeDetail()
    var adminModal = document.getElementById('admin-modal')
    if (ev.target === adminModal) closeAdminModal()
    var loadoutDrawer = document.getElementById('loadout-drawer')
    if (ev.target === loadoutDrawer) {
      state.drawerOpen = false
      renderLoadoutDrawer(false)
    }
  })

  document.addEventListener('keydown', function (ev) {
    if (state.adminModal) {
      trapDialogFocus(ev, '#admin-modal .modal-dialog')
    } else if (state.selectedId || state.selectedCompId) {
      trapDialogFocus(ev, '#detail-modal .modal-dialog')
    } else if (state.drawerOpen) {
      trapDialogFocus(ev, '#loadout-drawer .drawer-panel')
    }
    if (
      ev.key === '/' &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      state.view === 'market' &&
      !state.selectedId &&
      !state.selectedCompId &&
      !state.drawerOpen &&
      !state.adminModal &&
      !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')
    ) {
      ev.preventDefault()
      var s = document.getElementById('marketSearch') || document.getElementById('compSearch')
      if (s) s.focus()
    } else if (ev.key === 'Escape') {
      if (state.adminModal) closeAdminModal()
      else if (state.selectedId || state.selectedCompId) closeDetail()
      else if (state.drawerOpen) {
        state.drawerOpen = false
        renderLoadoutDrawer(false)
      } else if (state.navDrawerOpen) {
        state.navDrawerOpen = false
        var drw = document.getElementById('navDrawer')
        if (drw) drw.classList.remove('is-open')
      } else if (state.packMenuOpen) {
        closePackMenuPopover()
      }
    }
  })

  renderApp()
  hydrateFromToolBay()
})()
