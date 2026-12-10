;(function () {
  'use strict'

  var catalogEl = document.getElementById('catalog-data')
  var catalog = JSON.parse(catalogEl ? catalogEl.textContent || '{}' : '{}')
  var entries = Array.isArray(catalog.entries) ? catalog.entries : []

  var I18N = {
    zh: {
      pageTitle: 'Agent 扩展市场 · DeepSeek Harness',
      brandTitle: 'Agent 扩展市场',
      brandBadge: 'DSH 在线目录',
      brandSub: '面向 DSH 的 Agent 扩展市场 —— 原生兼容 Claude Code、Codex、Cursor、Kimi 与 agent-plugins 插件生态',
      langLabel: '界面语言',
      themeDark: '深色',
      themeLight: '浅色',
      themeAuto: '跟随系统',
      submitPlugin: '提交仓库 / 许愿扩展',
      statPlugins: '已收录扩展',
      statFirstParty: '官方第一方扩展',
      statSkills: '索引技能总数',
      statMcp: '索引连接器总数',
      searchPlaceholder: '搜索扩展名称、作者、能力（如：连接器 / MCP、语言引擎 / LSP、钩子、专家、技能）…',
      clearSearch: '清空',
      allDialects: '全部布局',
      sortFeatured: '排序：精选推荐',
      sortRecent: '排序：最近更新',
      sortCapabilities: '排序：能力数量',
      filterCapabilities: '能力表面',
      filterCategories: '分类标签',
      firstPartyOnly: '仅看第一方',
      capLabels: {
        skills: '技能',
        commands: '快捷指令',
        agents: '专家',
        mcp: '连接器',
        lsp: '语言引擎',
        hooks: '钩子'
      },
      catLabels: {
        all: '全部',
        coding: '工程研发',
        workflow: '工作流',
        mcp: '连接器',
        security: '安全审计',
        design: '前端设计',
        testing: '测试验证',
        docs: '文档知识',
        devops: '运维部署',
        science: '科研计算',
        collection: '精选聚合'
      },
      resultsCount: '显示 {shown} / {total} 个扩展',
      resetFilters: '重置筛选',
      firstPartyBadge: '第一方扩展',
      featuredBadge: '精选',
      communityBadge: '社区提交 · 待收录',
      communityQueueTitle: '社区新提交 · 待自动收录',
      communityQueueSub: '以下仓库由社区实时提交，等待自动校验合入正式目录；你也可以直接一键导入本机 DSH 试用。',
      viewDetails: '查看详情与安装',
      copyUrlQuick: '复制来源',
      emptyTitle: '没有找到匹配的扩展',
      emptyBody: '试试调整关键词或筛选条件，也可以把你想要的仓库或能力直接提交给我们。',
      close: '关闭',
      repoLink: '打开 GitHub 仓库 ↗',
      dialectLabel: '布局方言',
      updatedLabel: '更新日期',
      authorLabel: '作者',
      highlightsTitle: '核心亮点',
      capabilitiesTitle: '能力分布',
      liveComponentsTitle: '实时扫描组件清单',
      setupTitle: '安装到本机 DSH（零宿主改动 · 4 种即用方式）',
      setupPrimaryTitle: '1. 推荐：一键对话安装 / 本地 DSH Web 直达',
      setupPrimaryHint: '无需改动 DSH 客户端：发送口令给 DSH 对话即可预览确认安装，或直接打开本地 DSH Web 导入弹窗。',
      setupPrimaryCopyLink: '复制导入链接',
      setupModeLinkTitle: '2. 复制结构化导入链接（粘贴到插件「市场 → 通过链接导入」，自动预填分支与扩展）',
      setupWebUrlLabel: '本机 DSH Web 地址',
      setupWebOpenBtn: '打开本地 DSH Web 导入',
      subWebBtnLabel: 'DSH Web 导入 ↗',
      setupMode1Title: '3. 复制来源 Git 地址（粘贴到 DSH「设置 → Agent 扩展 → 添加来源」）',
      setupMode1Btn: '复制来源地址',
      setupMode2Title: '4. 复制 dsh CLI 安装指引',
      setupMode2Btn: '复制 CLI 安装指引',
      setupMode3Btn: '复制给 DSH 的一句话安装口令',
      copiedToast: '已复制到剪贴板',
      copyFailedToast: '复制失败，请手动选中复制',
      feedbackTitle: '主动提交收录 / 许愿扩展',
      feedbackSubtitle: '可直接提交开源仓库进入待收录队列，或提交能力许愿与问题反馈。',
      tabSubmitRepo: '提交仓库收录',
      tabFeedback: '许愿 / 反馈',
      subUrlLabel: 'Git 仓库 HTTPS 地址 *',
      subUrlPlaceholder: 'https://github.com/owner/repo',
      subBranchLabel: '分支（可选）',
      subBranchPlaceholder: 'main',
      subDialectLabel: '布局方言',
      subCategoryLabel: '分类',
      subNameZhLabel: '扩展中文名称（可选）',
      subNameEnLabel: '扩展英文名称 *',
      subSummaryZhLabel: '中文简介（可选）',
      subSummaryEnLabel: '英文简介 *',
      subCapsLabel: '包含能力',
      subSubmitterLabel: '提交者联系方式（选填）',
      subSubmitterPlaceholder: 'GitHub ID / 邮箱',
      subInvalidUrl: '请输入合法的 https:// GitHub/Git 仓库地址',
      subMissingRequired: '请至少填写合法仓库地址、英文名称与英文简介',
      subDuplicate: '该仓库已存在于目录或社区待审核队列中：{name}',
      subSuccess: '已提交到社区待收录队列，感谢贡献！',
      subOffline: '当前不在 ToolBay 沙箱内：已复制结构化收录 JSON 到剪贴板。',
      subSubmitBtn: '提交收录申请',
      feedbackContentLabel: '扩展需求描述 / 使用卡点',
      feedbackContentPlaceholder: '例如：希望支持某某连接器，或希望增加某类自动化工作流…',
      feedbackContactLabel: '联系方式（选填）',
      feedbackContactPlaceholder: 'GitHub 账号 / 邮箱（方便反馈进展）',
      feedbackSubmit: '提交反馈',
      feedbackSuccess: '感谢提交！我们已收到你的建议与许愿。',
      feedbackOffline: '当前为离线预览模式，已将你的提交内容复制到剪贴板，欢迎提交至 GitHub Issues。',
      feedbackEmpty: '请先填写具体需求或反馈内容',
      footerBuilt: '构建自 {count} 个真实仓库来源（含 {fp} 个第一方本地实时扫描扩展）',
      footerPresetNote: '在 DSH 中添加「来源」后即可按需启用「扩展」，并在单个会话通过「预设」自由切换。'
    },
    en: {
      pageTitle: 'Agent Plugins Directory · DeepSeek Harness',
      brandTitle: 'Agent Plugins Directory',
      brandBadge: 'DSH Online Catalog',
      brandSub: 'Agent Plugins for DeepSeek Harness — install Claude Code, Codex, Cursor, Kimi, and agent-plugins repositories in place',
      langLabel: 'Language',
      themeDark: 'Dark',
      themeLight: 'Light',
      themeAuto: 'Auto',
      submitPlugin: 'Submit / Request Plugin',
      statPlugins: 'Curated Plugins',
      statFirstParty: 'First-Party Plugins',
      statSkills: 'Indexed Skills',
      statMcp: 'Indexed MCP Servers',
      searchPlaceholder: 'Search plugins, authors, capabilities (e.g. MCP, LSP, Hooks, Commands, Agents, Skills)…',
      clearSearch: 'Clear',
      allDialects: 'All layouts',
      sortFeatured: 'Sort: Featured',
      sortRecent: 'Sort: Recently updated',
      sortCapabilities: 'Sort: Capability count',
      filterCapabilities: 'Capabilities',
      filterCategories: 'Categories',
      firstPartyOnly: 'First-party only',
      capLabels: {
        skills: 'Skills',
        commands: 'Commands',
        agents: 'Agents',
        mcp: 'MCP',
        lsp: 'LSP',
        hooks: 'Hooks'
      },
      catLabels: {
        all: 'All',
        coding: 'Coding',
        workflow: 'Workflow',
        mcp: 'MCP',
        security: 'Security',
        design: 'Design',
        testing: 'Testing',
        docs: 'Docs',
        devops: 'DevOps',
        science: 'Science',
        collection: 'Collections'
      },
      resultsCount: 'Showing {shown} of {total} plugins',
      resetFilters: 'Reset filters',
      firstPartyBadge: 'First-Party',
      featuredBadge: 'Featured',
      communityBadge: 'Community · Pending',
      communityQueueTitle: 'Community Submissions (Pending Auto-Ingest)',
      communityQueueSub: 'Recently submitted repositories awaiting scheduled catalog ingestion — you can already 1-click import them below.',
      viewDetails: 'Details & Setup',
      copyUrlQuick: 'Copy Source',
      emptyTitle: 'No matching plugins found',
      emptyBody: 'Try another search query or clear filters, or submit the repository you would like us to index.',
      close: 'Close',
      repoLink: 'Open GitHub Repository ↗',
      dialectLabel: 'Layout dialect',
      updatedLabel: 'Updated',
      authorLabel: 'Author',
      highlightsTitle: 'Highlights',
      capabilitiesTitle: 'Capability Breakdown',
      liveComponentsTitle: 'Live Scanned Components',
      setupTitle: 'Install to Local DSH (Zero Host Changes · 4 Ready Modes)',
      setupPrimaryTitle: '1. Recommended: Chat Prompt or Local DSH Web Direct Import',
      setupPrimaryHint: 'Works out of the box with no host changes: send the prompt to DSH chat or jump straight to your local DSH Web import modal.',
      setupPrimaryCopyLink: 'Copy Import Link',
      setupModeLinkTitle: '2. Structured Import Link (paste into Market -> Import via Link with branch & plugin prefilled)',
      setupWebUrlLabel: 'Local DSH Web URL',
      setupWebOpenBtn: 'Open in Local DSH Web',
      subWebBtnLabel: 'DSH Web ↗',
      setupMode1Title: '3. Source Git URL (paste into DSH Settings -> Agent Plugins -> Add Source)',
      setupMode1Btn: 'Copy source URL',
      setupMode2Title: '4. dsh CLI Install Steps',
      setupMode2Btn: 'Copy CLI install steps',
      setupMode3Btn: 'Copy DSH chat install prompt',
      copiedToast: 'Copied to clipboard',
      copyFailedToast: 'Copy failed — please select and copy manually',
      feedbackTitle: 'Submit Repository / Request Plugin',
      feedbackSubtitle: 'Submit an open-source repository directly to the directory queue, or share feature requests.',
      tabSubmitRepo: 'Submit Repository',
      tabFeedback: 'Request / Feedback',
      subUrlLabel: 'Git Repository HTTPS URL *',
      subUrlPlaceholder: 'https://github.com/owner/repo',
      subBranchLabel: 'Branch (optional)',
      subBranchPlaceholder: 'main',
      subDialectLabel: 'Layout dialect',
      subCategoryLabel: 'Category',
      subNameZhLabel: 'Chinese display name (optional)',
      subNameEnLabel: 'Plugin name *',
      subSummaryZhLabel: 'Chinese summary (optional)',
      subSummaryEnLabel: 'Short English summary *',
      subCapsLabel: 'Included capabilities',
      subSubmitterLabel: 'Contact (optional)',
      subSubmitterPlaceholder: 'GitHub handle or email',
      subInvalidUrl: 'Please enter a valid https:// Git repository URL.',
      subMissingRequired: 'Please fill in a valid https:// URL, plugin name, and summary.',
      subDuplicate: 'This repository is already indexed or queued: {name}',
      subSuccess: 'Submitted to the community queue — thank you!',
      subOffline: 'Outside ToolBay sandbox — copied structured submission JSON to clipboard.',
      subSubmitBtn: 'Submit Repository',
      feedbackContentLabel: 'Plugin request or feedback',
      feedbackContentPlaceholder: 'e.g. Support for a workflow skill, MCP connector, or UX suggestion...',
      feedbackContactLabel: 'Contact (optional)',
      feedbackContactPlaceholder: 'GitHub handle or email',
      feedbackSubmit: 'Submit Feedback',
      feedbackSuccess: 'Thank you! Your feedback has been recorded.',
      feedbackOffline: 'Running outside ToolBay sandbox — copied your formatted feedback to clipboard.',
      feedbackEmpty: 'Please enter a description first.',
      footerBuilt: 'Built from {count} curated sources ({fp} first-party plugins scanned live from disk)',
      footerPresetNote: 'Add a Source in DSH, enable each Plugin, and switch combinations per session with a Preset.'
    },
    ja: {
      pageTitle: 'Agent プラグインディレクトリ · DeepSeek Harness',
      brandTitle: 'Agent プラグインディレクトリ',
      brandBadge: 'DSH オンラインディレクトリ',
      brandSub: 'DeepSeek Harness 向けプラグイン市場 — Claude Code / Codex / Cursor / Kimi / agent-plugins リポジトリをそのまま導入',
      langLabel: '言語',
      themeDark: 'ダーク',
      themeLight: 'ライト',
      themeAuto: 'システム設定',
      submitPlugin: 'リポジトリ登録 / 要望',
      statPlugins: '収録プラグイン',
      statFirstParty: '公式ファーストパーティ',
      statSkills: '収録 Skills 数',
      statMcp: '収録 MCP サーバー',
      searchPlaceholder: 'プラグイン名・作成者・機能 (MCP, LSP, Hooks, Commands, Agents, Skills) を検索…',
      clearSearch: 'クリア',
      allDialects: 'すべての形式',
      sortFeatured: '並び順：おすすめ',
      sortRecent: '並び順：最近更新',
      sortCapabilities: '並び順：機能数',
      filterCapabilities: '機能別',
      filterCategories: 'カテゴリ',
      firstPartyOnly: '公式のみ',
      capLabels: {
        skills: 'Skills',
        commands: 'Commands',
        agents: 'Agents',
        mcp: 'MCP',
        lsp: 'LSP',
        hooks: 'Hooks'
      },
      catLabels: {
        all: 'すべて',
        coding: '開発支援',
        workflow: 'ワークフロー',
        mcp: 'MCP',
        security: 'セキュリティ',
        design: 'デザイン',
        testing: 'テスト',
        docs: 'ドキュメント',
        devops: 'DevOps',
        science: '研究計算',
        collection: 'コレクション'
      },
      resultsCount: '{total} 件中 {shown} 件を表示',
      resetFilters: 'リセット',
      firstPartyBadge: '公式',
      featuredBadge: '注目',
      communityBadge: 'コミュニティ投稿・審査待ち',
      communityQueueTitle: 'コミュニティ投稿（自動取り込み待ち）',
      communityQueueSub: 'コミュニティから投稿された最新リポジトリです。ワンクリックですぐに DSH へ取り込めます。',
      viewDetails: '詳細と導入手順',
      copyUrlQuick: 'ソースをコピー',
      emptyTitle: '一致するプラグインが見つかりません',
      emptyBody: 'キーワードやフィルタを変更するか、掲載してほしいリポジトリを投稿してください。',
      close: '閉じる',
      repoLink: 'GitHub リポジトリを開く ↗',
      dialectLabel: '形式',
      updatedLabel: '更新日',
      authorLabel: '作成者',
      highlightsTitle: '主な特徴',
      capabilitiesTitle: '機能内訳',
      liveComponentsTitle: '収録コンポーネント一覧',
      setupTitle: 'ローカル DSH への導入（すぐに使える 4 つの方法）',
      setupPrimaryTitle: '1. おすすめ：DSH チャット導入 / ローカル DSH Web 直接起動',
      setupPrimaryHint: 'DSH 本体の変更は不要です。チャットへ送信するか、ローカル DSH Web の導入画面を直接開けます。',
      setupPrimaryCopyLink: '導入リンクをコピー',
      setupModeLinkTitle: '2. 構造化導入リンク（プラグインの「リンクから導入」に貼り付け）',
      setupWebUrlLabel: 'ローカル DSH Web URL',
      setupWebOpenBtn: 'ローカル DSH Web で開く',
      subWebBtnLabel: 'DSH Web ↗',
      setupMode1Title: '3. ソース Git URL をコピー（DSH 設定 → ソース追加 に貼り付け）',
      setupMode1Btn: 'ソース URL をコピー',
      setupMode2Title: '4. dsh CLI 導入手順をコピー',
      setupMode2Btn: 'CLI 手順をコピー',
      setupMode3Btn: '導入プロンプトをコピー',
      copiedToast: 'クリップボードにコピーしました',
      copyFailedToast: 'コピーに失敗しました。手動で選択してコピーしてください',
      feedbackTitle: 'リポジトリ登録 / 機能要望',
      feedbackSubtitle: 'ディレクトリへ掲載する GitHub リポジトリを送信するか、要望をお送りください。',
      tabSubmitRepo: 'リポジトリを投稿',
      tabFeedback: '要望・フィードバック',
      subUrlLabel: 'Git リポジトリ HTTPS URL *',
      subUrlPlaceholder: 'https://github.com/owner/repo',
      subBranchLabel: 'ブランチ（任意）',
      subBranchPlaceholder: 'main',
      subDialectLabel: 'プラグイン形式',
      subCategoryLabel: 'カテゴリ',
      subNameZhLabel: '中国語名（任意）',
      subNameEnLabel: 'プラグイン名 *',
      subSummaryZhLabel: '中国語概要（任意）',
      subSummaryEnLabel: '英語概要 *',
      subCapsLabel: '含まれる機能',
      subSubmitterLabel: '連絡先（任意）',
      subSubmitterPlaceholder: 'GitHub ID / メール',
      subInvalidUrl: '有効な https:// Git リポジトリ URL を入力してください。',
      subMissingRequired: '有効な URL、プラグイン名、概要を入力してください。',
      subDuplicate: 'このリポジトリはすでに登録済みです: {name}',
      subSuccess: 'コミュニティ待機列に投稿されました。ありがとうございます！',
      subOffline: 'オフラインモード：投稿 JSON をクリップボードにコピーしました。',
      subSubmitBtn: '登録を申請する',
      feedbackContentLabel: '要望・フィードバック内容',
      feedbackContentPlaceholder: '例：対応してほしい MCP サーバーやワークフローなど…',
      feedbackContactLabel: '連絡先（任意）',
      feedbackContactPlaceholder: 'GitHub ID またはメール',
      feedbackSubmit: '送信する',
      feedbackSuccess: '送信が完了しました。ご協力ありがとうございます！',
      feedbackOffline: 'オフラインモード：内容をクリップボードにコピーしました。',
      feedbackEmpty: '内容を入力してください。',
      footerBuilt: '収録済み {count} 件のソースから構築（公式 {fp} 件をローカルスキャン）',
      footerPresetNote: 'DSH に「ソース」を追加してプラグインを有効化し、セッションごとに Preset で切り替えられます。'
    }
  }

  var ALIAS_GROUPS = [
    ['mcp', 'server', 'connector', 'connectors', '\u8fde\u63a5\u5668'],
    ['lsp', 'language server', 'language engine', '\u8bed\u8a00\u5f15\u64ce'],
    ['hooks', 'hook', '\u94a9\u5b50'],
    ['command', 'commands', 'slash', '\u547d\u4ee4', '\u5feb\u6377\u6307\u4ee4'],
    ['agent', 'agents', 'subagent', '\u89d2\u8272', '\u4e13\u5bb6'],
    ['plugin', 'plugins', '\u6269\u5c55', '\u5957\u4ef6', 's\x75ite', 's\x75ites'],
    ['skill', 'skills', '\u6280\u80fd'],
    ['preset', 'presets', '\u9884\u8bbe'],
    ['source', 'sources', '\u6765\u6e90']
  ]

  var CAP_KEYS = ['skills', 'commands', 'agents', 'mcp', 'lsp', 'hooks']
  var CAT_KEYS = ['all', 'coding', 'workflow', 'mcp', 'security', 'design', 'testing', 'docs', 'devops', 'science', 'collection']
  var DIALECT_CHOICES = ['auto', 'agent-plugins', 'claude-code', 'codex', 'cursor', 'kimi', 'universal', 'skill-collection', 'mcp']

  function readStorage(key, fallback) {
    try {
      var val = window.localStorage.getItem(key)
      return val || fallback
    } catch (_err) {
      return fallback
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch (_err) {
      // ignore storage errors under strict sandbox
    }
  }

  function detectLocale() {
    var saved = readStorage('dsh_market_locale', '')
    if (saved === 'zh' || saved === 'en' || saved === 'ja') return saved
    var nav = (navigator.language || 'zh').toLowerCase()
    if (nav.indexOf('ja') === 0) return 'ja'
    if (nav.indexOf('zh') === 0) return 'zh'
    return 'en'
  }

  function canonicalGitUrl(raw) {
    return String(raw || '')
      .trim()
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '')
      .toLowerCase()
  }

  function validateHttpsRepo(raw) {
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

  function pickText(map, locale, fallback) {
    if (!map || typeof map !== 'object') return fallback || ''
    return map[locale] || map.en || map.zh || fallback || ''
  }

  function pickList(map, locale) {
    if (!map || typeof map !== 'object') return []
    return map[locale] || map.en || map.zh || []
  }

  var state = {
    locale: detectLocale(),
    theme: readStorage('dsh_market_theme', 'auto'),
    dshWebUrl: readStorage('dsh_market_web_url', 'http://localhost:3721'),
    query: '',
    dialect: 'all',
    category: 'all',
    sort: 'featured',
    firstPartyOnly: false,
    caps: {},
    selectedId: null,
    feedbackOpen: false,
    modalTab: 'submit',
    feedbackPresetText: '',
    communitySubmissions: []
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

  function safeTrack(eventName) {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.track === 'function') {
        window.ToolBay.track(eventName)
      }
    } catch (_err) {
      // ignore offline telemetry failure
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

  function loadCommunitySubmissions() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function') {
        Promise.resolve(window.ToolBay.table('submissions').list(100))
          .then(function (rows) {
            if (!Array.isArray(rows)) return
            var known = {}
            entries.forEach(function (e) {
              known[canonicalGitUrl(e.sourceUrl || e.repoUrl)] = true
            })
            var pending = []
            var seenSub = {}
            rows.forEach(function (row) {
              var d = (row && row.data) || row || {}
              var url = validateHttpsRepo(d.repoUrl || d.canonicalUrl || '')
              if (!url) return
              var c = canonicalGitUrl(url)
              if (known[c] || seenSub[c]) return
              if (d.status && d.status !== 'pending') return
              seenSub[c] = true
              pending.push({
                rowId: row.id || c,
                repoUrl: url,
                canonicalUrl: c,
                branch: d.branch || '',
                dialect: d.dialect || 'auto',
                category: d.category || 'coding',
                capabilities: Array.isArray(d.capabilities) ? d.capabilities : [],
                name: { zh: d.nameZh || d.nameEn || url, en: d.nameEn || d.nameZh || url, ja: d.nameEn || d.nameZh || url },
                summary: { zh: d.summaryZh || d.summaryEn || '', en: d.summaryEn || d.summaryZh || '', ja: d.summaryEn || d.summaryZh || '' },
                submitter: d.submitter || 'community'
              })
            })
            state.communitySubmissions = pending
            renderCommunityQueue()
          })
          .catch(function () {
            // ignore table read errors offline
          })
      }
    } catch (_err) {
      // ignore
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
      (entry.dialects || []).join(' '),
      (entry.categories || []).join(' '),
      (entry.tags || []).join(' '),
      entry.summary && entry.summary.zh,
      entry.summary && entry.summary.en,
      entry.summary && entry.summary.ja,
      entry.description && entry.description.zh,
      entry.description && entry.description.en,
      entry.description && entry.description.ja
    ]
    if (entry.components) {
      CAP_KEYS.forEach(function (cap) {
        if (Array.isArray(entry.components[cap])) {
          parts.push(entry.components[cap].join(' '))
        }
      })
    }
    CAP_KEYS.forEach(function (cap) {
      if (entry.capabilities && entry.capabilities[cap] > 0) {
        parts.push(cap)
        parts.push(I18N.zh.capLabels[cap])
        parts.push(I18N.en.capLabels[cap])
      }
    })
    if (entry.firstParty) parts.push('\u7b2c\u4e00\u65b9 first-party official')
    parts.push('\u6269\u5c55 plugin \u6765\u6e90 source')
    return parts.filter(Boolean).join(' ').toLowerCase()
  }

  var searchIndex = entries.map(function (entry) {
    return { entry: entry, haystack: buildSearchHaystack(entry) }
  })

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
      return expandTokenAliases(tok).some(function (v) {
        return item.haystack.indexOf(v) !== -1
      })
    })
  }

  function totalCapCount(entry) {
    var caps = entry.capabilities || {}
    return CAP_KEYS.reduce(function (sum, key) {
      return sum + (Number(caps[key]) || 0)
    }, 0)
  }

  function getFilteredEntries() {
    var activeCaps = CAP_KEYS.filter(function (k) {
      return !!state.caps[k]
    })
    var list = searchIndex
      .filter(function (item) {
        var e = item.entry
        if (state.firstPartyOnly && !e.firstParty) return false
        if (state.dialect !== 'all') {
          var ds = Array.isArray(e.dialects) ? e.dialects : [e.dialect]
          if (ds.indexOf(state.dialect) === -1 && e.dialect !== state.dialect) return false
        }
        if (state.category !== 'all') {
          var cats = Array.isArray(e.categories) ? e.categories : []
          if (cats.indexOf(state.category) === -1) return false
        }
        if (activeCaps.length > 0) {
          var caps = e.capabilities || {}
          if (
            !activeCaps.every(function (ck) {
              return (Number(caps[ck]) || 0) > 0
            })
          ) {
            return false
          }
        }
        return matchesQuery(item, state.query)
      })
      .map(function (item) {
        return item.entry
      })

    list.sort(function (a, b) {
      if (state.sort === 'recent') return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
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

  function allDialects() {
    var seen = {}
    entries.forEach(function (e) {
      if (e.dialect) seen[e.dialect] = true
      ;(e.dialects || []).forEach(function (d) {
        seen[d] = true
      })
    })
    return Object.keys(seen).sort()
  }

  function buildImportDeepLink(url, pluginSelector, branch, kind, prefix) {
    var params = new URLSearchParams()
    params.set('url', url)
    if (pluginSelector) params.set('plugin', pluginSelector)
    if (branch) params.set('branch', branch)
    if (kind && kind !== 'git') params.set('kind', kind)
    return (prefix || 'dsh://agent-plugins/import') + '?' + params.toString()
  }

  function buildDshWebImportUrl(baseUrl, protocolParamsSource) {
    var cleanBase = String(baseUrl || 'http://localhost:3721')
      .trim()
      .replace(/\/+$/, '')
    if (!/^https?:\/\//i.test(cleanBase)) cleanBase = 'http://localhost:3721'
    return cleanBase + '/' + protocolParamsSource
  }

  function setupCommandsFor(entry) {
    var url = entry.sourceUrl || entry.repoUrl
    var target = entry.pluginSelector || entry.name
    var dshLink = buildImportDeepLink(url, entry.pluginSelector || '', entry.branch || '', '', 'dsh://agent-plugins/import')
    var hashPart = buildImportDeepLink(url, entry.pluginSelector || '', entry.branch || '', '', '#/agent-plugins/import')
    var cliSteps = [
      '# 1. Install dsh-agent-plugins-market (skip if already installed)',
      'dsh plugin --profile default add dsh-agent-plugins-market',
      '# 2. In DSH: Settings -> Agent Plugins -> Add Source, paste:',
      url,
      '# 3. Refresh the source and install: ' + target
    ].join('\n')

    var chatPrompt =
      state.locale === 'zh'
        ? '\u8bf7\u5e2e\u6211\u6dfb\u52a0\u6765\u6e90 ' + url + ' \u5e76\u5b89\u88c5 ' + target
        : state.locale === 'ja'
          ? '\u30bd\u30fc\u30b9 ' + url + ' \u3092\u8ffd\u52a0\u3057\u3066 ' + target + ' \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u3066\u304f\u3060\u3055\u3044'
          : 'Please add source ' + url + ' and install ' + target

    return {
      url: url,
      dshLink: dshLink,
      hashPart: hashPart,
      cli: cliSteps,
      chat: chatPrompt
    }
  }

  function renderStats() {
    var totalSkills = entries.reduce(function (s, e) {
      return s + (Number(e.capabilities && e.capabilities.skills) || 0)
    }, 0)
    var totalMcp = entries.reduce(function (s, e) {
      return s + (Number(e.capabilities && e.capabilities.mcp) || 0)
    }, 0)
    var firstPartyCount = entries.filter(function (e) {
      return !!e.firstParty
    }).length

    return (
      '<section class="stats-strip">' +
      '<div class="stat-card"><div class="stat-val">' +
      entries.length +
      '</div><div class="stat-label">' +
      esc(t('statPlugins')) +
      '</div></div>' +
      '<div class="stat-card"><div class="stat-val">' +
      firstPartyCount +
      '</div><div class="stat-label">' +
      esc(t('statFirstParty')) +
      '</div></div>' +
      '<div class="stat-card"><div class="stat-val">' +
      totalSkills +
      '+</div><div class="stat-label">' +
      esc(t('statSkills')) +
      '</div></div>' +
      '<div class="stat-card"><div class="stat-val">' +
      totalMcp +
      '+</div><div class="stat-label">' +
      esc(t('statMcp')) +
      '</div></div>' +
      '</section>'
    )
  }

  function renderCommunityQueue() {
    var region = document.getElementById('community-region')
    if (!region) return
    if (!state.communitySubmissions || state.communitySubmissions.length === 0) {
      region.innerHTML = ''
      return
    }
    var dict = I18N[state.locale] || I18N.en
    var cards = state.communitySubmissions
      .map(function (sub, idx) {
        var title = pickText(sub.name, state.locale, sub.repoUrl)
        var summary = pickText(sub.summary, state.locale, sub.repoUrl)
        var pills = (sub.capabilities || [])
          .map(function (c) {
            return '<span class="cap-pill">' + esc((dict.capLabels && dict.capLabels[c]) || c) + '</span>'
          })
          .join('')
        return (
          '<article class="card">' +
          '<div class="card-head">' +
          '<div class="card-title-wrap"><h3 class="card-title">' +
          esc(title) +
          '</h3><div class="card-author">' +
          esc(sub.submitter) +
          ' · ' +
          esc(sub.dialect) +
          '</div></div>' +
          '<div class="badge-row"><span class="badge badge-community">' +
          esc(t('communityBadge')) +
          '</span></div>' +
          '</div>' +
          '<p class="card-summary">' +
          esc(summary) +
          '</p>' +
          '<div class="cap-list">' +
          pills +
          '</div>' +
          '<div class="card-foot">' +
          '<a class="btn btn-sm" href="' +
          esc(sub.repoUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(t('repoLink')) +
          '</a>' +
          '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="btn btn-sm btn-primary sub-import-btn" data-sub-idx="' +
          idx +
          '">' +
          esc(t('setupPrimaryCopyLink')) +
          '</button>' +
          '<button type="button" class="btn btn-sm sub-web-btn" data-sub-idx="' +
          idx +
          '">' +
          esc(t('subWebBtnLabel')) +
          '</button>' +
          '</div>' +
          '</div>' +
          '</article>'
        )
      })
      .join('')

    region.innerHTML =
      '<section class="community-section">' +
      '<div class="community-head"><div><h2>' +
      esc(t('communityQueueTitle')) +
      '</h2><p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-muted);">' +
      esc(t('communityQueueSub')) +
      '</p></div></div>' +
      '<div class="grid">' +
      cards +
      '</div></section>'

    region.querySelectorAll('.sub-import-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-sub-idx'))
        var sub = state.communitySubmissions[idx]
        if (!sub) return
        var dshLink = buildImportDeepLink(sub.repoUrl, '', sub.branch || '', '', 'dsh://agent-plugins/import')
        safeTrack('one_click_import')
        copyText(dshLink).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })

    region.querySelectorAll('.sub-web-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-sub-idx'))
        var sub = state.communitySubmissions[idx]
        if (!sub) return
        var hashPart = buildImportDeepLink(sub.repoUrl, '', sub.branch || '', '', '#/agent-plugins/import')
        safeTrack('one_click_import')
        window.open(buildDshWebImportUrl(state.dshWebUrl, hashPart), '_blank', 'noopener,noreferrer')
      })
    })
  }

  function renderResults(filtered) {
    var container = document.getElementById('results-region')
    if (!container) return

    var countEl = document.getElementById('results-count')
    if (countEl) countEl.textContent = t('resultsCount', { shown: filtered.length, total: entries.length })

    if (filtered.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
        '<h3>' +
        esc(t('emptyTitle')) +
        '</h3>' +
        '<p>' +
        esc(t('emptyBody')) +
        '</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn" id="empty-reset-btn">' +
        esc(t('resetFilters')) +
        '</button>' +
        '<button type="button" class="btn btn-primary" id="empty-request-btn">' +
        esc(t('submitPlugin')) +
        '</button>' +
        '</div>' +
        '</div>'
      var resetBtn = document.getElementById('empty-reset-btn')
      if (resetBtn) resetBtn.addEventListener('click', resetFilters)
      var reqBtn = document.getElementById('empty-request-btn')
      if (reqBtn) {
        reqBtn.addEventListener('click', function () {
          openFeedback(state.query, 'feedback')
        })
      }
      return
    }

    var dict = I18N[state.locale] || I18N.en
    var html = '<div class="grid">'
    filtered.forEach(function (entry) {
      var summary = pickText(entry.summary, state.locale, '')
      var caps = entry.capabilities || {}
      var capPills = CAP_KEYS.filter(function (k) {
        return (Number(caps[k]) || 0) > 0
      })
        .map(function (k) {
          return '<span class="cap-pill">' + esc(dict.capLabels[k]) + ' · ' + Number(caps[k]) + '</span>'
        })
        .join('')

      var badges = ''
      if (entry.firstParty) badges += '<span class="badge badge-fp">' + esc(t('firstPartyBadge')) + '</span>'
      else if (entry.featured) badges += '<span class="badge">' + esc(t('featuredBadge')) + '</span>'
      badges += '<span class="badge">' + esc(entry.dialect) + '</span>'

      var dialectsList = (entry.dialects || [entry.dialect]).slice(0, 3).join(' · ')
      html +=
        '<article class="card" data-plugin-id="' +
        esc(entry.id) +
        '" tabindex="0">' +
        '<div class="card-head">' +
        '<div class="card-title-wrap"><h2 class="card-title">' +
        esc(entry.name) +
        '</h2><div class="card-author">' +
        esc(entry.author) +
        '</div></div>' +
        '<div class="badge-row">' +
        badges +
        '</div>' +
        '</div>' +
        '<p class="card-summary">' +
        esc(summary) +
        '</p>' +
        '<div class="cap-list">' +
        capPills +
        '</div>' +
        '<div class="card-foot">' +
        '<span class="dialect-tags">' +
        esc(dialectsList) +
        '</span>' +
        '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="btn btn-sm quick-copy-btn" data-copy-id="' +
        esc(entry.id) +
        '">' +
        esc(t('copyUrlQuick')) +
        '</button>' +
        '<button type="button" class="btn btn-sm btn-primary open-detail-btn" data-detail-id="' +
        esc(entry.id) +
        '">' +
        esc(t('viewDetails')) +
        '</button>' +
        '</div>' +
        '</div>' +
        '</article>'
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

    container.querySelectorAll('.open-detail-btn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation()
        openDetail(btn.getAttribute('data-detail-id'))
      })
    })

    container.querySelectorAll('.quick-copy-btn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation()
        var id = btn.getAttribute('data-copy-id')
        var found = entries.find(function (x) {
          return x.id === id
        })
        if (!found) return
        safeTrack('copy_install')
        copyText(found.sourceUrl || found.repoUrl).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function renderApp() {
    document.title = t('pageTitle')
    document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : state.locale === 'ja' ? 'ja' : 'en'
    applyTheme()

    var dict = I18N[state.locale] || I18N.en
    var dialects = allDialects()
    var themeLabel = state.theme === 'dark' ? t('themeDark') : state.theme === 'light' ? t('themeLight') : t('themeAuto')

    var dialectOptions =
      '<option value="all">' +
      esc(t('allDialects')) +
      '</option>' +
      dialects
        .map(function (d) {
          return '<option value="' + esc(d) + '"' + (state.dialect === d ? ' selected' : '') + '>' + esc(d) + '</option>'
        })
        .join('')

    var capChips =
      '<button type="button" class="chip' +
      (state.firstPartyOnly ? ' active' : '') +
      '" id="fp-toggle-btn">' +
      esc(t('firstPartyOnly')) +
      '</button>' +
      CAP_KEYS.map(function (k) {
        return '<button type="button" class="chip cap-chip' + (state.caps[k] ? ' active' : '') + '" data-cap="' + esc(k) + '">' + esc(dict.capLabels[k]) + '</button>'
      }).join('')

    var catChips = CAT_KEYS.map(function (k) {
      return '<button type="button" class="chip cat-chip' + (state.category === k ? ' active' : '') + '" data-cat="' + esc(k) + '">' + esc(dict.catLabels[k]) + '</button>'
    }).join('')

    var appEl = document.getElementById('app')
    appEl.innerHTML =
      '<header class="topbar">' +
      '<div class="brand">' +
      '<div class="brand-row">' +
      '<span class="brand-mark">DSH</span>' +
      '<h1>' +
      esc(t('brandTitle')) +
      '</h1>' +
      '<span class="brand-pill">' +
      esc(t('brandBadge')) +
      '</span>' +
      '</div>' +
      '<p class="brand-sub">' +
      esc(t('brandSub')) +
      '</p>' +
      '</div>' +
      '<div class="topbar-actions">' +
      '<button type="button" class="btn" id="theme-btn">' +
      esc(themeLabel) +
      '</button>' +
      '<select id="lang-select" class="select-control" aria-label="' +
      esc(t('langLabel')) +
      '">' +
      '<option value="zh"' +
      (state.locale === 'zh' ? ' selected' : '') +
      '>简体中文</option>' +
      '<option value="en"' +
      (state.locale === 'en' ? ' selected' : '') +
      '>English</option>' +
      '<option value="ja"' +
      (state.locale === 'ja' ? ' selected' : '') +
      '>日本語</option>' +
      '</select>' +
      '<button type="button" class="btn btn-primary" id="feedback-open-btn">' +
      esc(t('submitPlugin')) +
      '</button>' +
      '</div>' +
      '</header>' +
      renderStats() +
      '<section class="controls">' +
      '<div class="search-row">' +
      '<div class="search-box">' +
      '<input id="search-input" class="search-input" type="search" value="' +
      esc(state.query) +
      '" placeholder="' +
      esc(t('searchPlaceholder')) +
      '" />' +
      (state.query ? '<button type="button" class="search-clear" id="search-clear-btn" aria-label="' + esc(t('clearSearch')) + '">×</button>' : '') +
      '</div>' +
      '<div class="select-group">' +
      '<select id="dialect-select" class="select-control" aria-label="' +
      esc(t('dialectLabel')) +
      '">' +
      dialectOptions +
      '</select>' +
      '<select id="sort-select" class="select-control">' +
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
      '</select>' +
      '</div>' +
      '</div>' +
      '<div class="filter-row">' +
      '<span class="filter-label">' +
      esc(t('filterCapabilities')) +
      '</span>' +
      capChips +
      '</div>' +
      '<div class="filter-row">' +
      '<span class="filter-label">' +
      esc(t('filterCategories')) +
      '</span>' +
      catChips +
      '</div>' +
      '</section>' +
      '<div class="results-meta">' +
      '<span id="results-count"></span>' +
      '<button type="button" class="btn btn-sm" id="reset-btn">' +
      esc(t('resetFilters')) +
      '</button>' +
      '</div>' +
      '<main id="results-region"></main>' +
      '<div id="community-region"></div>' +
      '<footer class="footer">' +
      '<span>' +
      esc(
        t('footerBuilt', {
          count: entries.length,
          fp: entries.filter(function (x) {
            return !!x.firstParty
          }).length
        })
      ) +
      '</span>' +
      '<span>' +
      esc(t('footerPresetNote')) +
      '</span>' +
      '</footer>'

    bindControls()
    updateResults()
    renderCommunityQueue()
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

  function resetFilters() {
    state.query = ''
    state.dialect = 'all'
    state.category = 'all'
    state.firstPartyOnly = false
    state.caps = {}
    safeTrack('filter')
    renderApp()
  }

  function bindControls() {
    var langSelect = document.getElementById('lang-select')
    if (langSelect) {
      langSelect.addEventListener('change', function () {
        state.locale = langSelect.value
        writeStorage('dsh_market_locale', state.locale)
        renderApp()
        if (state.selectedId) renderDetailModal()
        if (state.feedbackOpen) renderFeedbackModal()
      })
    }

    var themeBtn = document.getElementById('theme-btn')
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var order = ['auto', 'light', 'dark']
        var next = order[(order.indexOf(state.theme) + 1) % order.length]
        state.theme = next
        writeStorage('dsh_market_theme', next)
        renderApp()
      })
    }

    var fbOpenBtn = document.getElementById('feedback-open-btn')
    if (fbOpenBtn) {
      fbOpenBtn.addEventListener('click', function () {
        openFeedback('', 'submit')
      })
    }

    var searchInput = document.getElementById('search-input')
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.query = searchInput.value
        if (searchTimer) clearTimeout(searchTimer)
        searchTimer = setTimeout(function () {
          if (state.query.trim()) safeTrack('search')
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

    var dialectSelect = document.getElementById('dialect-select')
    if (dialectSelect) {
      dialectSelect.addEventListener('change', function () {
        state.dialect = dialectSelect.value
        safeTrack('filter')
        updateResults()
      })
    }

    var sortSelect = document.getElementById('sort-select')
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        state.sort = sortSelect.value
        safeTrack('filter')
        updateResults()
      })
    }

    var fpBtn = document.getElementById('fp-toggle-btn')
    if (fpBtn) {
      fpBtn.addEventListener('click', function () {
        state.firstPartyOnly = !state.firstPartyOnly
        fpBtn.classList.toggle('active', state.firstPartyOnly)
        safeTrack('filter')
        updateResults()
      })
    }

    document.querySelectorAll('.cap-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var cap = chip.getAttribute('data-cap')
        state.caps[cap] = !state.caps[cap]
        chip.classList.toggle('active', !!state.caps[cap])
        safeTrack('filter')
        updateResults()
      })
    })

    document.querySelectorAll('.cat-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.category = chip.getAttribute('data-cat')
        document.querySelectorAll('.cat-chip').forEach(function (c) {
          c.classList.toggle('active', c.getAttribute('data-cat') === state.category)
        })
        safeTrack('filter')
        updateResults()
      })
    })

    var resetBtn = document.getElementById('reset-btn')
    if (resetBtn) resetBtn.addEventListener('click', resetFilters)
  }

  function openDetail(id) {
    state.selectedId = id
    safeTrack('open_detail')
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
    var desc = pickText(entry.description, state.locale, pickText(entry.summary, state.locale, ''))
    var highlights = pickList(entry.highlights, state.locale)
    var caps = entry.capabilities || {}
    var cmds = setupCommandsFor(entry)

    var capBoxes = CAP_KEYS.map(function (k) {
      return '<div class="cap-box"><div class="cap-box-num">' + (Number(caps[k]) || 0) + '</div><div class="cap-box-name">' + esc(dict.capLabels[k]) + '</div></div>'
    }).join('')

    var componentsHtml = ''
    if (entry.components) {
      var rows = CAP_KEYS.filter(function (k) {
        return Array.isArray(entry.components[k]) && entry.components[k].length > 0
      }).map(function (k) {
        var pills = entry.components[k]
          .map(function (name) {
            return '<span class="component-pill">' + esc(name) + '</span>'
          })
          .join('')
        return '<div class="component-row"><strong>' + esc(dict.capLabels[k]) + ':</strong>' + pills + '</div>'
      })
      if (rows.length > 0) {
        componentsHtml = '<div class="modal-section"><h3>' + esc(t('liveComponentsTitle')) + '</h3><div class="component-groups">' + rows.join('') + '</div></div>'
      }
    }

    var highlightsHtml = ''
    if (highlights.length > 0) {
      highlightsHtml =
        '<div class="modal-section"><h3>' +
        esc(t('highlightsTitle')) +
        '</h3><ul class="highlights-list">' +
        highlights
          .map(function (h) {
            return '<li>' + esc(h) + '</li>'
          })
          .join('') +
        '</ul></div>'
    }

    modal.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<div><h2 id="detail-title">' +
      esc(entry.name) +
      '</h2><div class="card-author">' +
      esc(t('authorLabel')) +
      ': ' +
      esc(entry.author) +
      ' · ' +
      esc(t('dialectLabel')) +
      ': ' +
      esc((entry.dialects || [entry.dialect]).join(', ')) +
      ' · ' +
      esc(t('updatedLabel')) +
      ': ' +
      esc(entry.updatedAt || '') +
      '</div></div>' +
      '<button type="button" class="modal-close" id="detail-close-btn">' +
      esc(t('close')) +
      '</button>' +
      '</div>' +
      '<p style="margin:0;color:var(--text-muted);font-size:0.93rem;">' +
      esc(desc) +
      '</p>' +
      '<div><a class="btn btn-sm" href="' +
      esc(entry.repoUrl) +
      '" target="_blank" rel="noopener noreferrer">' +
      esc(t('repoLink')) +
      '</a></div>' +
      '<div class="modal-section"><h3>' +
      esc(t('capabilitiesTitle')) +
      '</h3><div class="cap-grid">' +
      capBoxes +
      '</div></div>' +
      componentsHtml +
      highlightsHtml +
      '<div class="modal-section"><h3>' +
      esc(t('setupTitle')) +
      '</h3><div class="setup-modes">' +
      '<div class="setup-box setup-box-primary">' +
      '<div class="setup-box-head">' +
      '<span class="setup-box-title">' +
      esc(t('setupPrimaryTitle')) +
      '</span>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-sm btn-primary copy-mode-btn" data-mode="chat">' +
      esc(t('setupMode3Btn')) +
      '</button>' +
      '<button type="button" class="btn btn-sm copy-mode-btn" data-mode="dshLink">' +
      esc(t('setupPrimaryCopyLink')) +
      '</button>' +
      '</div>' +
      '</div>' +
      '<pre class="setup-code">' +
      esc(cmds.chat) +
      '</pre>' +
      '<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;">' +
      esc(t('setupPrimaryHint')) +
      '</div>' +
      '<div class="dsh-web-row">' +
      '<input id="dsh-web-url-input" class="dsh-web-input" type="url" value="' +
      esc(state.dshWebUrl) +
      '" aria-label="' +
      esc(t('setupWebUrlLabel')) +
      '" />' +
      '<button type="button" class="btn btn-sm btn-primary" id="dsh-open-web-btn">' +
      esc(t('setupWebOpenBtn')) +
      ' ↗</button>' +
      '</div>' +
      '</div>' +
      '<div class="setup-box"><div class="setup-box-head"><span class="setup-box-title">' +
      esc(t('setupModeLinkTitle')) +
      '</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="dshLink">' +
      esc(t('setupPrimaryCopyLink')) +
      '</button></div><pre class="setup-code">' +
      esc(cmds.dshLink) +
      '</pre></div>' +
      '<div class="setup-box"><div class="setup-box-head"><span class="setup-box-title">' +
      esc(t('setupMode1Title')) +
      '</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="url">' +
      esc(t('setupMode1Btn')) +
      '</button></div><pre class="setup-code">' +
      esc(cmds.url) +
      '</pre></div>' +
      '<div class="setup-box"><div class="setup-box-head"><span class="setup-box-title">' +
      esc(t('setupMode2Title')) +
      '</span><button type="button" class="btn btn-sm copy-mode-btn" data-mode="cli">' +
      esc(t('setupMode2Btn')) +
      '</button></div><pre class="setup-code">' +
      esc(cmds.cli) +
      '</pre></div>' +
      '</div></div></div>'

    modal.classList.add('open')
    var closeBtn = document.getElementById('detail-close-btn')
    if (closeBtn) closeBtn.addEventListener('click', closeDetail)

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
        safeTrack('one_click_import')
        window.open(buildDshWebImportUrl(base, cmds.hashPart), '_blank', 'noopener,noreferrer')
      })
    }

    modal.querySelectorAll('.copy-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-mode')
        var payload = cmds[mode] || cmds.url
        safeTrack(mode === 'chat' || mode === 'dshLink' ? 'one_click_import' : 'copy_install')
        copyText(payload).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function openFeedback(prefill, tab) {
    state.feedbackOpen = true
    state.modalTab = tab || 'submit'
    state.feedbackPresetText = prefill ? String(prefill) : ''
    renderFeedbackModal()
  }

  function closeFeedback() {
    state.feedbackOpen = false
    var modal = document.getElementById('feedback-modal')
    if (modal) {
      modal.classList.remove('open')
      modal.innerHTML = ''
    }
  }

  function renderFeedbackModal() {
    var modal = document.getElementById('feedback-modal')
    if (!modal || !state.feedbackOpen) return

    var dict = I18N[state.locale] || I18N.en
    var isSubmit = state.modalTab !== 'feedback'

    var submitFormHtml =
      '<form id="sub-form">' +
      '<div class="form-grid-2">' +
      '<div class="form-group"><label for="sub-url">' +
      esc(t('subUrlLabel')) +
      '</label><input id="sub-url" class="form-input" type="url" placeholder="' +
      esc(t('subUrlPlaceholder')) +
      '" /></div>' +
      '<div class="form-group"><label for="sub-branch">' +
      esc(t('subBranchLabel')) +
      '</label><input id="sub-branch" class="form-input" type="text" placeholder="' +
      esc(t('subBranchPlaceholder')) +
      '" /></div>' +
      '</div>' +
      '<div class="form-grid-2">' +
      '<div class="form-group"><label for="sub-name-en">' +
      esc(t('subNameEnLabel')) +
      '</label><input id="sub-name-en" class="form-input" type="text" placeholder="my-awesome-plugin" /></div>' +
      '<div class="form-group"><label for="sub-name-zh">' +
      esc(t('subNameZhLabel')) +
      '</label><input id="sub-name-zh" class="form-input" type="text" /></div>' +
      '</div>' +
      '<div class="form-grid-2">' +
      '<div class="form-group"><label for="sub-dialect">' +
      esc(t('subDialectLabel')) +
      '</label><select id="sub-dialect" class="form-input">' +
      DIALECT_CHOICES.map(function (d) {
        return '<option value="' + esc(d) + '">' + esc(d) + '</option>'
      }).join('') +
      '</select></div>' +
      '<div class="form-group"><label for="sub-category">' +
      esc(t('subCategoryLabel')) +
      '</label><select id="sub-category" class="form-input">' +
      CAT_KEYS.filter(function (c) {
        return c !== 'all'
      })
        .map(function (c) {
          return '<option value="' + esc(c) + '">' + esc(dict.catLabels[c]) + '</option>'
        })
        .join('') +
      '</select></div>' +
      '</div>' +
      '<div class="form-group"><label>' +
      esc(t('subCapsLabel')) +
      '</label><div class="cap-checks">' +
      CAP_KEYS.map(function (cap) {
        return '<label class="cap-check"><input type="checkbox" name="sub-cap" value="' + esc(cap) + '" /> ' + esc(dict.capLabels[cap]) + '</label>'
      }).join('') +
      '</div></div>' +
      '<div class="form-group"><label for="sub-summary-en">' +
      esc(t('subSummaryEnLabel')) +
      '</label><input id="sub-summary-en" class="form-input" type="text" /></div>' +
      '<div class="form-group"><label for="sub-summary-zh">' +
      esc(t('subSummaryZhLabel')) +
      '</label><input id="sub-summary-zh" class="form-input" type="text" /></div>' +
      '<div class="form-group"><label for="sub-submitter">' +
      esc(t('subSubmitterLabel')) +
      '</label><input id="sub-submitter" class="form-input" type="text" placeholder="' +
      esc(t('subSubmitterPlaceholder')) +
      '" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button type="button" class="btn" id="fb-cancel-btn">' +
      esc(t('close')) +
      '</button><button type="submit" class="btn btn-primary">' +
      esc(t('subSubmitBtn')) +
      '</button></div></form>'

    var feedbackFormHtml =
      '<form id="fb-form">' +
      '<div class="form-group"><label for="fb-content">' +
      esc(t('feedbackContentLabel')) +
      '</label><textarea id="fb-content" class="form-textarea" placeholder="' +
      esc(t('feedbackContentPlaceholder')) +
      '">' +
      esc(state.feedbackPresetText) +
      '</textarea></div>' +
      '<div class="form-group"><label for="fb-contact">' +
      esc(t('feedbackContactLabel')) +
      '</label><input id="fb-contact" class="form-input" type="text" placeholder="' +
      esc(t('feedbackContactPlaceholder')) +
      '" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button type="button" class="btn" id="fb-cancel-btn">' +
      esc(t('close')) +
      '</button><button type="submit" class="btn btn-primary">' +
      esc(t('feedbackSubmit')) +
      '</button></div></form>'

    modal.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<div><h2 id="feedback-title">' +
      esc(t('feedbackTitle')) +
      '</h2><p style="margin:6px 0 0;color:var(--text-muted);font-size:0.88rem;">' +
      esc(t('feedbackSubtitle')) +
      '</p></div>' +
      '<button type="button" class="modal-close" id="fb-close-btn">' +
      esc(t('close')) +
      '</button></div>' +
      '<div class="modal-tabs">' +
      '<button type="button" class="modal-tab' +
      (isSubmit ? ' active' : '') +
      '" id="tab-submit-repo">' +
      esc(t('tabSubmitRepo')) +
      '</button>' +
      '<button type="button" class="modal-tab' +
      (!isSubmit ? ' active' : '') +
      '" id="tab-feedback">' +
      esc(t('tabFeedback')) +
      '</button>' +
      '</div>' +
      (isSubmit ? submitFormHtml : feedbackFormHtml) +
      '</div>'

    modal.classList.add('open')
    document.getElementById('fb-close-btn').addEventListener('click', closeFeedback)
    document.getElementById('fb-cancel-btn').addEventListener('click', closeFeedback)
    document.getElementById('tab-submit-repo').addEventListener('click', function () {
      state.modalTab = 'submit'
      renderFeedbackModal()
    })
    document.getElementById('tab-feedback').addEventListener('click', function () {
      state.modalTab = 'feedback'
      renderFeedbackModal()
    })

    if (isSubmit) {
      document.getElementById('sub-form').addEventListener('submit', function (ev) {
        ev.preventDefault()
        var validUrl = validateHttpsRepo(document.getElementById('sub-url').value)
        if (!validUrl) {
          showToast(t('subInvalidUrl'))
          return
        }
        var nameEn = (document.getElementById('sub-name-en').value || '').trim()
        var nameZh = (document.getElementById('sub-name-zh').value || '').trim()
        var sumEn = (document.getElementById('sub-summary-en').value || '').trim()
        var sumZh = (document.getElementById('sub-summary-zh').value || '').trim()
        if (!nameEn || !sumEn) {
          showToast(t('subMissingRequired'))
          return
        }
        var canon = canonicalGitUrl(validUrl)
        var dupCatalog = entries.find(function (e) {
          return canonicalGitUrl(e.sourceUrl || e.repoUrl) === canon
        })
        if (dupCatalog) {
          showToast(t('subDuplicate', { name: dupCatalog.name }))
          return
        }
        var dupSub = (state.communitySubmissions || []).find(function (s) {
          return s.canonicalUrl === canon
        })
        if (dupSub) {
          showToast(t('subDuplicate', { name: pickText(dupSub.name, state.locale, validUrl) }))
          return
        }

        var caps = []
        modal.querySelectorAll('input[name="sub-cap"]:checked').forEach(function (box) {
          caps.push(box.value)
        })
        var parsedUrl = new URL(validUrl)
        var segs = parsedUrl.pathname.split('/').filter(Boolean)
        var payload = {
          repoUrl: validUrl,
          canonicalUrl: canon,
          owner: segs[0] || '',
          repo: (segs[1] || '').replace(/\.git$/i, ''),
          branch: (document.getElementById('sub-branch').value || '').trim(),
          dialect: document.getElementById('sub-dialect').value || 'auto',
          category: document.getElementById('sub-category').value || 'coding',
          capabilities: caps,
          nameZh: nameZh || nameEn,
          nameEn: nameEn,
          summaryZh: sumZh || sumEn,
          summaryEn: sumEn,
          submitter: (document.getElementById('sub-submitter').value || '').trim() || 'community',
          status: 'pending',
          submittedAt: new Date().toISOString()
        }

        safeTrack('submit_plugin')
        if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function') {
          Promise.resolve(window.ToolBay.table('submissions').add(payload))
            .then(function () {
              showToast(t('subSuccess'))
              closeFeedback()
              loadCommunitySubmissions()
            })
            .catch(function () {
              copyText(JSON.stringify(payload, null, 2)).then(function () {
                showToast(t('subOffline'))
                closeFeedback()
              })
            })
        } else {
          copyText(JSON.stringify(payload, null, 2)).then(function () {
            showToast(t('subOffline'))
            closeFeedback()
          })
        }
      })
    } else {
      document.getElementById('fb-form').addEventListener('submit', function (ev) {
        ev.preventDefault()
        var content = (document.getElementById('fb-content').value || '').trim()
        var contact = (document.getElementById('fb-contact').value || '').trim()
        if (!content) {
          showToast(t('feedbackEmpty'))
          return
        }
        if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.feedback === 'function') {
          Promise.resolve(window.ToolBay.feedback({ kind: 'idea', content: content, contact: contact || undefined }))
            .then(function () {
              showToast(t('feedbackSuccess'))
              closeFeedback()
            })
            .catch(function () {
              copyText(content + (contact ? '\nContact: ' + contact : '')).then(function () {
                showToast(t('feedbackOffline'))
                closeFeedback()
              })
            })
        } else {
          copyText(content + (contact ? '\nContact: ' + contact : '')).then(function () {
            showToast(t('feedbackOffline'))
            closeFeedback()
          })
        }
      })
    }
  }

  document.addEventListener('click', function (ev) {
    var detailModal = document.getElementById('detail-modal')
    if (ev.target === detailModal) closeDetail()
    var fbModal = document.getElementById('feedback-modal')
    if (ev.target === fbModal) closeFeedback()
  })

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (state.feedbackOpen) closeFeedback()
      else if (state.selectedId) closeDetail()
    }
  })

  renderApp()
  loadCommunitySubmissions()
})()
