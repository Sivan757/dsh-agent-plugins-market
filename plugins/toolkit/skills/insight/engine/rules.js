// Maintained by hand in this copy of the shared rule tables; no generator ships
// with this skill. The facet closed sets below are shared with a widely used
// session-review vocabulary, with vendor words renamed for this runtime.
export default {
  "DSH_KNOWN_RECORD_TYPES": [
    "action-cards/decision",
    "agent-preset/selected",
    "agent/inbox/spliced",
    "approval/asked",
    "approval/decided",
    "approval/policy",
    "assistant/attempt",
    "assistant/chunk",
    "assistant/message",
    "command/done",
    "command/run",
    "compaction/end",
    "compaction/prune",
    "compaction/start",
    "compaction/summary",
    "deliverables/presented",
    "developer/message",
    "feedback/message-delete",
    "feedback/message-put",
    "feedback/record",
    "goal/change",
    "hook/invoked",
    "hook/result",
    "image/offload",
    "job/registered",
    "job/settled",
    "llm/retry",
    "llm/retry-started",
    "model/selection",
    "permission/preset",
    "plan/mode",
    "reasoning-chunks",
    "request/context",
    "request/header",
    "sandbox/mode",
    "schedule/change",
    "session",
    "session-log-deepseek/delivery-accepted",
    "session/end-seed",
    "session/title",
    "session/title-llm-request",
    "step/end",
    "step/start",
    "subagent/catalog",
    "subagent/descriptor",
    "subagent/model-selection-policy",
    "system/message",
    "team/member",
    "team/message/delivered",
    "team/message/queued",
    "team/mode",
    "team/task",
    "text-chunks",
    "todo/write",
    "tool-call-chunks",
    "tool-workflow/agent-end",
    "tool-workflow/agent-start",
    "tool-workflow/run-end",
    "tool-workflow/run-start",
    "tool/call",
    "tool/code-dispatch",
    "tool/code-dispatch-start",
    "tool/ptc-dispatch",
    "tool/ptc-dispatch-start",
    "tool/result",
    "turn/end",
    "turn/start",
    "user/message",
    "web/deepseek-search-llm-request",
    "working-directory/change",
    "workspace-root/change",
    "workspace/changes"
  ],
  "WORK_AREA_RULES": [
    [
      "research_writing",
      [
        "paper",
        "manuscript",
        "reviewer",
        "latex",
        "abstract",
        "introduction",
        "论文",
        "稿件",
        "投稿",
        "审稿",
        "章节"
      ]
    ],
    [
      "experiments_data",
      [
        "experiment",
        "dataset",
        "analysis",
        "metric",
        "csv",
        "benchmark",
        "实验",
        "数据",
        "分析",
        "指标",
        "结果"
      ]
    ],
    [
      "skills_configuration",
      [
        "skill",
        "plugin",
        "mcp",
        "agents.md",
        "dsh",
        "config",
        "技能",
        "插件",
        "配置",
        "同步"
      ]
    ],
    [
      "documents_presentations",
      [
        "docx",
        "document",
        "ppt",
        "slide",
        "pdf",
        "report",
        "文档",
        "报告",
        "幻灯片",
        "演示",
        "验收",
        "合同",
        "材料"
      ]
    ],
    [
      "software_engineering",
      [
        "code",
        "bug",
        "test",
        "implement",
        "refactor",
        "build",
        "api",
        "代码",
        "实现",
        "修复",
        "测试",
        "重构",
        "开发"
      ]
    ],
    [
      "web_sites",
      [
        "website",
        "html",
        "css",
        "jekyll",
        "frontend",
        "page",
        "网页",
        "网站",
        "前端",
        "页面",
        "主页"
      ]
    ]
  ],
  "COMMON_FILE_EXTENSIONS": [
    "bib",
    "c",
    "cc",
    "cpp",
    "css",
    "csv",
    "docx",
    "go",
    "gradle",
    "h",
    "hpp",
    "html",
    "java",
    "jpeg",
    "jpg",
    "js",
    "json",
    "jsonl",
    "jsx",
    "kt",
    "log",
    "md",
    "pdf",
    "png",
    "pptx",
    "properties",
    "ps1",
    "py",
    "rs",
    "sh",
    "sql",
    "svg",
    "swift",
    "tex",
    "toml",
    "ts",
    "tsx",
    "txt",
    "xlsx",
    "xml",
    "yaml",
    "yml",
    "zip",
    "zsh"
  ],
  "TEXT_ERROR_RULES": [
    [
      "shell_syntax",
      {
        "source": "^(?:ParserError|SyntaxError)(?::.*)?$",
        "flags": "i"
      }
    ],
    [
      "encoding_locale",
      {
        "source": "^Unicode(?:Encode|Decode|Translate)?Error(?::.*)?$",
        "flags": "i"
      }
    ],
    [
      "other",
      {
        "source": "^Traceback \\(most recent call last\\):$",
        "flags": ""
      }
    ],
    [
      "missing_dependency",
      {
        "source": "^(?:ModuleNotFoundError|ImportError)(?::.*)?$",
        "flags": "i"
      }
    ]
  ],
  "FAILURE_CAUSE_RULES": [
    [
      "permission_boundary",
      {
        "source": "(?:permission denied|operation not permitted|access is denied|outside (?:the )?sandbox|requires escalated permissions|EACCES)",
        "flags": "i"
      }
    ],
    [
      "timeout",
      {
        "source": "(?:timed? out|timeout expired|TimeoutExpired)",
        "flags": "i"
      }
    ],
    [
      "missing_dependency",
      {
        "source": "(?:ModuleNotFoundError|No module named|command not found|is not recognized as the name)",
        "flags": "i"
      }
    ],
    [
      "encoding_locale",
      {
        "source": "(?:Unicode(?:Encode|Decode|Translate)?Error|codec can't encode|invalid utf-?8)",
        "flags": "i"
      }
    ],
    [
      "shell_syntax",
      {
        "source": "(?:ParserError|SyntaxError|unexpected token|parse error)",
        "flags": "i"
      }
    ],
    [
      "missing_path",
      {
        "source": "(?:cannot find path|no such file or directory|path does not exist|找不到路径)",
        "flags": "i"
      }
    ],
    [
      "network_auth",
      {
        "source": "(?:authentication failed|permission denied \\(publickey\\)|could not resolve host|connection refused|proxy error|HTTP (?:401|403|407))",
        "flags": "i"
      }
    ],
    [
      "test_validation",
      {
        "source": "(?:\\bFAILED\\b|tests? failed|validation failed|doctor.*failure)",
        "flags": "i"
      }
    ]
  ],
  "TOKEN_KEYS": [
    "input_tokens",
    "cached_input_tokens",
    "output_tokens",
    "reasoning_output_tokens",
    "total_tokens"
  ],
  "ROLE_NAMES": [
    "root_task",
    "task_subagent",
    "action_reviewer",
    "unknown_system_rollout"
  ],
  "SENSITIVE_BLOCK_RE": {
    "source": "<(?:environment_context|permissions instructions|skills_instructions|apps_instructions)\\b[^>]*>.*?</(?:environment_context|permissions instructions|skills_instructions|apps_instructions)>",
    "flags": "is"
  },
  "FENCED_CODE_RE": {
    "source": "```.*?```",
    "flags": "s"
  },
  "EMAIL_RE": {
    "source": "\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b",
    "flags": "i"
  },
  "UUID_RE": {
    "source": "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b",
    "flags": "i"
  },
  "HOME_UNIX_RE": {
    "source": "/(?:Users|home)/[^/\\s]+",
    "flags": ""
  },
  "HOME_WINDOWS_RE": {
    "source": "\\b[A-Za-z]:\\\\Users\\\\[^\\\\\\s]+",
    "flags": "i"
  },
  "ABS_UNIX_PATH_RE": {
    "source": "(?<![:/\\w])/(?:[^/\\s]+/)+[^/\\s,;:)\\]]+",
    "flags": ""
  },
  "ABS_WINDOWS_PATH_RE": {
    "source": "\\b[A-Za-z]:\\\\(?:[^\\\\\\s]+\\\\)+[^\\\\\\s,;:)\\]]+",
    "flags": ""
  },
  "BEARER_RE": {
    "source": "\\bBearer\\s+[A-Za-z0-9._~+/=-]{8,}",
    "flags": "i"
  },
  "NAMED_SECRET_RE": {
    "source": "\\b(api[_-]?key|access[_-]?token|auth[_-]?token|secret|password)\\b\\s*[:=]\\s*['\\\"]?[^\\s'\\\",;]{4,}",
    "flags": "i"
  },
  "KNOWN_SECRET_RE": {
    "source": "\\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\\b",
    "flags": ""
  },
  "LONG_TOKEN_RE": {
    "source": "\\b(?=[A-Za-z0-9+/=]{32,}\\b)(?=[A-Za-z0-9+/=]*[A-Za-z])(?=[A-Za-z0-9+/=]*\\d)[A-Za-z0-9+/=]+\\b",
    "flags": ""
  },
  "CORRECTION_RE": {
    "source": "(?:\\b(?:no|not that|instead|wrong|stop|actually|rather than|misunderstood)\\b|不要|不是这样|不对|错了|改为|你误解|别这样)",
    "flags": "i"
  },
  "USER_ACCEPTANCE_RE": {
    "source": "^\\s*(?:验收通过|我接受(?:这个)?结果|结果可以|通过验收|accepted|i accept(?: this result)?|looks good)\\s*[。.!！]?\\s*$",
    "flags": "i"
  },
  "CONTENT_DUMP_COMMAND_RE": {
    "source": "(?:Get-Content|Select-String|\\brg\\b|\\bgrep\\b|\\bcat\\b|\\btype\\b|sed\\s+-n\\b|\\bhead\\b|\\btail\\b)",
    "flags": "i"
  },
  "DIAGNOSTIC_COMMAND_RE": {
    "source": "(?:\\b(?:Test-Path|Get-Command|where\\.exe|git\\s+diff\\s+--quiet|git\\s+rev-parse|rg\\b|grep\\b|Select-String)\\b)",
    "flags": "i"
  },
  "VERIFICATION_COMMAND_RE": {
    "source": "(?:\\b(?:pytest|unittest)\\b|\\bpython(?:\\.exe)?\\b[^\\r\\n]{0,200}\\b(?:test|validate|doctor|smoke|audit|check)[\\w.-]*\\.py\\b|\\b(?:npm|pnpm|yarn)\\s+(?:run\\s+)?test\\b|\\b(?:validate|doctor|smoke|audit|check)[\\w.-]*(?:\\.py|\\.ps1|\\.sh)?\\b)",
    "flags": "i"
  },
  "STATE_CHANGE_COMMAND_RE": {
    "source": "(?:\\b(?:apply_patch|install|pip\\s+install|npm\\s+install|git\\s+(?:pull|fetch|merge|rebase)|New-Item|Set-Content|Copy-Item|Move-Item|Remove-Item|mkdir|touch)\\b)",
    "flags": "i"
  },
  "FILE_EXTENSION_RE": {
    "source": "(?:^|[\\\\/\\s\\\"'])[^\\s\\\"']+\\.([a-z0-9]{1,10})(?=$|[\\s\\\"',:;)}\\]])",
    "flags": "i"
  },
  "SKILL_MENTION_RE": {
    "source": "(?:(?<![\\w-])\\$([a-z0-9]+(?:-[a-z0-9]+)+)(?![\\w-])|(?:^|(?<=\\s))/([a-z][a-z0-9]+(?:-[a-z0-9]+)*)(?![\\w./:-]))",
    "flags": "i"
  },
  "DSH_SANDBOX_DENIED_RE": {
    "source": "\\[sandbox:\\s*file access denied under\\s+[^]]+\\s+mode\\]",
    "flags": "i"
  },
  "DSH_USER_REJECTED_RE": {
    "source": "user rejected escalating|approval (?:was )?rejected",
    "flags": "i"
  },
  "RUNTIME_EXIT_LINE_RE": {
    "source": "^(?:Process exited with code|Exit code:|exit_code\\s*[:=])\\s*(-?\\d+)\\s*$",
    "flags": "i"
  },
  "RUNTIME_SUCCESS_LINE_RE": {
    "source": "^(?:Script completed|Command completed)$",
    "flags": ""
  },
  "RUNTIME_FAILURE_LINE_RE": {
    "source": "^(?:Script failed|Command failed)$",
    "flags": "i"
  },
  "WALL_TIME_LINE_RE": {
    "source": "^Wall time\\s+([0-9]+(?:\\.[0-9]+)?)\\s+seconds$",
    "flags": "i"
  },
  "TOOL_EVIDENCE_LINE_RE": {
    "source": "(?:^Ran\\s+\\d+\\s+tests?\\b|\\b\\d+\\s+(?:passed|failed|errors?|skipped)\\b|\\b(?:tests?|validation|doctor|smoke|audit|check)\\b.{0,100}\\b(?:passed|failed|success|complete)\\b|\\b\\d+\\s+files? changed\\b|^\\[[^]\\r\\n]+\\s+[0-9a-f]{7,40}\\]|^(?:HEAD|origin/main|remote/main)=|^(?:Script|Command) (?:completed|failed)$)",
    "flags": "i"
  },
  "FACET_ENUMS": {
    "outcome": [
      "fully_achieved",
      "mostly_achieved",
      "partially_achieved",
      "not_achieved",
      "unclear_from_transcript"
    ],
    "assistant_helpfulness": [
      "unhelpful",
      "slightly_helpful",
      "moderately_helpful",
      "very_helpful",
      "essential"
    ],
    "session_type": [
      "single_task",
      "multi_task",
      "iterative_refinement",
      "exploration",
      "quick_question"
    ],
    "primary_success": [
      "none",
      "fast_accurate_search",
      "correct_code_edits",
      "good_explanations",
      "proactive_help",
      "multi_file_changes",
      "good_debugging"
    ],
    "goal_categories": [
      "debug_investigate",
      "implement_feature",
      "fix_bug",
      "write_script_tool",
      "refactor_code",
      "configure_system",
      "create_pr_commit",
      "analyze_data",
      "understand_codebase",
      "write_tests",
      "write_docs",
      "deploy_infra",
      "warmup_minimal"
    ],
    "user_satisfaction_counts": [
      "frustrated",
      "dissatisfied",
      "likely_satisfied",
      "satisfied",
      "happy",
      "unsure",
      "neutral",
      "delighted"
    ],
    "friction_counts": [
      "misunderstood_request",
      "wrong_approach",
      "buggy_code",
      "user_rejected_action",
      "assistant_got_blocked",
      "user_stopped_early",
      "wrong_file_or_location",
      "excessive_changes",
      "slow_or_verbose",
      "tool_failed",
      "user_unclear",
      "external_issue"
    ]
  },
  "AGGREGATE_SECTIONS": [
    "glance",
    "workflows",
    "operating_style",
    "strengths",
    "frictions",
    "recommendations",
    "horizon"
  ],
  "CAPABILITY_HEALTH_RULES": {
    "low_cache_read_ratio": 0.7,
    "critical_cache_read_ratio": 0.5,
    "min_fresh_input_tokens": 10000,
    "high_unused_tool_ratio": 0.75,
    "min_offered_tools_median": 20,
    "heavy_mcp_declaration_chars": 2000,
    "heavy_mcp_declared_tools": 5,
    "high_subagent_token_share": 0.35,
    "min_subagent_sessions": 2
  },
  "CAPABILITY_HEALTH_RECOMMENDATIONS": {
    "dormant-mcp-preset": {
      "zhTitle": "把闲置连接器移入按需预设",
      "enTitle": "Move dormant MCP servers into an on-demand Preset",
      "zhAction": "以下连接器几乎未被调用却持续占用上下文：{servers}。建议将其所属扩展移出全局默认，放入按会话切换的扩展预设中。",
      "enAction": "These MCP servers are rarely or never called while adding declarations: {servers}. Move their Plugins out of global defaults and into a per-session Preset."
    },
    "low-cache-reuse": {
      "zhTitle": "降低未命中缓存的上下文前缀",
      "enTitle": "Reduce uncached input prefix bloat",
      "zhAction": "当前缓存读取占比为 {pct}%（未命中输入 {fresh}）。建议保持会话前缀稳定，并将低频扩展与连接器收敛到独立预设。",
      "enAction": "Cache read share is {pct}% ({fresh} fresh input tokens). Keep the session prefix stable and move low-frequency Plugins and MCP servers into a scoped Preset."
    },
    "high-unused-tools": {
      "zhTitle": "精简每轮暴露的工具声明",
      "enTitle": "Trim unused offered tool declarations",
      "zhAction": "会话中位提供 {offered} 个工具而仅调用 {called} 个（未使用率 {unusedPct}%）。建议按任务启用扩展预设，或把重型工具交给专职专家。",
      "enAction": "Sessions are offered a median of {offered} tools while calling {called} ({unusedPct}% unused). Scope Plugins with a Preset or isolate heavy tools in focused Agents."
    },
    "skills-mentioned-not-loaded": {
      "zhTitle": "检查未加载技能的触发描述",
      "enTitle": "Review descriptions of uninvoked Skills",
      "zhAction": "对话中提及但未实际加载的技能有 {count} 个（{names}）。建议检查对应 SKILL.md 的 description 触发短语与前端元数据。",
      "enAction": "{count} Skills were mentioned without being loaded ({names}). Check their SKILL.md description trigger phrases and frontmatter."
    },
    "scope-subagent-preset": {
      "zhTitle": "为子代理配置轻量预设",
      "enTitle": "Scope subagent Agents with a lighter Preset",
      "zhAction": "子代理消耗了 {pct}% 的总 Token（{sessions} 个子代理会话）。建议为高频专家分配仅包含必要连接器与技能的轻量预设。",
      "enAction": "Subagents consumed {pct}% of total tokens across {sessions} sessions. Give recurring Agents a lighter Preset with only the MCP servers and Skills they use."
    }
  }
}
