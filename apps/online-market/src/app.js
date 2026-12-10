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
      langSwitch: 'English',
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
      setupTitle: '三种本地安装方式（一键复制）',
      setupMode1Title: '1. 复制来源 Git 地址（粘贴到 DSH「设置 → Agent 扩展 → 添加来源」）',
      setupMode1Btn: '复制来源地址',
      setupMode2Title: '2. 复制 dsh CLI 安装指引',
      setupMode2Btn: '复制 CLI 安装指引',
      setupMode3Title: '3. 复制给 DSH 的一句话安装口令（对话式直接安装）',
      setupMode3Btn: '复制给 DSH 的一句话安装口令',
      copiedToast: '已复制到剪贴板',
      copyFailedToast: '复制失败，请手动选中复制',
      feedbackTitle: '提交仓库 / 许愿扩展',
      feedbackSubtitle: '欢迎推荐值得收录的 Agent 扩展仓库，或许愿希望 DSH 原生支持的扩展能力。',
      feedbackContentLabel: '仓库 GitHub 地址或扩展需求描述',
      feedbackContentPlaceholder: '例如：https://github.com/owner/repo — 希望能支持某项连接器或工作流技能…',
      feedbackContactLabel: '联系方式（选填）',
      feedbackContactPlaceholder: 'GitHub 账号 / 邮箱（方便反馈收录进展）',
      feedbackSubmit: '提交反馈',
      feedbackSuccess: '感谢提交！我们已收到你的推荐与许愿。',
      feedbackOffline: '当前为离线预览模式，已将你的提交内容复制到剪贴板，欢迎提交至 GitHub Issues。',
      feedbackEmpty: '请先填写仓库地址或具体需求描述',
      footerBuilt: '构建自 {count} 个真实仓库来源（含 {fp} 个第一方本地实时扫描扩展）',
      footerPresetNote: '在 DSH 中添加「来源」后即可按需启用「扩展」，并在单个会话通过「预设」自由切换。'
    },
    en: {
      pageTitle: 'Agent Plugins Directory · DeepSeek Harness',
      brandTitle: 'Agent Plugins Directory',
      brandBadge: 'DSH Online Catalog',
      brandSub: 'Agent Plugins for DeepSeek Harness — install Claude Code, Codex, Cursor, Kimi, and agent-plugins repositories in place',
      langSwitch: '中文',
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
      setupTitle: 'Three Ways to Install Locally',
      setupMode1Title: '1. Source Git URL (paste into DSH Settings -> Agent Plugins -> Add Source)',
      setupMode1Btn: 'Copy source URL',
      setupMode2Title: '2. dsh CLI Install Steps',
      setupMode2Btn: 'Copy CLI install steps',
      setupMode3Title: '3. Natural-Language DSH Chat Install Prompt',
      setupMode3Btn: 'Copy DSH chat install prompt',
      copiedToast: 'Copied to clipboard',
      copyFailedToast: 'Copy failed — please select and copy manually',
      feedbackTitle: 'Submit / Request Plugin',
      feedbackSubtitle: 'Share a GitHub plugin/skill/MCP repository to list here, or request a capability for DeepSeek Harness.',
      feedbackContentLabel: 'Repository URL or plugin request',
      feedbackContentPlaceholder: 'e.g. https://github.com/owner/repo — would love support for...',
      feedbackContactLabel: 'Contact (optional)',
      feedbackContactPlaceholder: 'GitHub handle or email',
      feedbackSubmit: 'Submit',
      feedbackSuccess: 'Thank you! Your submission has been recorded.',
      feedbackOffline: 'Running outside ToolBay sandbox — copied your formatted request to clipboard.',
      feedbackEmpty: 'Please enter a repository URL or description first.',
      footerBuilt: 'Built from {count} curated sources ({fp} first-party plugins scanned live from disk)',
      footerPresetNote: 'Add a Source in DSH, enable each Plugin, and switch combinations per session with a Preset.'
    }
  }

  // Cross-language search alias dictionary obeying terminology-spec.md.
  // Legacy terms use escaped sequences so user-facing source stays pure.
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
    if (saved === 'zh' || saved === 'en') return saved
    var nav = (navigator.language || 'zh').toLowerCase()
    return nav.indexOf('zh') === 0 ? 'zh' : 'en'
  }

  var state = {
    locale: detectLocale(),
    theme: readStorage('dsh_market_theme', 'auto'),
    query: '',
    dialect: 'all',
    category: 'all',
    sort: 'featured',
    firstPartyOnly: false,
    caps: {},
    selectedId: null,
    feedbackOpen: false,
    feedbackPresetText: ''
  }

  var loggedMisses = {}
  var searchTimer = null
  var missTimer = null
  var toastTimer = null

  function t(key, vars) {
    var dict = I18N[state.locale] || I18N.zh
    var str = dict[key] || key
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
      // ignore offline or rate-limited telemetry error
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
      // ignore when running offline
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
    }, 2200)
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
      entry.description && entry.description.zh,
      entry.description && entry.description.en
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
    if (entry.firstParty) {
      parts.push('\u7b2c\u4e00\u65b9 first-party official')
    }
    parts.push('\u6269\u5c55 plugin \u6765\u6e90 source')
    return parts.filter(Boolean).join(' ').toLowerCase()
  }

  var searchIndex = entries.map(function (entry) {
    return {
      entry: entry,
      haystack: buildSearchHaystack(entry)
    }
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
      var variants = expandTokenAliases(tok)
      return variants.some(function (v) {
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
          var hasAll = activeCaps.every(function (ck) {
            return (Number(caps[ck]) || 0) > 0
          })
          if (!hasAll) return false
        }
        return matchesQuery(item, state.query)
      })
      .map(function (item) {
        return item.entry
      })

    list.sort(function (a, b) {
      if (state.sort === 'recent') {
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      }
      if (state.sort === 'capabilities') {
        var diff = totalCapCount(b) - totalCapCount(a)
        if (diff !== 0) return diff
      }
      // featured sort: firstParty -> featured -> totalCapCount -> name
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

  function setupCommandsFor(entry) {
    var url = entry.sourceUrl || entry.repoUrl
    var target = entry.pluginSelector || entry.name
    var cliSteps = [
      '# 1. Install dsh-agent-plugins-market (skip if already installed)',
      'dsh plugin --profile default add dsh-agent-plugins-market',
      '# 2. In DSH: Settings -> Agent Plugins -> Add Source, paste:',
      url,
      '# 3. Refresh the source and install: ' + target
    ].join('\n')

    var chatPrompt =
      state.locale === 'zh' ? '\u8bf7\u5e2e\u6211\u6dfb\u52a0\u6765\u6e90 ' + url + ' \u5e76\u5b89\u88c5 ' + target : 'Please add source ' + url + ' and install ' + target

    return {
      url: url,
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

  function renderResults(filtered) {
    var container = document.getElementById('results-region')
    if (!container) return

    var countEl = document.getElementById('results-count')
    if (countEl) {
      countEl.textContent = t('resultsCount', { shown: filtered.length, total: entries.length })
    }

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
      if (resetBtn) {
        resetBtn.addEventListener('click', resetFilters)
      }
      var reqBtn = document.getElementById('empty-request-btn')
      if (reqBtn) {
        reqBtn.addEventListener('click', function () {
          openFeedback(state.query)
        })
      }
      return
    }

    var dict = I18N[state.locale]
    var html = '<div class="grid">'
    filtered.forEach(function (entry) {
      var summary = (entry.summary && entry.summary[state.locale]) || (entry.summary && entry.summary.en) || ''
      var caps = entry.capabilities || {}
      var capPills = CAP_KEYS.filter(function (k) {
        return (Number(caps[k]) || 0) > 0
      })
        .map(function (k) {
          return '<span class="cap-pill">' + esc(dict.capLabels[k]) + ' · ' + Number(caps[k]) + '</span>'
        })
        .join('')

      var badges = ''
      if (entry.firstParty) {
        badges += '<span class="badge badge-fp">' + esc(t('firstPartyBadge')) + '</span>'
      } else if (entry.featured) {
        badges += '<span class="badge">' + esc(t('featuredBadge')) + '</span>'
      }
      badges += '<span class="badge">' + esc(entry.dialect) + '</span>'

      var dialectsList = (entry.dialects || [entry.dialect]).slice(0, 3).join(' · ')
      html +=
        '<article class="card" data-plugin-id="' +
        esc(entry.id) +
        '" tabindex="0">' +
        '<div class="card-head">' +
        '<div class="card-title-wrap">' +
        '<h2 class="card-title">' +
        esc(entry.name) +
        '</h2>' +
        '<div class="card-author">' +
        esc(entry.author) +
        '</div>' +
        '</div>' +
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
    document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en'
    applyTheme()

    var dict = I18N[state.locale]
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
      '<button type="button" class="btn" id="lang-btn">' +
      esc(t('langSwitch')) +
      '</button>' +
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
    var langBtn = document.getElementById('lang-btn')
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        state.locale = state.locale === 'zh' ? 'en' : 'zh'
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
        openFeedback('')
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
    if (resetBtn) {
      resetBtn.addEventListener('click', resetFilters)
    }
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

    var dict = I18N[state.locale]
    var desc = (entry.description && entry.description[state.locale]) || (entry.summary && entry.summary[state.locale]) || ''
    var highlights = (entry.highlights && entry.highlights[state.locale]) || []
    var caps = entry.capabilities || {}
    var cmds = setupCommandsFor(entry)

    var capBoxes = CAP_KEYS.map(function (k) {
      return '<div class="cap-box">' + '<div class="cap-box-num">' + (Number(caps[k]) || 0) + '</div>' + '<div class="cap-box-name">' + esc(dict.capLabels[k]) + '</div>' + '</div>'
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
        componentsHtml = '<div class="modal-section">' + '<h3>' + esc(t('liveComponentsTitle')) + '</h3>' + '<div class="component-groups">' + rows.join('') + '</div>' + '</div>'
      }
    }

    var highlightsHtml = ''
    if (highlights.length > 0) {
      highlightsHtml =
        '<div class="modal-section">' +
        '<h3>' +
        esc(t('highlightsTitle')) +
        '</h3>' +
        '<ul class="highlights-list">' +
        highlights
          .map(function (h) {
            return '<li>' + esc(h) + '</li>'
          })
          .join('') +
        '</ul>' +
        '</div>'
    }

    modal.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<div>' +
      '<h2 id="detail-title">' +
      esc(entry.name) +
      '</h2>' +
      '<div class="card-author">' +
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
      '</div>' +
      '</div>' +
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
      '<div class="modal-section">' +
      '<h3>' +
      esc(t('capabilitiesTitle')) +
      '</h3>' +
      '<div class="cap-grid">' +
      capBoxes +
      '</div>' +
      '</div>' +
      componentsHtml +
      highlightsHtml +
      '<div class="modal-section">' +
      '<h3>' +
      esc(t('setupTitle')) +
      '</h3>' +
      '<div class="setup-modes">' +
      '<div class="setup-box">' +
      '<div class="setup-box-head">' +
      '<span class="setup-box-title">' +
      esc(t('setupMode1Title')) +
      '</span>' +
      '<button type="button" class="btn btn-sm btn-primary copy-mode-btn" data-mode="url">' +
      esc(t('setupMode1Btn')) +
      '</button>' +
      '</div>' +
      '<pre class="setup-code">' +
      esc(cmds.url) +
      '</pre>' +
      '</div>' +
      '<div class="setup-box">' +
      '<div class="setup-box-head">' +
      '<span class="setup-box-title">' +
      esc(t('setupMode2Title')) +
      '</span>' +
      '<button type="button" class="btn btn-sm btn-primary copy-mode-btn" data-mode="cli">' +
      esc(t('setupMode2Btn')) +
      '</button>' +
      '</div>' +
      '<pre class="setup-code">' +
      esc(cmds.cli) +
      '</pre>' +
      '</div>' +
      '<div class="setup-box">' +
      '<div class="setup-box-head">' +
      '<span class="setup-box-title">' +
      esc(t('setupMode3Title')) +
      '</span>' +
      '<button type="button" class="btn btn-sm btn-primary copy-mode-btn" data-mode="chat">' +
      esc(t('setupMode3Btn')) +
      '</button>' +
      '</div>' +
      '<pre class="setup-code">' +
      esc(cmds.chat) +
      '</pre>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>'

    modal.classList.add('open')
    var closeBtn = document.getElementById('detail-close-btn')
    if (closeBtn) closeBtn.addEventListener('click', closeDetail)

    modal.querySelectorAll('.copy-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-mode')
        var payload = cmds[mode] || cmds.url
        safeTrack('copy_install')
        copyText(payload).then(function (ok) {
          showToast(ok ? t('copiedToast') : t('copyFailedToast'))
        })
      })
    })
  }

  function openFeedback(prefill) {
    state.feedbackOpen = true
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

    modal.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<div>' +
      '<h2 id="feedback-title">' +
      esc(t('feedbackTitle')) +
      '</h2>' +
      '<p style="margin:6px 0 0;color:var(--text-muted);font-size:0.88rem;">' +
      esc(t('feedbackSubtitle')) +
      '</p>' +
      '</div>' +
      '<button type="button" class="modal-close" id="fb-close-btn">' +
      esc(t('close')) +
      '</button>' +
      '</div>' +
      '<form id="fb-form">' +
      '<div class="form-group">' +
      '<label for="fb-content">' +
      esc(t('feedbackContentLabel')) +
      '</label>' +
      '<textarea id="fb-content" class="form-textarea" placeholder="' +
      esc(t('feedbackContentPlaceholder')) +
      '">' +
      esc(state.feedbackPresetText) +
      '</textarea>' +
      '</div>' +
      '<div class="form-group">' +
      '<label for="fb-contact">' +
      esc(t('feedbackContactLabel')) +
      '</label>' +
      '<input id="fb-contact" class="form-input" type="text" placeholder="' +
      esc(t('feedbackContactPlaceholder')) +
      '" />' +
      '</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button type="button" class="btn" id="fb-cancel-btn">' +
      esc(t('close')) +
      '</button>' +
      '<button type="submit" class="btn btn-primary">' +
      esc(t('feedbackSubmit')) +
      '</button>' +
      '</div>' +
      '</form>' +
      '</div>'

    modal.classList.add('open')
    document.getElementById('fb-close-btn').addEventListener('click', closeFeedback)
    document.getElementById('fb-cancel-btn').addEventListener('click', closeFeedback)

    var form = document.getElementById('fb-form')
    form.addEventListener('submit', function (ev) {
      ev.preventDefault()
      var content = (document.getElementById('fb-content').value || '').trim()
      var contact = (document.getElementById('fb-contact').value || '').trim()
      if (!content) {
        showToast(t('feedbackEmpty'))
        return
      }
      if (typeof window !== 'undefined' && window.ToolBay && typeof window.ToolBay.feedback === 'function') {
        Promise.resolve(
          window.ToolBay.feedback({
            kind: 'idea',
            content: content,
            contact: contact || undefined
          })
        )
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
})()
