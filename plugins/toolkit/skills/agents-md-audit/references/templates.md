# AGENTS.md Templates

These templates match `/init` output so newly initialized files score Grade A under `/agents-md-audit`.

## Core Principles

- **Concise**: Every line must prevent a concrete mistake; stay well below DSH's 65,536-byte total chain cap.
- **Actionable**: Copy-pasteable commands and exact paths.
- **Non-obvious**: Skip generic advice and standard language/manifest defaults.
- **Focused**: Use DSH **Output Styles** for response tone instead of bloating `AGENTS.md`.

---

## Template: Project Root (Minimal — `/init` Standard)

```markdown
# <Project Name>

<One-line project summary.>

## Commands

- `<build/check command>` — <when to run>
- `<targeted test command>` — <how to run a single test or suite>

## Architecture

- `<dir>/` — <purpose / boundary>
- `<entry-point>` — <role>

## Conventions & Gotchas

- <non-obvious code style rule or invariant>
- <required env var or setup quirk>
```

---

## Template: Monorepo Root

```markdown
# <Monorepo Name>

<One-line description.>

## Packages & Boundaries

| Package | Purpose | Path |
|---------|---------|------|
| `<name>` | <role> | `<path>` |

## Commands

- `<workspace build/lint/test command>` — <scope>

## Cross-Package Invariants

- <dependency rule or shared helper to reuse>
- <generation/sync step if applicable>
```

---

## Template: Subdirectory / Package (`<subdir>/AGENTS.md`)

```markdown
# <Package Name>

<Module purpose and public boundary.>

## Commands

- `<module-specific test/build command>`

## Patterns & Gotchas

- <module-specific constraint or testing pattern>
```

---

## Template: Personal Overrides (`AGENTS.local.md`, gitignored)

```markdown
# Local Overrides

- Role / familiarity: <brief context>
- Local setup: <sandbox URLs, non-sensitive test accounts, local paths>
- Workflow notes: <personal repo-specific quirks>
```
