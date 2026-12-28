# Skills & Commands Recommendations (DSH 0.3)

Skills (`.agents/skills/<name>/SKILL.md` or `~/.agents/skills/<name>/SKILL.md`) package repeatable workflows and domain knowledge; Slash Commands (`commands/*.md`) define quick explicit prompts. Both can be authored directly via `agent_plugins_author` or committed in a repo's `.agents/` directory (active when `scanProjectLayouts` is enabled in Agent Plugins settings).

## Built-In First-Party Skills & Commands

| Codebase Signal | Resource | First-Party Suite |
|---|---|---|
| New repo / missing `AGENTS.md` | `/init`, `/remember`, `/agents-md-audit`, `/revise-agents-md` | `toolkit` |
| Multi-step implementation | `/plan-task`, `/explore`, `/simplify`, `/verify` | `toolkit` |
| Git commits, PRs, failing CI | `/commit`, `/pr`, `/fix-ci`, `/code-reviewer` | `toolkit` |
| Guided feature design / UI | `/feature-dev`, `frontend-design`, `playground` | `engineering` |
| Legacy system migration | `modernize-assess`, `modernize-uplift`, etc. | `legacy-modernization` |
| Building skills, hooks, plugins | `skill-creator`, `hook-development`, `mcp-integration` | `plugin-dev` |
| LSP setup / secret hygiene | `lsp-setup` / `security-hygiene` | `lsp-essentials` / `safety-guard` |

## Custom Project Skills

### Directory Layout & Path Variables

```
.agents/skills/my-skill/
├── SKILL.md           # Frontmatter + instructions (required)
├── references/        # Supporting docs
└── scripts/
    └── validate.sh    # Executable helper referenced via ${CLAUDE_SKILL_DIR}
```

DSH expands `${CLAUDE_SKILL_DIR}`, `${CLAUDE_PROJECT_DIR}`, `${CLAUDE_PLUGIN_ROOT}`, and `${CLAUDE_PLUGIN_DATA}` at injection time in plugin/user skills. Inside a skill body, invoke bundled scripts using `${CLAUDE_SKILL_DIR}/scripts/validate.sh` (not hardcoded `~/.dsh/...` paths).

### Frontmatter & Invocation Control

```yaml
---
name: skill-name
description: What this skill does and when to trigger it
disable-model-invocation: true  # User-only (for side effects: deploy, migrate, release)
user-invocable: false           # Model-only (for background conventions)
---
```

Keep heavy scans out of the main session by instructing the skill body to delegate via `subagent` or `subagent_role`.

### Dynamic Context Injection

DSH natively supports inline dynamic context via `` !`command` `` and multi-line ```` ```! ```` blocks (commands execute in the session directory before the skill text reaches the model; a failing command aborts cleanly). For example:

```markdown
## Current State
- Branch: !`git branch --show-current`
- Status: !`git status --short`
```

### Good Custom Skill Candidates

| Codebase Signal | Suggested Skill | Mode |
|---|---|---|
| API routes / OpenAPI | `api-doc` (with schema template) | Both |
| DB migrations (`prisma`, `alembic`) | `create-migration` (with `${CLAUDE_SKILL_DIR}/scripts/validate.sh`) | User-only |
| Component library | `new-component` (with templates) | User-only |
| Team release checklist | `release-notes` (with git log injection) | User-only |
| Non-obvious module rules | `project-conventions` | Model-only |
