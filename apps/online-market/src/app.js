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
      submitPlugin: '发布压缩包 / 提交仓库',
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
      feedbackTitle: '发布压缩包 / 提交收录 / 许愿扩展',
      feedbackSubtitle: '支持非 Git 用户直接上传或提交压缩包并维护版本，也可提交 Git 开源仓库或功能建议。',
      tabSubmitArchive: '压缩包发布 / 更新版本',
      tabSubmitRepo: 'Git 仓库收录',
      tabFeedback: '许愿 / 反馈',
      archModeNew: '首次发布新扩展',
      archModeRelease: '为已有扩展发布新版本',
      archTargetLabel: '目标扩展包 ID *',
      archTargetSelectDefault: '-- 选择已有扩展 --',
      archTargetCustomLabel: '或输入新版本对应的包 ID（仅当上方选择自定义时）',
      archFileLabel: '选择本地 .zip / .tar.gz 压缩包（浏览器本地预检 + 自动算 SHA-256）',
      archFileHint: '不会主动传出未确认文件；选择压缩包后会在本地浏览器解析目录结构、技能/MCP 数量与 SHA-256 校验码。',
      archInspectPending: '正在本地解析压缩包并计算 SHA-256…',
      archInspectOk: '预检通过：共 {files} 个文件 · 识别为 {dialect} · 技能 {skills} / 连接器 {mcp} / 快捷指令 {commands} / 专家 {agents} · SHA-256: {sha}',
      archInspectShaMissing: '预检完成：{files} 个文件（当前页面非 HTTPS/localhost 环境，无法调用 WebCrypto，请手动填入 SHA-256）',
      archInspectFail: '压缩包解析失败：{err}',
      archInspectUnsafe: '压缩包包含不安全路径（../ 或绝对路径）：{path}',
      archUrlLabel: '压缩包 HTTPS 下载地址（.zip / .tar.gz / .tgz）',
      archUrlPlaceholder: 'https://example.com/releases/my-plugin-1.0.0.zip',
      archUrlHint: '可填 OSS、Gitee/GitHub Release 或 CDN 直链；如当前 ToolBay 已开通 blobs 托管则留空即可自动上传生成直链。',
      archBlobsReadyHint: '检测到 ToolBay.blobs 托管能力：点击提交将自动上传本地文件并生成不可变版本直链。',
      archVersionLabel: '版本号 *',
      archVersionPlaceholder: '1.0.0',
      archChangelogLabel: '版本更新说明（Changelog）',
      archChangelogPlaceholder: '例如：新增 SQL 审查技能并升级连接器配置',
      archSha256Label: 'SHA-256 校验码（64 位十六进制，选择本地压缩包后自动填充）',
      archInvalidUrl: '请输入合法的 .zip / .tar.gz / .tgz / .tar HTTPS 下载地址，或选择支持直传的本地压缩包',
      archInvalidVersion: '请输入合法版本号（1–64 个字符，仅限字母、数字、.、_、+、-）',
      archInvalidSha256: 'SHA-256 必须是 64 位十六进制字符（可留空跳过）',
      archMissingTarget: '请选择或输入要更新版本的目标扩展 ID',
      archMissingRequired: '首次发布请至少填写扩展英文名称与英文简介',
      archDupVersion: '该扩展的版本 {version} 已存在或正在审核队列中',
      archSuccessNew: '压缩包扩展已提交至社区待收录队列！',
      archSuccessRelease: '新版本 v{version} 已提交至版本发布队列！',
      archUploadFail: '压缩包直传失败：{err}',
      archSubmitNewBtn: '发布压缩包扩展',
      archSubmitReleaseBtn: '提交新版本',
      archBadge: '压缩包 · v{version}',
      detailNewRelease: '发布新版本',
      versionSelectLabel: '选择压缩包版本',
      versionHistoryTitle: '版本发布记录（压缩包直链 + SHA-256 校验）',
      downloadArchiveLink: '下载当前版本压缩包 ↗',
      copyShaBtn: '复制 SHA-256',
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
      subSubmitterLabel: '作者 / 联系方式（选填）',
      subSubmitterPlaceholder: 'GitHub ID / 邮箱',
      subInvalidUrl: '请输入合法的 https:// GitHub/Git 仓库地址',
      subMissingRequired: '请至少填写合法仓库地址、英文名称与英文简介',
      subDuplicate: '该来源已存在于目录或社区待审核队列中：{name}',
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
      footerBuilt: '构建自 {count} 个真实来源（含 {fp} 个第一方本地实时扫描扩展）',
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
      submitPlugin: 'Upload Archive / Submit Repo',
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
      feedbackTitle: 'Upload Archive / Submit Repo / Request Plugin',
      feedbackSubtitle: 'Publish a zipped plugin or new version without Git, submit a Git repo, or share feature requests.',
      tabSubmitArchive: 'Archive / Version Release',
      tabSubmitRepo: 'Git Repository',
      tabFeedback: 'Request / Feedback',
      archModeNew: 'Publish new archive plugin',
      archModeRelease: 'Release new version for existing plugin',
      archTargetLabel: 'Target plugin ID *',
      archTargetSelectDefault: '-- Select existing plugin --',
      archTargetCustomLabel: 'Or custom package ID (when Custom is chosen)',
      archFileLabel: 'Pick local .zip / .tar.gz archive (browser inspect + auto SHA-256)',
      archFileHint: 'Inspected locally in your browser to count skills/MCP/commands/agents and compute SHA-256 before submission.',
      archInspectPending: 'Inspecting archive and computing SHA-256…',
      archInspectOk: 'Verified: {files} files · detected {dialect} · Skills {skills} / MCP {mcp} / Commands {commands} / Agents {agents} · SHA-256: {sha}',
      archInspectShaMissing: 'Scanned {files} files (WebCrypto SHA-256 requires HTTPS/localhost; enter SHA-256 manually if needed)',
      archInspectFail: 'Archive inspection failed: {err}',
      archInspectUnsafe: 'Archive contains unsafe path traversal (../ or absolute path): {path}',
      archUrlLabel: 'Archive HTTPS URL (.zip / .tar.gz / .tgz)',
      archUrlPlaceholder: 'https://example.com/releases/my-plugin-1.0.0.zip',
      archUrlHint: 'Paste any direct HTTPS archive URL (Release asset, CDN, OSS). If ToolBay.blobs is enabled, leaving this blank uploads the file directly.',
      archBlobsReadyHint: 'ToolBay.blobs detected: submitting uploads the local archive and issues an immutable release URL.',
      archVersionLabel: 'Version *',
      archVersionPlaceholder: '1.0.0',
      archChangelogLabel: 'Release notes / changelog',
      archChangelogPlaceholder: 'e.g. Added SQL review skill and Postgres MCP config',
      archSha256Label: 'SHA-256 checksum (64 hex chars, auto-filled from local file)',
      archInvalidUrl: 'Enter a valid https:// archive URL ending in .zip, .tar.gz, .tgz, or .tar.',
      archInvalidVersion: 'Enter a valid version (1–64 chars: letters, digits, ., _, +, -).',
      archInvalidSha256: 'SHA-256 must be exactly 64 hex characters (or leave blank).',
      archMissingTarget: 'Select or enter the target plugin ID for this release.',
      archMissingRequired: 'For a new plugin, please enter both its name and short English summary.',
      archDupVersion: 'Version {version} for this plugin already exists or is pending review.',
      archSuccessNew: 'Archive plugin submitted to the community queue!',
      archSuccessRelease: 'Release v{version} submitted to the version queue!',
      archUploadFail: 'Archive upload failed: {err}',
      archSubmitNewBtn: 'Publish Archive Plugin',
      archSubmitReleaseBtn: 'Publish New Version',
      archBadge: 'Archive · v{version}',
      detailNewRelease: 'Release New Version',
      versionSelectLabel: 'Archive version',
      versionHistoryTitle: 'Release History (Verified Archive + SHA-256)',
      downloadArchiveLink: 'Download Current Archive ↗',
      copyShaBtn: 'Copy SHA-256',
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
      subSubmitterLabel: 'Maintainer / Contact (optional)',
      subSubmitterPlaceholder: 'GitHub handle or email',
      subInvalidUrl: 'Please enter a valid https:// Git repository URL.',
      subMissingRequired: 'Please fill in a valid https:// URL, plugin name, and summary.',
      subDuplicate: 'This source is already indexed or queued: {name}',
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
      submitPlugin: 'アーカイブ / リポジトリ投稿',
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
      feedbackTitle: 'アーカイブ公開 / リポジトリ登録 / 要望',
      feedbackSubtitle: 'Git 不要で .zip/.tar.gz アーカイブの公開や新バージョン更新、Git リポジトリの投稿ができます。',
      tabSubmitArchive: 'アーカイブ公開 / 更新',
      tabSubmitRepo: 'Git リポジトリ',
      tabFeedback: '要望・フィードバック',
      archModeNew: '新しいアーカイブを公開',
      archModeRelease: '既存プラグインの新バージョンを公開',
      archTargetLabel: '対象プラグイン ID *',
      archTargetSelectDefault: '-- プラグインを選択 --',
      archTargetCustomLabel: 'カスタム ID（上の一覧にない場合）',
      archFileLabel: 'ローカル .zip / .tar.gz を選択（ブラウザ内チェック + SHA-256 自動計算）',
      archFileHint: 'ファイル構造と Skills/MCP 数・SHA-256 をブラウザ内で検証します。',
      archInspectPending: 'アーカイブを解析して SHA-256 を計算しています…',
      archInspectOk: '検証済み: {files} ファイル · 形式 {dialect} · Skills {skills} / MCP {mcp} / Commands {commands} / Agents {agents} · SHA-256: {sha}',
      archInspectShaMissing: '{files} ファイルをスキャン済み（SHA-256 の自動計算には HTTPS/localhost が必要です）',
      archInspectFail: 'アーカイブ解析エラー: {err}',
      archInspectUnsafe: '不正なパスが含まれています（../ または絶対パス）: {path}',
      archUrlLabel: 'アーカイブ HTTPS URL (.zip / .tar.gz / .tgz)',
      archUrlPlaceholder: 'https://example.com/releases/my-plugin-1.0.0.zip',
      archUrlHint: '直接ダウンロード可能な HTTPS リンクを入力してください（ToolBay.blobs 有効時は空欄で自動アップロード）。',
      archBlobsReadyHint: 'ToolBay.blobs 利用可能：送信時にアーカイブを直接アップロードして不変リンクを発行します。',
      archVersionLabel: 'バージョン *',
      archVersionPlaceholder: '1.0.0',
      archChangelogLabel: '更新履歴（Changelog）',
      archChangelogPlaceholder: '例：SQL レビュースキルを追加し MCP 設定を更新',
      archSha256Label: 'SHA-256 チェックサム（64桁16進数・ファイル選択で自動入力）',
      archInvalidUrl: '.zip / .tar.gz / .tgz / .tar の有効な HTTPS URL を入力してください。',
      archInvalidVersion: '有効なバージョンを入力してください（英数字 . _ + -、64文字以内）。',
      archInvalidSha256: 'SHA-256 は64桁の16進数である必要があります（空欄可）。',
      archMissingTarget: '更新対象のプラグイン ID を選択または入力してください。',
      archMissingRequired: '新規公開にはプラグイン名と英語概要が必須です。',
      archDupVersion: 'このプラグインのバージョン {version} は既に登録または申請中です。',
      archSuccessNew: 'アーカイブをコミュニティ待機列に登録しました！',
      archSuccessRelease: '新バージョン v{version} をリリース待機列に登録しました！',
      archUploadFail: 'アーカイブのアップロードに失敗しました: {err}',
      archSubmitNewBtn: 'アーカイブを公開',
      archSubmitReleaseBtn: '新バージョンを公開',
      archBadge: 'アーカイブ · v{version}',
      detailNewRelease: '新バージョンを公開',
      versionSelectLabel: 'バージョン選択',
      versionHistoryTitle: 'リリース履歴（検証済みアーカイブ + SHA-256）',
      downloadArchiveLink: '現在のアーカイブをダウンロード ↗',
      copyShaBtn: 'SHA-256 をコピー',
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
      subSubmitterLabel: '作成者 / 連絡先（任意）',
      subSubmitterPlaceholder: 'GitHub ID / メール',
      subInvalidUrl: '有効な https:// Git リポジトリ URL を入力してください。',
      subMissingRequired: '有効な URL、プラグイン名、概要を入力してください。',
      subDuplicate: 'このソースはすでに登録済みです: {name}',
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
      .replace(/\/+$/, '')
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

  function validateHttpsArchive(raw) {
    var ok = validateHttpsRepo(raw)
    if (!ok) return null
    try {
      var path = new URL(ok).pathname.toLowerCase()
      if (/\.(zip|tar\.gz|tgz|tar)$/.test(path)) return ok
      return null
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
    if (!sha || typeof sha !== 'string') return ''
    return sha.slice(0, 12)
  }

  function hasToolBayBlobs() {
    return typeof window !== 'undefined' && window.ToolBay && window.ToolBay.blobs && typeof window.ToolBay.blobs.upload === 'function'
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
        if (bytes.length < 10) throw new Error('File too small to be a valid archive')

        // Gzip (.tar.gz / .tgz): magic 0x1f 0x8b
        if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
          return {
            format: 'targz',
            sha256: sha256,
            fileCount: 0,
            dialect: 'auto',
            capabilities: { skills: 0, commands: 0, agents: 0, mcp: 0, lsp: 0, hooks: 0 },
            unsafePath: ''
          }
        }

        // ZIP: locate End of Central Directory (0x06054b50) near tail
        var view = new DataView(buf)
        var minOff = Math.max(0, bytes.length - 65557)
        var eocdOff = -1
        for (var pos = bytes.length - 22; pos >= minOff; pos -= 1) {
          if (view.getUint32(pos, true) === 0x06054b50) {
            eocdOff = pos
            break
          }
        }
        if (eocdOff === -1) {
          throw new Error('Not a valid .zip or .tar.gz archive')
        }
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
    selectedVersion: '',
    feedbackOpen: false,
    modalTab: 'archive',
    feedbackPresetText: '',
    archDraft: {
      mode: 'new',
      targetId: '',
      customTargetId: '',
      file: null,
      inspection: null,
      inspectError: '',
      url: '',
      version: '1.0.0',
      sha256: '',
      changelog: ''
    },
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

  function safeTrack(eventName, props) {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.track === 'function') {
        var merged = Object.assign({ lang: state.locale }, props || {})
        window.ToolBay.track(eventName, merged)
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
              if (d.status && d.status !== 'pending') return
              var isArchive = d.sourceKind === 'archive' || d.submissionType === 'archive_new' || d.submissionType === 'archive_release'
              var url = isArchive ? validateHttpsArchive(d.archiveUrl || d.repoUrl || d.canonicalUrl || '') : validateHttpsRepo(d.repoUrl || d.canonicalUrl || '')
              if (!url) return
              var c = canonicalGitUrl(url)
              var dedupKey = isArchive ? (d.packageId || c) + '@' + (d.version || '') : c
              if (known[c] || seenSub[dedupKey]) return
              seenSub[dedupKey] = true
              pending.push({
                rowId: row.id || dedupKey,
                submissionType: d.submissionType || (isArchive ? 'archive_new' : 'git'),
                sourceKind: isArchive ? 'archive' : 'git',
                packageId: d.packageId || '',
                version: d.version || '',
                sha256: d.sha256 || '',
                changelog: d.changelog || '',
                repoUrl: url,
                canonicalUrl: c,
                branch: d.branch || '',
                dialect: d.dialect || 'auto',
                category: d.category || 'coding',
                capabilities: Array.isArray(d.capabilities) ? d.capabilities : [],
                name: { zh: d.nameZh || d.nameEn || d.packageId || url, en: d.nameEn || d.nameZh || d.packageId || url, ja: d.nameEn || d.nameZh || d.packageId || url },
                summary: {
                  zh: d.changelog || d.summaryZh || d.summaryEn || '',
                  en: d.changelog || d.summaryEn || d.summaryZh || '',
                  ja: d.changelog || d.summaryEn || d.summaryZh || ''
                },
                submitter: d.submitter || 'community',
                submittedAt: d.submittedAt || ''
              })
            })
            state.communitySubmissions = pending
            renderCommunityQueue()
            if (state.selectedId) renderDetailModal()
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

  var searchIndex = []
  function rebuildSearchIndex() {
    searchIndex = entries.map(function (entry) {
      return { entry: entry, haystack: buildSearchHaystack(entry) }
    })
  }
  rebuildSearchIndex()

  function loadLiveCatalogFromKv() {
    try {
      if (typeof window !== 'undefined' && window.ToolBay && window.ToolBay.kv && typeof window.ToolBay.kv.get === 'function') {
        Promise.resolve(window.ToolBay.kv.get('catalog'))
          .then(function (remote) {
            if (!remote || !Array.isArray(remote.entries) || remote.entries.length === 0) return
            entries = remote.entries
            rebuildSearchIndex()
            renderApp()
            if (state.selectedId) renderDetailModal()
          })
          .catch(function () {
            // keep bundled catalog fallback cleanly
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

  function buildDshWebImportUrl(baseUrl, protocolParamsSource) {
    var cleanBase = String(baseUrl || 'http://localhost:3721')
      .trim()
      .replace(/\/+$/, '')
    if (!/^https?:\/\//i.test(cleanBase)) cleanBase = 'http://localhost:3721'
    return cleanBase + '/' + protocolParamsSource
  }

  function versionsForEntry(entry) {
    var list = []
    var seenVer = {}
    ;(state.communitySubmissions || []).forEach(function (sub) {
      if (sub.sourceKind === 'archive' && sub.packageId === entry.id && sub.version && !seenVer[sub.version]) {
        seenVer[sub.version] = true
        list.push({
          version: sub.version,
          archiveUrl: sub.repoUrl,
          sha256: sub.sha256 || '',
          releasedAt: sub.submittedAt ? String(sub.submittedAt).slice(0, 10) : '',
          changelog: sub.changelog || '',
          pending: true
        })
      }
    })
    if (Array.isArray(entry.versions)) {
      entry.versions.forEach(function (v) {
        if (v && v.version && v.archiveUrl && !seenVer[v.version]) {
          seenVer[v.version] = true
          list.push({
            version: v.version,
            archiveUrl: v.archiveUrl,
            sha256: v.sha256 || '',
            releasedAt: v.releasedAt || '',
            changelog: v.changelog || '',
            pending: false
          })
        }
      })
    }
    if (list.length === 0 && entry.sourceKind === 'archive') {
      list.push({
        version: entry.version || '1.0.0',
        archiveUrl: entry.sourceUrl || entry.repoUrl,
        sha256: entry.sha256 || '',
        releasedAt: entry.updatedAt || '',
        changelog: '',
        pending: false
      })
    }
    return list
  }

  function setupCommandsFor(entry, activeRelease) {
    var isArchive = Boolean(activeRelease) || entry.sourceKind === 'archive'
    var url = (activeRelease && activeRelease.archiveUrl) || entry.sourceUrl || entry.repoUrl
    var target = entry.pluginSelector || entry.name
    var sha = (activeRelease && activeRelease.sha256) || entry.sha256 || ''
    var ver = (activeRelease && activeRelease.version) || entry.version || ''
    var kind = isArchive ? 'archive' : ''
    var branch = isArchive ? '' : entry.branch || ''
    var dshLink = buildImportDeepLink(url, entry.pluginSelector || '', branch, kind, 'dsh://agent-plugins/import', sha, ver)
    var hashPart = buildImportDeepLink(url, entry.pluginSelector || '', branch, kind, '#/agent-plugins/import', sha, ver)
    var cliSteps = [
      '# 1. Install dsh-agent-plugins-market (skip if already installed)',
      'dsh plugin --profile default add dsh-agent-plugins-market',
      isArchive ? '# 2. In DSH: Settings -> Agent Plugins -> Add Source -> Select Archive (.zip / .tar.gz):' : '# 2. In DSH: Settings -> Agent Plugins -> Add Source, paste:',
      url,
      isArchive && ver ? '# Version: ' + ver : '',
      isArchive && sha ? '# SHA-256: ' + sha : '',
      '# 3. Refresh the source and install: ' + target
    ]
      .filter(Boolean)
      .join('\n')

    var shaNote = sha ? (state.locale === 'zh' ? '（SHA-256: ' + sha + '）' : state.locale === 'ja' ? ' (SHA-256: ' + sha + ')' : ' (SHA-256: ' + sha + ')') : ''
    var chatPrompt =
      state.locale === 'zh'
        ? '\u8bf7\u5e2e\u6211\u6dfb\u52a0' + (isArchive ? '\u538b\u7f29\u5305' : '') + '\u6765\u6e90 ' + url + shaNote + ' \u5e76\u5b89\u88c5 ' + target
        : state.locale === 'ja'
          ? (isArchive ? '\u30a2\u30fc\u30ab\u30a4\u30d6 ' : '\u30bd\u30fc\u30b9 ') +
            url +
            shaNote +
            ' \u3092\u8ffd\u52a0\u3057\u3066 ' +
            target +
            ' \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u3066\u304f\u3060\u3055\u3044'
          : 'Please add ' + (isArchive ? 'archive ' : '') + 'source ' + url + shaNote + ' and install ' + target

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
        var isArchive = sub.sourceKind === 'archive'
        var pills = (sub.capabilities || [])
          .map(function (c) {
            return '<span class="cap-pill">' + esc((dict.capLabels && dict.capLabels[c]) || c) + '</span>'
          })
          .join('')
        var shaBadge =
          isArchive && sub.sha256
            ? '<button type="button" class="sha-pill sub-sha-btn" data-sha="' + esc(sub.sha256) + '">SHA-256: ' + esc(shortSha(sub.sha256)) + '…</button>'
            : ''
        return (
          '<article class="card">' +
          '<div class="card-head">' +
          '<div class="card-title-wrap"><h3 class="card-title">' +
          esc(title) +
          '</h3><div class="card-author">' +
          esc(sub.submitter) +
          ' · ' +
          esc(sub.dialect) +
          (sub.packageId ? ' · ' + esc(sub.packageId) : '') +
          '</div></div>' +
          '<div class="badge-row">' +
          (isArchive && sub.version ? '<span class="badge badge-archive">' + esc(t('archBadge', { version: sub.version })) + '</span>' : '') +
          '<span class="badge badge-community">' +
          esc(t('communityBadge')) +
          '</span></div>' +
          '</div>' +
          '<p class="card-summary">' +
          esc(summary) +
          '</p>' +
          '<div class="cap-list">' +
          pills +
          shaBadge +
          '</div>' +
          '<div class="card-foot">' +
          '<a class="btn btn-sm" href="' +
          esc(sub.repoUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(isArchive ? t('downloadArchiveLink') : t('repoLink')) +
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

    region.querySelectorAll('.sub-sha-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sha = btn.getAttribute('data-sha') || ''
        if (!sha) return
        copyText(sha).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })

    region.querySelectorAll('.sub-import-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-sub-idx'))
        var sub = state.communitySubmissions[idx]
        if (!sub) return
        var isArchive = sub.sourceKind === 'archive'
        var dshLink = buildImportDeepLink(
          sub.repoUrl,
          '',
          isArchive ? '' : sub.branch || '',
          isArchive ? 'archive' : '',
          'dsh://agent-plugins/import',
          isArchive ? sub.sha256 || '' : '',
          isArchive ? sub.version || '' : ''
        )
        safeTrack('one_click_import', { plugin: sub.packageId || 'community', mode: 'link', kind: isArchive ? 'archive' : 'git' })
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
        var isArchive = sub.sourceKind === 'archive'
        var hashPart = buildImportDeepLink(
          sub.repoUrl,
          '',
          isArchive ? '' : sub.branch || '',
          isArchive ? 'archive' : '',
          '#/agent-plugins/import',
          isArchive ? sub.sha256 || '' : '',
          isArchive ? sub.version || '' : ''
        )
        safeTrack('one_click_import', { plugin: sub.packageId || 'community', mode: 'web', kind: isArchive ? 'archive' : 'git' })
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
        safeTrack('copy_install', { plugin: found.id, mode: 'quick' })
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
    safeTrack('filter', { by: 'reset' })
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
        openFeedback('', 'archive', { mode: 'new' })
      })
    }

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

    var dialectSelect = document.getElementById('dialect-select')
    if (dialectSelect) {
      dialectSelect.addEventListener('change', function () {
        state.dialect = dialectSelect.value
        safeTrack('filter', { by: 'dialect', value: state.dialect })
        updateResults()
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

    var fpBtn = document.getElementById('fp-toggle-btn')
    if (fpBtn) {
      fpBtn.addEventListener('click', function () {
        state.firstPartyOnly = !state.firstPartyOnly
        fpBtn.classList.toggle('active', state.firstPartyOnly)
        safeTrack('filter', { by: 'first_party', value: state.firstPartyOnly ? 'on' : 'off' })
        updateResults()
      })
    }

    document.querySelectorAll('.cap-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var cap = chip.getAttribute('data-cap')
        state.caps[cap] = !state.caps[cap]
        chip.classList.toggle('active', !!state.caps[cap])
        safeTrack('filter', { by: 'cap', value: String(cap || '') })
        updateResults()
      })
    })

    document.querySelectorAll('.cat-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.category = chip.getAttribute('data-cat')
        document.querySelectorAll('.cat-chip').forEach(function (c) {
          c.classList.toggle('active', c.getAttribute('data-cat') === state.category)
        })
        safeTrack('filter', { by: 'category', value: String(state.category || '') })
        updateResults()
      })
    })

    var resetBtn = document.getElementById('reset-btn')
    if (resetBtn) resetBtn.addEventListener('click', resetFilters)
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
    if (activeRelease && state.selectedVersion !== activeRelease.version) {
      state.selectedVersion = activeRelease.version
    }
    var cmds = setupCommandsFor(entry, activeRelease)
    var isArchiveEntry = Boolean(activeRelease) || entry.sourceKind === 'archive'

    var versionsHtml = ''
    if (versions.length > 0) {
      var versionOpts = versions
        .map(function (v) {
          return (
            '<option value="' +
            esc(v.version) +
            '"' +
            (activeRelease && activeRelease.version === v.version ? ' selected' : '') +
            '>v' +
            esc(v.version) +
            (v.pending ? ' (' + esc(t('communityBadge')) + ')' : '') +
            (v.releasedAt ? ' · ' + esc(v.releasedAt) : '') +
            '</option>'
          )
        })
        .join('')
      var historyItems = versions
        .slice(0, 6)
        .map(function (v) {
          return (
            '<div class="version-item">' +
            '<span class="badge badge-archive">v' +
            esc(v.version) +
            '</span>' +
            (v.releasedAt ? '<span style="color:var(--text-muted);font-size:0.78rem;">' + esc(v.releasedAt) + '</span>' : '') +
            (v.sha256 ? '<span class="sha-pill" style="cursor:default;">' + esc(shortSha(v.sha256)) + '…</span>' : '') +
            '<span>' +
            esc(v.changelog || v.archiveUrl) +
            '</span></div>'
          )
        })
        .join('')
      versionsHtml =
        '<div class="modal-section"><h3>' +
        esc(t('versionHistoryTitle')) +
        '</h3>' +
        '<div class="version-bar">' +
        '<label for="detail-version-select" style="font-size:0.84rem;font-weight:600;">' +
        esc(t('versionSelectLabel')) +
        '</label>' +
        '<select id="detail-version-select" class="select-control" style="padding:5px 10px;font-size:0.82rem;">' +
        versionOpts +
        '</select>' +
        (activeRelease && activeRelease.sha256
          ? '<button type="button" class="sha-pill" id="detail-copy-sha-btn">SHA-256: ' + esc(shortSha(activeRelease.sha256)) + '… (' + esc(t('copyShaBtn')) + ')</button>'
          : '') +
        (activeRelease && activeRelease.archiveUrl
          ? '<a class="btn btn-sm" href="' + esc(activeRelease.archiveUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('downloadArchiveLink')) + '</a>'
          : '') +
        '</div>' +
        '<div class="version-list">' +
        historyItems +
        '</div></div>'
    }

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
      '<div class="detail-actions-row"><a class="btn btn-sm" href="' +
      esc((activeRelease && activeRelease.archiveUrl) || entry.repoUrl) +
      '" target="_blank" rel="noopener noreferrer">' +
      esc(isArchiveEntry ? t('downloadArchiveLink') : t('repoLink')) +
      '</a><button type="button" class="btn btn-sm" id="detail-new-release-btn">' +
      esc(t('detailNewRelease')) +
      '</button></div>' +
      '<div class="modal-section"><h3>' +
      esc(t('capabilitiesTitle')) +
      '</h3><div class="cap-grid">' +
      capBoxes +
      '</div></div>' +
      componentsHtml +
      highlightsHtml +
      versionsHtml +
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

    var newRelBtn = document.getElementById('detail-new-release-btn')
    if (newRelBtn) {
      newRelBtn.addEventListener('click', function () {
        var targetId = entry.id
        closeDetail()
        openFeedback('', 'archive', { mode: 'release', targetId: targetId })
      })
    }

    var verSel = document.getElementById('detail-version-select')
    if (verSel) {
      verSel.addEventListener('change', function () {
        state.selectedVersion = verSel.value
        renderDetailModal()
      })
    }

    var copyShaBtn = document.getElementById('detail-copy-sha-btn')
    if (copyShaBtn && activeRelease && activeRelease.sha256) {
      copyShaBtn.addEventListener('click', function () {
        copyText(activeRelease.sha256).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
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
        safeTrack('one_click_import', { plugin: entry.id, mode: 'web', kind: isArchiveEntry ? 'archive' : 'git' })
        window.open(buildDshWebImportUrl(base, cmds.hashPart), '_blank', 'noopener,noreferrer')
      })
    }

    modal.querySelectorAll('.copy-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-mode')
        var payload = cmds[mode] || cmds.url
        safeTrack(mode === 'chat' || mode === 'dshLink' ? 'one_click_import' : 'copy_install', {
          plugin: entry.id,
          mode: String(mode || 'url'),
          kind: isArchiveEntry ? 'archive' : 'git'
        })
        copyText(payload).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function openFeedback(prefill, tab, opts) {
    state.feedbackOpen = true
    state.modalTab = tab || 'archive'
    state.feedbackPresetText = prefill ? String(prefill) : ''
    if (opts && opts.mode) state.archDraft.mode = opts.mode
    if (opts && opts.targetId !== undefined) state.archDraft.targetId = opts.targetId
    if (!opts || opts.keepDraft !== true) {
      if (!opts || !opts.targetId) {
        state.archDraft.file = null
        state.archDraft.inspection = null
        state.archDraft.inspectError = ''
        state.archDraft.url = ''
        state.archDraft.sha256 = ''
        state.archDraft.changelog = ''
      }
    }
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

  function archiveInspectionStatusHtml(draft) {
    if (draft.inspectError) {
      return '<div class="zip-inspect-box error">' + esc(draft.inspectError) + '</div>'
    }
    if (!draft.inspection) return ''
    var ins = draft.inspection
    if (ins.unsafePath) {
      return '<div class="zip-inspect-box error">' + esc(t('archInspectUnsafe', { path: ins.unsafePath })) + '</div>'
    }
    if (!ins.sha256) {
      return '<div class="zip-inspect-box">' + esc(t('archInspectShaMissing', { files: ins.fileCount })) + '</div>'
    }
    var c = ins.capabilities || {}
    return (
      '<div class="zip-inspect-box">' +
      esc(
        t('archInspectOk', {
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

  function renderFeedbackModal() {
    var modal = document.getElementById('feedback-modal')
    if (!modal || !state.feedbackOpen) return

    var dict = I18N[state.locale] || I18N.en
    var tab = state.modalTab || 'archive'
    var draft = state.archDraft
    var isRelease = draft.mode === 'release'
    var blobsReady = hasToolBayBlobs()

    var targetOptions =
      '<option value="">' +
      esc(t('archTargetSelectDefault')) +
      '</option>' +
      entries
        .map(function (e) {
          return '<option value="' + esc(e.id) + '"' + (draft.targetId === e.id ? ' selected' : '') + '>' + esc(e.name + ' (' + e.id + ')') + '</option>'
        })
        .join('') +
      (state.communitySubmissions || [])
        .filter(function (s) {
          return (
            s.packageId &&
            !entries.some(function (e) {
              return e.id === s.packageId
            })
          )
        })
        .map(function (s) {
          return '<option value="' + esc(s.packageId) + '"' + (draft.targetId === s.packageId ? ' selected' : '') + '>' + esc(s.packageId + ' (pending)') + '</option>'
        })
        .join('')

    var ins = draft.inspection
    var detectedCaps = (ins && ins.capabilities) || {}
    var detectedDialect = (ins && ins.dialect) || 'auto'

    var archiveFormHtml =
      '<form id="arch-form">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
      '<label class="cap-check"><input type="radio" name="arch-mode" value="new"' +
      (!isRelease ? ' checked' : '') +
      ' /> ' +
      esc(t('archModeNew')) +
      '</label>' +
      '<label class="cap-check"><input type="radio" name="arch-mode" value="release"' +
      (isRelease ? ' checked' : '') +
      ' /> ' +
      esc(t('archModeRelease')) +
      '</label>' +
      '</div>' +
      (isRelease
        ? '<div class="form-grid-2">' +
          '<div class="form-group"><label for="arch-target">' +
          esc(t('archTargetLabel')) +
          '</label><select id="arch-target" class="form-input">' +
          targetOptions +
          '</select></div>' +
          '<div class="form-group"><label for="arch-custom-target">' +
          esc(t('archTargetCustomLabel')) +
          '</label><input id="arch-custom-target" class="form-input" type="text" value="' +
          esc(draft.customTargetId || '') +
          '" placeholder="my-skills-pack" /></div>' +
          '</div>'
        : '') +
      '<div class="zip-dropzone">' +
      '<label for="arch-file" style="font-size:0.85rem;font-weight:600;">' +
      esc(t('archFileLabel')) +
      '</label>' +
      '<input id="arch-file" type="file" accept=".zip,.tar.gz,.tgz,.tar" />' +
      '<span style="font-size:0.78rem;color:var(--text-muted);">' +
      esc(t('archFileHint')) +
      '</span>' +
      '<div id="arch-inspect-status">' +
      archiveInspectionStatusHtml(draft) +
      '</div></div>' +
      '<div class="form-grid-2">' +
      '<div class="form-group"><label for="arch-url">' +
      esc(t('archUrlLabel')) +
      '</label><input id="arch-url" class="form-input" type="url" value="' +
      esc(draft.url || '') +
      '" placeholder="' +
      esc(t('archUrlPlaceholder')) +
      '" />' +
      '<span style="font-size:0.76rem;color:var(--text-muted);">' +
      esc(blobsReady ? t('archBlobsReadyHint') : t('archUrlHint')) +
      '</span></div>' +
      '<div class="form-group"><label for="arch-version">' +
      esc(t('archVersionLabel')) +
      '</label><input id="arch-version" class="form-input" type="text" value="' +
      esc(draft.version || '1.0.0') +
      '" placeholder="' +
      esc(t('archVersionPlaceholder')) +
      '" /></div>' +
      '</div>' +
      '<div class="form-grid-2">' +
      '<div class="form-group"><label for="arch-sha256">' +
      esc(t('archSha256Label')) +
      '</label><input id="arch-sha256" class="form-input" type="text" value="' +
      esc(draft.sha256 || '') +
      '" placeholder="64-char sha256 hex" /></div>' +
      '<div class="form-group"><label for="arch-changelog">' +
      esc(t('archChangelogLabel')) +
      '</label><input id="arch-changelog" class="form-input" type="text" value="' +
      esc(draft.changelog || '') +
      '" placeholder="' +
      esc(t('archChangelogPlaceholder')) +
      '" /></div>' +
      '</div>' +
      (!isRelease
        ? '<div class="form-grid-2">' +
          '<div class="form-group"><label for="arch-name-en">' +
          esc(t('subNameEnLabel')) +
          '</label><input id="arch-name-en" class="form-input" type="text" placeholder="my-skills-pack" /></div>' +
          '<div class="form-group"><label for="arch-name-zh">' +
          esc(t('subNameZhLabel')) +
          '</label><input id="arch-name-zh" class="form-input" type="text" /></div>' +
          '</div>' +
          '<div class="form-grid-2">' +
          '<div class="form-group"><label for="arch-dialect">' +
          esc(t('subDialectLabel')) +
          '</label><select id="arch-dialect" class="form-input">' +
          DIALECT_CHOICES.map(function (d) {
            return '<option value="' + esc(d) + '"' + (detectedDialect === d ? ' selected' : '') + '>' + esc(d) + '</option>'
          }).join('') +
          '</select></div>' +
          '<div class="form-group"><label for="arch-category">' +
          esc(t('subCategoryLabel')) +
          '</label><select id="arch-category" class="form-input">' +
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
            var checked = (Number(detectedCaps[cap]) || 0) > 0 ? ' checked' : ''
            return '<label class="cap-check"><input type="checkbox" name="arch-cap" value="' + esc(cap) + '"' + checked + ' /> ' + esc(dict.capLabels[cap]) + '</label>'
          }).join('') +
          '</div></div>' +
          '<div class="form-group"><label for="arch-summary-en">' +
          esc(t('subSummaryEnLabel')) +
          '</label><input id="arch-summary-en" class="form-input" type="text" /></div>' +
          '<div class="form-group"><label for="arch-summary-zh">' +
          esc(t('subSummaryZhLabel')) +
          '</label><input id="arch-summary-zh" class="form-input" type="text" /></div>'
        : '') +
      '<div class="form-group"><label for="arch-submitter">' +
      esc(t('subSubmitterLabel')) +
      '</label><input id="arch-submitter" class="form-input" type="text" placeholder="' +
      esc(t('subSubmitterPlaceholder')) +
      '" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button type="button" class="btn" id="fb-cancel-btn">' +
      esc(t('close')) +
      '</button><button type="submit" class="btn btn-primary">' +
      esc(isRelease ? t('archSubmitReleaseBtn') : t('archSubmitNewBtn')) +
      '</button></div></form>'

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
      (tab === 'archive' ? ' active' : '') +
      '" id="tab-submit-archive">' +
      esc(t('tabSubmitArchive')) +
      '</button>' +
      '<button type="button" class="modal-tab' +
      (tab === 'git' || tab === 'submit' ? ' active' : '') +
      '" id="tab-submit-repo">' +
      esc(t('tabSubmitRepo')) +
      '</button>' +
      '<button type="button" class="modal-tab' +
      (tab === 'feedback' ? ' active' : '') +
      '" id="tab-feedback">' +
      esc(t('tabFeedback')) +
      '</button>' +
      '</div>' +
      (tab === 'feedback' ? feedbackFormHtml : tab === 'git' || tab === 'submit' ? submitFormHtml : archiveFormHtml) +
      '</div>'

    modal.classList.add('open')
    document.getElementById('fb-close-btn').addEventListener('click', closeFeedback)
    document.getElementById('fb-cancel-btn').addEventListener('click', closeFeedback)
    document.getElementById('tab-submit-archive').addEventListener('click', function () {
      state.modalTab = 'archive'
      renderFeedbackModal()
    })
    document.getElementById('tab-submit-repo').addEventListener('click', function () {
      state.modalTab = 'git'
      renderFeedbackModal()
    })
    document.getElementById('tab-feedback').addEventListener('click', function () {
      state.modalTab = 'feedback'
      renderFeedbackModal()
    })

    if (tab === 'archive') {
      modal.querySelectorAll('input[name="arch-mode"]').forEach(function (radio) {
        radio.addEventListener('change', function () {
          state.archDraft.mode = radio.value
          renderFeedbackModal()
        })
      })
      var archTargetSel = document.getElementById('arch-target')
      if (archTargetSel) {
        archTargetSel.addEventListener('change', function () {
          state.archDraft.targetId = archTargetSel.value
        })
      }
      var archCustomEl = document.getElementById('arch-custom-target')
      if (archCustomEl) {
        archCustomEl.addEventListener('input', function () {
          state.archDraft.customTargetId = archCustomEl.value
        })
      }
      ;[
        ['arch-url', 'url'],
        ['arch-version', 'version'],
        ['arch-sha256', 'sha256'],
        ['arch-changelog', 'changelog']
      ].forEach(function (pair) {
        var el = document.getElementById(pair[0])
        if (el) {
          el.addEventListener('input', function () {
            state.archDraft[pair[1]] = el.value
          })
        }
      })
      var archFileEl = document.getElementById('arch-file')
      if (archFileEl) {
        archFileEl.addEventListener('change', function () {
          var picked = archFileEl.files && archFileEl.files[0]
          if (!picked) return
          state.archDraft.file = picked
          state.archDraft.inspectError = ''
          var statusEl = document.getElementById('arch-inspect-status')
          if (statusEl) statusEl.innerHTML = '<div class="zip-inspect-box">' + esc(t('archInspectPending')) + '</div>'
          inspectArchiveFile(picked)
            .then(function (res) {
              state.archDraft.inspection = res
              state.archDraft.inspectError = ''
              if (res.sha256) state.archDraft.sha256 = res.sha256
              var shaInput = document.getElementById('arch-sha256')
              if (shaInput && res.sha256) shaInput.value = res.sha256
              var dialectInput = document.getElementById('arch-dialect')
              if (dialectInput && res.dialect && res.dialect !== 'auto') dialectInput.value = res.dialect
              modal.querySelectorAll('input[name="arch-cap"]').forEach(function (cb) {
                if (res.capabilities && res.capabilities[cb.value] > 0) cb.checked = true
              })
              var nameInput = document.getElementById('arch-name-en')
              if (nameInput && !nameInput.value.trim()) {
                nameInput.value = picked.name.replace(/\.(zip|tar\.gz|tgz|tar)$/i, '')
              }
              if (statusEl) statusEl.innerHTML = archiveInspectionStatusHtml(state.archDraft)
            })
            .catch(function (err) {
              state.archDraft.inspection = null
              state.archDraft.inspectError = t('archInspectFail', { err: err && err.message ? err.message : String(err) })
              if (statusEl) statusEl.innerHTML = archiveInspectionStatusHtml(state.archDraft)
            })
        })
      }

      document.getElementById('arch-form').addEventListener('submit', function (ev) {
        ev.preventDefault()
        var mode = state.archDraft.mode === 'release' ? 'release' : 'new'
        var version = validateVersionStr(document.getElementById('arch-version').value)
        if (!version) {
          showToast(t('archInvalidVersion'))
          return
        }
        var rawSha = document.getElementById('arch-sha256').value
        var sha256 = validateSha256Hex(rawSha)
        if (sha256 === null) {
          showToast(t('archInvalidSha256'))
          return
        }
        var changelog = (document.getElementById('arch-changelog').value || '').trim()
        var submitter = (document.getElementById('arch-submitter').value || '').trim() || 'community'
        var targetId = mode === 'release' ? ((archTargetSel && archTargetSel.value) || (archCustomEl && archCustomEl.value) || '').trim() : ''
        if (mode === 'release' && !targetId) {
          showToast(t('archMissingTarget'))
          return
        }

        var nameEn = ''
        var nameZh = ''
        var sumEn = ''
        var sumZh = ''
        var dialect = 'auto'
        var category = 'coding'
        var caps = []
        if (mode === 'new') {
          nameEn = (document.getElementById('arch-name-en').value || '').trim()
          nameZh = (document.getElementById('arch-name-zh').value || '').trim()
          sumEn = (document.getElementById('arch-summary-en').value || '').trim()
          sumZh = (document.getElementById('arch-summary-zh').value || '').trim()
          if (!nameEn || !sumEn) {
            showToast(t('archMissingRequired'))
            return
          }
          dialect = document.getElementById('arch-dialect').value || 'auto'
          category = document.getElementById('arch-category').value || 'coding'
          modal.querySelectorAll('input[name="arch-cap"]:checked').forEach(function (box) {
            caps.push(box.value)
          })
        }

        var pkgId =
          mode === 'release'
            ? targetId
            : nameEn
                .toLowerCase()
                .replace(/[^a-z0-9-]+/g, '-')
                .replace(/^-+|-+$/g, '')
                .slice(0, 48) || 'archive-plugin'

        var rawUrlVal = (document.getElementById('arch-url').value || '').trim()
        var uploadStep
        if (!rawUrlVal && hasToolBayBlobs() && state.archDraft.file) {
          uploadStep = Promise.resolve(
            window.ToolBay.blobs.upload(state.archDraft.file, {
              packageId: pkgId,
              version: version,
              changelog: changelog
            })
          ).then(function (uploaded) {
            return {
              url: uploaded.url,
              sha256: uploaded.sha256 || sha256
            }
          })
        } else {
          var validArchiveUrl = validateHttpsArchive(rawUrlVal)
          if (!validArchiveUrl) {
            showToast(t('archInvalidUrl'))
            return
          }
          uploadStep = Promise.resolve({ url: validArchiveUrl, sha256: sha256 })
        }

        uploadStep
          .then(function (resolved) {
            var canon = canonicalGitUrl(resolved.url)
            var matchedEntry = entries.find(function (e) {
              return e.id === pkgId
            })
            var dupVersionCatalog =
              matchedEntry &&
              Array.isArray(matchedEntry.versions) &&
              matchedEntry.versions.some(function (v) {
                return v.version === version
              })
            var dupVersionSub = (state.communitySubmissions || []).find(function (s) {
              return (s.packageId === pkgId && s.version === version) || s.canonicalUrl === canon
            })
            if (dupVersionCatalog || dupVersionSub) {
              showToast(t('archDupVersion', { version: version }))
              return
            }

            var payload = {
              submissionType: mode === 'release' ? 'archive_release' : 'archive_new',
              sourceKind: 'archive',
              packageId: pkgId,
              version: version,
              changelog: changelog,
              archiveUrl: resolved.url,
              repoUrl: resolved.url,
              canonicalUrl: canon,
              sha256: resolved.sha256 || '',
              dialect: mode === 'new' ? dialect : (matchedEntry && matchedEntry.dialect) || 'auto',
              category: mode === 'new' ? category : (matchedEntry && matchedEntry.categories && matchedEntry.categories[0]) || 'coding',
              capabilities: caps,
              nameEn: mode === 'new' ? nameEn : (matchedEntry && matchedEntry.name) || pkgId,
              nameZh: mode === 'new' ? nameZh || nameEn : (matchedEntry && matchedEntry.name) || pkgId,
              summaryEn: mode === 'new' ? sumEn : changelog || 'Archive release v' + version,
              summaryZh: mode === 'new' ? sumZh || sumEn : changelog || '压缩包版本更新 v' + version,
              submitter: submitter,
              status: 'pending',
              submittedAt: new Date().toISOString()
            }

            safeTrack('submit_archive', { mode: mode, dialect: payload.dialect })
            if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.table === 'function') {
              return Promise.resolve(window.ToolBay.table('submissions').add(payload))
                .then(function () {
                  showToast(mode === 'release' ? t('archSuccessRelease', { version: version }) : t('archSuccessNew'))
                  closeFeedback()
                  loadCommunitySubmissions()
                })
                .catch(function () {
                  return copyText(JSON.stringify(payload, null, 2)).then(function () {
                    showToast(t('subOffline'))
                    closeFeedback()
                  })
                })
            }
            return copyText(JSON.stringify(payload, null, 2)).then(function () {
              showToast(t('subOffline'))
              closeFeedback()
            })
          })
          .catch(function (err) {
            showToast(t('archUploadFail', { err: err && err.message ? err.message : String(err) }))
          })
      })
    } else if (tab === 'git' || tab === 'submit') {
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

        safeTrack('submit_plugin', { dialect: payload.dialect, category: payload.category })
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
  loadLiveCatalogFromKv()
  loadCommunitySubmissions()
})()
