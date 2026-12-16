# Agent 扩展市场 · Agent Plugins Market (ToolBay 2.0)

Self-contained bilingual (`中文` / `English`) online directory and team policy builder for [DeepSeek Harness (`dsh-agent-plugins-market`)](https://github.com/Sivan757/dsh-agent-plugins-market), designed for zero-dependency static hosting on **兔贝 ToolBay**.

## Features (Market 2.0)

- **Curated Stacks & Context Budget**: Role-based scenario stacks (`fullstack-standard`, `frontend-craft`, `security-review`, `team-baseline`) with live estimated context tokens (`~XXX tok`), risk tiers (`prompt-only` / `remote-mcp` / `local-code`), and distribution badges (`Git` / `Zip Archive`).
- **Quick Safety & Distribution Filters**: Filter by prompt-only skills (`仅纯技能（无 Hook）`) or zero-Git zip archives (`免 Git 压缩包`), or sort by lightest context cost.
- **Stack Recommendation Wizard**: Select team roles, safety constraints, and token budget caps to generate a tailored plugin stack and export directly into a team policy or DSH install prompt.
- **Visual Team Policy Generator (`EnterprisePolicyDocument` v1.0.0)**: Configure organization metadata, dual intranet Git & zero-Git `.zip` archive sources (including ToolBay hosted blobs picker), required/recommended/blocked extensions, "保底不封顶" vs strict allowlist governance (`allowHttpArchives`, `allowExternalHooks`, `allowExternalStdioMcp`), `managedPresets`, `managed-policy.json` download, `dsh://agent-plugins/policy` deep-link builder, OS/MDM deployment path cheatsheet, and 1-click embedded DSH `dsh-market:policy` `postMessage` apply.
- **Creator Hub & Community Ingestion**: ToolBay `v0.6.0` integration (`auth`, `blobs`, `proxy.githubRepo`, `kv`, `tables`, `track`), local `.zip`/`.tar.gz` browser path/SHA-256 inspector, and embedded `?embed=dsh` `dsh-market:import` bridge.

## Files

- [sources.json](sources.json) — Curated seed metadata for 37 authentic Agent Plugin, Skill, and MCP repositories (including 4 curated stacks and the 3 first-party plugins in `plugins/`).
- [build.mjs](build.mjs) — Zero-dependency Node ESM builder that reads `sources.json`, scans `plugins/{plugin-dev,toolkit,engineering}` live from disk with full untruncated `bodyMarkdown`, `sourcePath`, and `fileUrl`, computes `contextTokens`, `riskTier`, `distribution`, and stack token totals, and emits `dist/catalog.json` and `dist/index.html`.
- [sync-upstream.mjs](sync-upstream.mjs) — Live GitHub upstream sync and ToolBay persistence engine (`--bootstrap`, `--sync`, `--push-toolbay`, `--only`, `--self-test`). Splits slim listing metadata (`catalog_entries`) from heavy README/component Markdown bodies (`catalog_docs`), manages `upstream_sources` and `catalog_stacks`, and writes `market_config` + slim `catalog` KV fallback.
- [toolbay.api.json](toolbay.api.json) — Declarative ToolBay v1 REST and per-app MCP action specification (`list_catalog_entries`, `list_upstream_sources`, `list_pending_submissions`, `approve_submission`, `list_published_policies`, `list_shared_packs`).
- [ingest.mjs](ingest.mjs) — Automated repository and archive ingestion script supporting `--url <https://github.com/owner/repo>`, `--archive <https://.../plugin.zip> --version <ver>`, and `--from-toolbay <submissions.json>`.
- [verify.mjs](verify.mjs) — Automated validator checking bundle size (`< 2 MiB`), single inline JS script, zero external CDN assets, zero manual `/_sdk/toolbay.js` tag, `zh`/`en` bilingual wiring, `toolbay.api.json` v1 spec validity, Market 2.0 metadata, `EnterprisePolicyDocument` v1.0.0 & `dsh-market:policy` contract, terminology parity, and live first-party component counts + full `bodyMarkdown`.
- [sync-online-market.yml](../../.github/workflows/sync-online-market.yml) — Scheduled daily (`0 2 * * *`) and manual `workflow_dispatch` GitHub Actions workflow running `sync-upstream.mjs --push-toolbay`.
- `src/` — Inline-ready source files (`template.html`, `styles.css`, `app.js`).
- `dist/` — Generated static artifacts (`index.html`, `catalog.json`).

## Rebuild, Sync & Verify

```sh
node apps/online-market/build.mjs && node apps/online-market/verify.mjs && node apps/online-market/ingest.mjs --self-test && node apps/online-market/sync-upstream.mjs --self-test
```

Sync live upstream GitHub repositories (stars, commit SHA, README, and discovered skills/commands/agents/MCP/hooks/LSP) into ToolBay's persistent tables (`upstream_sources`, slim `catalog_entries`, heavy `catalog_docs`, `catalog_stacks`) and KV (`market_config`, `catalog`):

```sh
node apps/online-market/sync-upstream.mjs --bootstrap --push-toolbay
node apps/online-market/sync-upstream.mjs --only obra-superpowers --push-toolbay
```

Auto-ingest a new GitHub repository, a versioned `.zip`/`.tar.gz` archive release, or exported community submissions from ToolBay:

```sh
node apps/online-market/ingest.mjs --url https://github.com/owner/repo --build
node apps/online-market/ingest.mjs --archive https://example.com/my-pack-1.1.0.zip --version 1.1.0 --package-id my-pack --build
toolbay data query agent-plugins-market submissions --limit 100 --json > /tmp/submissions.json
node apps/online-market/ingest.mjs --from-toolbay /tmp/submissions.json --build
```

You can also open `apps/online-market/dist/index.html` directly in any browser offline; all `window.ToolBay` SDK calls are strictly guarded so local preview works without errors.

## Deploy to ToolBay

Install the ToolBay CLI and authenticate via OAuth2:

```sh
npm install -g https://toolbay.kapukapu.cn/downloads/toolbay-cli.tgz
toolbay login --server https://toolbay.kapukapu.cn
```

Deploy the self-contained HTML artifact with ToolBay `v0.6.0` ACLs, read-only catalog KV, and SEO flags:

```sh
toolbay deploy apps/online-market/dist/index.html \
  --slug agent-plugins-market \
  --name "Agent 扩展市场" \
  --desc "面向 DeepSeek Harness (DSH) 的双语 Agent 扩展市场：按场景方案包浏览技能与连接器，查看上下文 Token 估算与安全分级，支持技术栈推荐、团队策略生成与一键导入本机 DSH。" \
  --category "开发工具" \
  --visibility public \
  --allow-index true \
  --table-acl "submissions:append_only,search_misses:append_only" \
  --kv-readonly true \
  --proxy-allow "api.github.com/repos/*" \
  --json
```

Seed or hot-update the read-only `catalog` KV key without consuming micro-app version quotas:

```sh
toolbay kv set agent-plugins-market catalog @apps/online-market/dist/catalog.json --json
```
