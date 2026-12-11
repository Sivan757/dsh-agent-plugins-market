;(function () {
  'use strict'

  var catalogEl = document.getElementById('catalog-data')
  var catalog = JSON.parse(catalogEl ? catalogEl.textContent || '{}' : '{}')
  var entries = Array.isArray(catalog.entries) ? catalog.entries : []

  var urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
  var isEmbedDsh = urlParams.get('embed') === 'dsh' && typeof window !== 'undefined' && window.parent !== window
  var forcedLang = urlParams.get('lang')

  var I18N = {
    zh: {
      pageTitle: 'Agent 扩展市场 · DeepSeek Harness',
      brandTitle: 'Agent 扩展市场',
      recommendBtn: '推荐收录',
      creatorBtn: '创作者中心',
      themeAria: '切换明暗主题',
      langAria: '切换界面语言',
      searchPlaceholder: '搜索扩展、功能或工具（如：测试、连接器、数据库、Figma）…',
      clearSearch: '清空搜索',
      sortFeatured: '精选优先',
      sortRecent: '最近更新',
      sortCapabilities: '能力最多',
      countLabel: '{shown} 个扩展',
      officialAria: '第一方官方认证',
      embedInstallBtn: '一键安装到 DSH',
      embedSentToast: '已发送至 DSH，请在确认弹窗完成安装',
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
      emptyBody: '换个关键词试试，或把你想要的扩展链接推荐给我们。',
      resetBtn: '查看全部扩展',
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
      pageTitle: 'Agent Plugins Store · DeepSeek Harness',
      brandTitle: 'Agent Plugins',
      recommendBtn: 'Suggest Plugin',
      creatorBtn: 'Creator Hub',
      themeAria: 'Toggle color theme',
      langAria: 'Select language',
      searchPlaceholder: 'Search plugins, workflows, or connectors (e.g. testing, MCP, Figma)…',
      clearSearch: 'Clear search',
      sortFeatured: 'Featured',
      sortRecent: 'Recently updated',
      sortCapabilities: 'Most capabilities',
      countLabel: '{shown} plugins',
      officialAria: 'Official first-party plugin',
      embedInstallBtn: 'Install to DSH',
      embedSentToast: 'Sent to DSH — confirm installation in the dialog',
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
      emptyBody: 'Try another keyword or suggest a repository you want to see here.',
      resetBtn: 'Show all plugins',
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
    },
    ja: {
      pageTitle: 'Agent プラグインストア · DeepSeek Harness',
      brandTitle: 'Agent プラグイン',
      recommendBtn: '掲載リクエスト',
      creatorBtn: '作成者ハブ',
      themeAria: 'テーマ切り替え',
      langAria: '言語を選択',
      searchPlaceholder: 'プラグイン名・機能（テスト、MCP、Figma など）を検索…',
      clearSearch: '検索をクリア',
      sortFeatured: 'おすすめ順',
      sortRecent: '更新が新しい順',
      sortCapabilities: '機能数順',
      countLabel: '{shown} 件のプラグイン',
      officialAria: '公式プラグイン',
      embedInstallBtn: 'DSH に導入',
      embedSentToast: 'DSH へ送信しました。ダイアログで確定してください',
      copyPromptShort: 'プロンプトをコピー',
      copyPromptBtn: 'DSH 導入プロンプトをコピー',
      copyPromptHint: 'DSH チャットに貼り付けて送信すると内容を確認して導入できます。',
      repoLink: 'ソースを見る',
      downloadArchive: 'アーカイブを取得',
      whatsIncluded: '含まれる機能',
      highlightsTitle: '活用シーン',
      viewComponents: '収録コンポーネントを見る',
      moreInstallTitle: 'その他の導入方法と技術情報',
      copyImportLink: '導入リンクをコピー',
      openDshWeb: 'ローカル DSH Web で開く',
      copySourceUrl: 'ソース URL をコピー',
      copyCli: 'CLI 手順をコピー',
      versionLabel: 'バージョン',
      shaLabel: 'SHA-256',
      dialectLabel: '形式',
      updatedLabel: '更新日',
      copiedToast: 'コピーしました',
      copyFailedToast: 'コピーに失敗しました',
      emptyTitle: '一致するプラグインが見つかりません',
      emptyBody: '別のキーワードで検索するか、掲載してほしいリポジトリをお知らせください。',
      resetBtn: 'すべて表示',
      recommendTitle: 'プラグインをリクエスト',
      recommendSub: 'おすすめの GitHub リポジトリやアーカイブ URL と理由をお送りください。',
      recUrlLabel: 'リポジトリ / アーカイブ HTTPS URL *',
      recUrlPh: 'https://github.com/owner/repo',
      recReasonLabel: 'おすすめの理由 *',
      recReasonPh: 'どんな作業に役立ちますか？',
      recContactLabel: '連絡先（任意）',
      recContactPh: 'GitHub ID / メール',
      recSubmitBtn: 'リクエストを送信',
      recInvalidUrl: '有効な https:// URL を入力してください。',
      recMissingReason: 'おすすめの理由を入力してください。',
      recDupToast: 'すでに掲載されています: {name}',
      recSuccess: 'リクエストを受け付けました！',
      recOffline: 'オフラインモード：内容をコピーしました。',
      creatorTitle: '作成者ハブ（アーカイブ管理）',
      creatorSub: '外部 GitHub リポジトリは読み取り専用です。.zip のアップロードと更新にはログインが必要です。',
      creatorRuleBanner: '所有権保護：作成者のなりすましを防ぐため、アーカイブ公開はログイン必須です。',
      creatorLoginNeedTitle: 'ToolBay アカウントでログイン',
      creatorLoginNeedDesc: 'ログインすると .zip / .tar.gz プラグインの公開や新バージョンの管理が行えます。',
      creatorLoginBtn: 'ToolBay でログイン',
      creatorLogoutBtn: 'ログアウト',
      creatorLoggedAs: 'ログイン中: {name}',
      creatorMyPackages: '公開中のアーカイブ一覧',
      creatorNoPackages: 'まだ公開済みのアーカイブはありません。',
      creatorNewVerBtn: '新バージョン',
      creatorDeleteConfirm: '{pkg} v{ver} を削除しますか？（元に戻せません）',
      creatorDeletedToast: 'v{ver} を削除しました',
      creatorDescLabel: '簡単な説明（任意）',
      creatorDescPh: 'どんな作業に役立つか',
      creatorInvalidPkg: 'パッケージ ID は半角英数字と . _ - のみ使用できます。',
      creatorNeedFile: '先にローカルの .zip / .tar.gz を選択してください。',
      creatorUnsafeFile: '不正なパスが含まれているためアップロードできません。',
      creatorUploading: 'アップロード中…',
      creatorErrorToast: 'エラー: {err}',
      ghPreviewLabel: 'GitHub: ★ {stars} · {desc}',
      inspectorLabel: 'ローカル .zip / .tar.gz 事前チェック（ブラウザ内で完結）',
      inspectorIdle: 'アーカイブを選択すると安全なパス検証、機能数集計、SHA-256 計算を行います。',
      inspectorOk: '検証済み: {files} ファイル · {dialect} · Skills {skills} / MCP {mcp} · SHA-256: {sha}',
      inspectorShaMissing: '{files} ファイルをスキャン済み（SHA-256 計算には HTTPS/localhost が必要）',
      inspectorFail: '解析エラー: {err}',
      inspectorUnsafe: '不正なパスが含まれています: {path}',
      creatorPkgIdLabel: 'パッケージ ID *',
      creatorVersionLabel: 'バージョン *',
      creatorChangelogLabel: '更新履歴',
      creatorPublishBtn: 'アップロードして公開',
      creatorPublishSuccess: 'v{version} を公開しました！',
      creatorFeedbackLink: 'ストアへ要望を送る ↗',
      feedbackTitle: 'フィードバック',
      feedbackPh: 'ご要望や改善点をお聞かせください…',
      feedbackBtn: '送信する',
      feedbackEmpty: '内容を入力してください。',
      feedbackSuccess: 'ありがとうございます！受け付けました。',
      close: '閉じる',
      footerNote: '{count} 件を収録 · DeepSeek Harness 対応',
      capUnit: {
        skills: 'Skills',
        commands: 'Commands',
        agents: 'Agents',
        mcp: 'MCP',
        lsp: 'LSP',
        hooks: 'Hooks'
      },
      cats: {
        all: 'おすすめ',
        coding: '開発支援',
        workflow: 'ワークフロー',
        mcp: 'MCP',
        design: 'デザイン',
        testing: 'テスト',
        security: 'セキュリティ',
        docs: 'ドキュメント',
        devops: 'DevOps',
        science: '研究計算'
      }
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

  var CAP_KEYS = ['skills', 'mcp', 'commands', 'agents', 'lsp', 'hooks']
  var CAT_KEYS = ['all', 'coding', 'workflow', 'mcp', 'design', 'testing', 'security', 'docs', 'devops', 'science']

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
    if (forcedLang === 'zh' || forcedLang === 'en' || forcedLang === 'ja') return forcedLang
    var saved = readStorage('dsh_market_locale', '')
    if (saved === 'zh' || saved === 'en' || saved === 'ja') return saved
    var nav = (navigator.language || 'zh').toLowerCase()
    if (nav.indexOf('ja') === 0) return 'ja'
    if (nav.indexOf('zh') === 0) return 'zh'
    return 'en'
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

  var curatedEntries = entries.slice()
  var hostedEntries = []

  var state = {
    locale: detectLocale(),
    theme: readStorage('dsh_market_theme', 'auto'),
    dshWebUrl: readStorage('dsh_market_web_url', 'http://localhost:3721'),
    query: '',
    category: 'all',
    sort: 'featured',
    selectedId: null,
    selectedVersion: '',
    modalOpen: false,
    modalTab: 'recommend',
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
      summary: { zh: desc, en: desc, ja: desc },
      description: { zh: desc, en: desc, ja: desc },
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
            if (state.modalOpen && state.modalTab === 'creator') renderActionModal()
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

  function totalCapCount(entry) {
    var caps = entry.capabilities || {}
    return CAP_KEYS.reduce(function (sum, k) {
      return sum + (Number(caps[k]) || 0)
    }, 0)
  }

  function getFilteredEntries() {
    var list = searchIndex
      .filter(function (item) {
        var e = item.entry
        if (state.category !== 'all' && !(e.categories || []).includes(state.category)) return false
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
    var isArchive = Boolean(activeRelease) || entry.sourceKind === 'archive'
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
      state.locale === 'zh'
        ? '\u8bf7\u5e2e\u6211\u6dfb\u52a0\u6765\u6e90 ' + url + ' \u5e76\u5b89\u88c5 ' + target
        : state.locale === 'ja'
          ? '\u30bd\u30fc\u30b9 ' + url + ' \u3092\u8ffd\u52a0\u3057\u3066 ' + target + ' \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u3066\u304f\u3060\u3055\u3044'
          : 'Please add source ' + url + ' and install ' + target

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

  function renderApp() {
    document.title = t('pageTitle')
    document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : state.locale === 'ja' ? 'ja' : 'en'
    applyTheme()

    var dict = I18N[state.locale] || I18N.en
    var themeIcon = state.theme === 'dark' ? ICONS.sun : ICONS.moon

    var tabsHtml = CAT_KEYS.map(function (k) {
      return '<button type="button" class="cat-tab' + (state.category === k ? ' active' : '') + '" data-cat="' + esc(k) + '">' + esc(dict.cats[k]) + '</button>'
    }).join('')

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
      '<button type="button" class="nav-link" id="open-recommend-btn">' +
      esc(t('recommendBtn')) +
      '</button>' +
      '<button type="button" class="nav-link" id="open-creator-btn">' +
      esc(t('creatorBtn')) +
      '</button>' +
      '<button type="button" class="icon-btn" id="theme-btn" aria-label="' +
      esc(t('themeAria')) +
      '" title="' +
      esc(t('themeAria')) +
      '">' +
      themeIcon +
      '</button>' +
      '<select id="lang-select" class="lang-select" aria-label="' +
      esc(t('langAria')) +
      '">' +
      '<option value="zh"' +
      (state.locale === 'zh' ? ' selected' : '') +
      '>中文</option>' +
      '<option value="en"' +
      (state.locale === 'en' ? ' selected' : '') +
      '>EN</option>' +
      '<option value="ja"' +
      (state.locale === 'ja' ? ' selected' : '') +
      '>日本語</option>' +
      '</select></nav></div></header>' +
      '<div class="main-container">' +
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
      '</option></select></div></div>' +
      '<main id="results-region"></main></div>' +
      '<footer class="footer">' +
      '<span>' +
      esc(t('footerNote', { count: entries.length })) +
      '</span>' +
      '<div class="footer-links">' +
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
    var langSelect = document.getElementById('lang-select')
    if (langSelect) {
      langSelect.addEventListener('change', function () {
        state.locale = langSelect.value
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
    var isArchive = Boolean(activeRelease) || entry.sourceKind === 'archive'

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

  function renderActionModal() {
    var modal = document.getElementById('feedback-modal')
    if (!modal || !state.modalOpen) return

    var tab = state.modalTab
    var titleKey = tab === 'creator' ? 'creatorTitle' : tab === 'feedback' ? 'feedbackTitle' : 'recommendTitle'
    var subKey = tab === 'creator' ? 'creatorSub' : tab === 'feedback' ? '' : 'recommendSub'
    var bodyHtml = ''

    if (tab === 'recommend') {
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
      '<div class="modal-panel">' +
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

    if (tab === 'recommend') {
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
    } else if (tab === 'creator') {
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
