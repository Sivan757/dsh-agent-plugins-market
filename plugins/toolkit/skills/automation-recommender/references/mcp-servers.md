# MCP Connectors Recommendations (DSH 0.3)

MCP (Model Context Protocol) servers connect DeepSeek Harness to external APIs, databases, browsers, and documentation.

## Where MCP Servers Are Configured in DSH 0.3

1. **Personal standalone MCP servers**: Stored in `~/.agents/mcp.json` and maintained by the Agent Plugins extension (MCP panel, or `agent_plugins_author(action: "mcp", subAction: "add_direct" / "delete_direct" / "save_override", ...)`). The panel lists them with status, retry, probe, and OAuth controls.
2. **Plugin-bundled MCP servers**: Declared in a plugin's `mcp.json` (`stdio` or `streamable-http`; legacy `sse` fails closed with `unsupported-transport`). DSH mounts global plugin MCP servers with **`toolLoading: 'on-demand'` by default** so only `load_tools` enters context until needed.
   - Store secrets via **`${credential:REF}`** overrides (`agent_plugins_author(action: "mcp", subAction: "save_override", ...)` or the MCP editor's Credential configuration), never raw tokens in `mcp.json`.
   - Manage per-server enablement, tool allow/deny lists, probes, and OAuth restarts via `agent_plugins_author(action: "mcp", ...)`.
3. **Project-shared MCP servers** (team repos): `.mcp.json` or `.agents/mcp.json` (plus `.cursor/mcp.json`, `.codex/config.toml`, `.qoder/settings.json`), active when **Scan project Agent layouts** (`scanProjectLayouts`) is enabled in Agent Plugins settings.
4. **Context budget tip**: Pair rarely used plugin MCP servers with a **Workspace Preset** (`agent_plugins_manage`) or role `extension_preset` so unused tool schemas do not bloat sessions.

## Recommended MCP Connectors by Codebase Signal

### Documentation & Knowledge
- **context7**: Recommend when using popular frameworks/SDKs (React, Next.js, Express, FastAPI, Prisma, Stripe, AWS SDK) so the agent fetches current library docs instead of guessing APIs.

### Browser & Frontend
- **Playwright MCP**: Recommend for React/Vue/Angular/Next.js apps needing E2E flows, DOM inspection, screenshots, and visual verification.

### Databases
- **Supabase MCP**: Recommend when `@supabase/supabase-js` or `supabase/` is present.
- **Convex MCP**: Recommend when `convex` is in dependencies or `convex.json` / `convex/` exists.
- **PostgreSQL / Neon / Turso MCP**: Recommend when raw SQL (`pg`, `postgres`, Drizzle/Prisma schemas) or edge SQLite is used and schema/query inspection helps debugging.

### Version Control, Issues & Cloud
- **GitHub MCP** (or `gh` CLI): Recommend for `.git` repos with GitHub remotes needing issue/PR/Actions workflows.
- **Linear MCP**: Recommend when Linear issue keys or config appear.
- **AWS / Cloudflare / Vercel MCP**: Recommend when Terraform/CDK, `wrangler.toml`, or `vercel.json` is detected.

### Monitoring & Observability
- **Sentry MCP**: Recommend when `@sentry/*` is in dependencies for error/stacktrace investigation.
- **Datadog MCP**: Recommend when Datadog APM/logging config is present.

### Containers & Research
- **Docker / Kubernetes MCP**: Recommend when `Dockerfile`, `docker-compose.yml`, or K8s/Helm manifests exist.
- **Exa MCP**: Recommend for research-heavy projects needing web search and synthesis.

## Quick Reference: Signal → MCP Connector

| Codebase Signal | Suggested MCP Connector |
|---|---|
| Popular npm/PyPI frameworks | `context7` |
| Frontend UI / E2E tests | Playwright MCP |
| `@supabase/supabase-js` | Supabase MCP |
| `convex` / `convex.json` | Convex MCP |
| `pg` / `postgres` | PostgreSQL MCP |
| `@sentry/*` | Sentry MCP |
| `Dockerfile` / `docker-compose.yml` | Docker MCP |
